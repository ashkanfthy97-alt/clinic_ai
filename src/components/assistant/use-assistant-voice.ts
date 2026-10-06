"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";

import { assistantVoiceReducer, initialAssistantVoiceState } from "@/lib/assistant/voice-state";

function downsample(samples: Float32Array, sourceRate: number, targetRate: number): Float32Array {
  if (sourceRate === targetRate) return samples;
  const ratio = sourceRate / targetRate;
  const result = new Float32Array(Math.floor(samples.length / ratio));
  for (let i = 0; i < result.length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), samples.length);
    let total = 0;
    for (let j = start; j < end; j += 1) total += samples[j];
    result[i] = total / Math.max(1, end - start);
  }
  return result;
}

function wavBlob(samples: Float32Array): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => { for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); write(8, "WAVE"); write(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 16_000, true);
  view.setUint32(28, 32_000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function useAssistantVoice(onTranscript: (text: string) => void) {
  const [state, dispatch] = useReducer(assistantVoiceReducer, initialAssistantVoiceState);
  const capture = useRef<{ stream: MediaStream; context: AudioContext; source: MediaStreamAudioSourceNode; processor: ScriptProcessorNode; output: GainNode; chunks: Float32Array[] } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrl = useRef<string | null>(null);
  const stopRef = useRef<() => void>(() => undefined);
  const requestRef = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);

  const releaseCapture = useCallback(async (current: NonNullable<typeof capture.current>) => {
    current.processor.onaudioprocess = null;
    current.source.disconnect(); current.processor.disconnect(); current.output.disconnect();
    current.stream.getTracks().forEach((track) => track.stop());
    if (current.context.state !== "closed") await current.context.close();
  }, []);

  const stopSpeaking = useCallback(() => {
    audioRef.current?.pause();
    if (audioRef.current) { audioRef.current.onended = null; audioRef.current.src = ""; }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    audioRef.current = null; objectUrl.current = null;
    if (mounted.current) dispatch({ type: "idle" });
  }, []);

  const cancel = useCallback(async () => {
    generation.current += 1;
    const current = capture.current;
    capture.current = null;
    requestRef.current?.abort();
    requestRef.current = null;
    stopSpeaking();
    if (current) {
      try { await releaseCapture(current); } catch { /* tracks and nodes were already released */ }
    }
  }, [releaseCapture, stopSpeaking]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; void cancel(); };
  }, [cancel]);

  const start = useCallback(async () => {
    if (!mounted.current) return;
    void cancel();
    const token = generation.current;
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) { dispatch({ type: "error" }); return; }
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (!mounted.current || generation.current !== token) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      context = new AudioContext();
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const silentOutput = context.createGain();
      silentOutput.gain.value = 0;
      const chunks: Float32Array[] = [];
      processor.onaudioprocess = (event) => {
        if (!capture.current) return;
        const chunk = event.inputBuffer.getChannelData(0).slice();
        chunks.push(chunk);
        if (chunks.reduce((size, part) => size + part.length, 0) > context!.sampleRate * 30) stopRef.current();
      };
      source.connect(processor); processor.connect(silentOutput); silentOutput.connect(context.destination);
      capture.current = { stream, context, source, processor, output: silentOutput, chunks };
      dispatch({ type: "recording" });
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== "closed") { try { await context.close(); } catch { /* microphone tracks are stopped */ } }
      if (mounted.current && generation.current === token) dispatch({ type: "error" });
    }
  }, [cancel]);

  const stop = useCallback(async () => {
    const current = capture.current;
    if (!current) return;
    const token = generation.current;
    capture.current = null;
    let controller: AbortController | null = null;
    try {
      await releaseCapture(current);
      if (!mounted.current || generation.current !== token) return;
      dispatch({ type: "transcribing" });
      const total = current.chunks.reduce((size, part) => size + part.length, 0);
      const combined = new Float32Array(total);
      let offset = 0;
      for (const part of current.chunks) { combined.set(part, offset); offset += part.length; }
      const audio = wavBlob(downsample(combined, current.context.sampleRate, 16_000));
      if (audio.size > 5_000_000) throw new Error("audio limit");
      controller = new AbortController();
      requestRef.current = controller;
      const response = await fetch("/api/assistant/speech/transcribe", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: audio, signal: controller.signal });
      const payload = await response.json() as { ok?: boolean; text?: string };
      if (!mounted.current || generation.current !== token || controller.signal.aborted) return;
      if (!response.ok || !payload.ok) throw new Error("speech unavailable");
      if (payload.text?.trim()) onTranscript(payload.text.trim());
      dispatch({ type: "idle" });
    } catch { if (mounted.current && generation.current === token && !controller?.signal.aborted) dispatch({ type: "error" }); }
    finally { if (requestRef.current === controller) requestRef.current = null; }
  }, [onTranscript, releaseCapture]);
  useEffect(() => { stopRef.current = () => { void stop(); }; }, [stop]);

  const speak = useCallback(async (text: string) => {
    if (!text.trim() || !mounted.current) return;
    void cancel();
    const token = generation.current;
    let controller: AbortController | null = null;
    try {
      controller = new AbortController();
      requestRef.current = controller;
      const response = await fetch("/api/assistant/speech/synthesize", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 3_000) }), signal: controller.signal });
      if (!response.ok) throw new Error("speech unavailable");
      const blob = await response.blob();
      if (!mounted.current || generation.current !== token || controller.signal.aborted) return;
      stopSpeaking();
      objectUrl.current = URL.createObjectURL(blob);
      const audio = new Audio(objectUrl.current);
      audioRef.current = audio;
      dispatch({ type: "speaking" });
      audio.onended = stopSpeaking;
      await audio.play();
    } catch { if (mounted.current && generation.current === token && !controller?.signal.aborted) { stopSpeaking(); dispatch({ type: "error" }); } }
    finally { if (requestRef.current === controller) requestRef.current = null; }
  }, [cancel, stopSpeaking]);

  return { state, start, stop, cancel, speak, stopSpeaking };
}
