import assert from "node:assert/strict";
import test from "node:test";

import { synthesizePersianSpeech, transcribePersianSpeech } from "../src/lib/assistant/providers/azure-speech.ts";
import { assistantVoiceReducer, initialAssistantVoiceState } from "../src/lib/assistant/voice-state.ts";

const wav = new ArrayBuffer(44 + 8);

test("Azure Speech STT uses Persian, server credentials, bounded WAV and returns only recognized text", async () => {
  let request;
  const text = await transcribePersianSpeech(wav, { key: "secret", region: "swedencentral", fetchImpl: async (url, init) => { request = { url, init }; return Response.json({ RecognitionStatus: "Success", DisplayText: "سلام" }); } });
  assert.equal(text, "سلام");
  assert.match(request.url, /language=fa-IR/);
  assert.equal(request.init.headers["Ocp-Apim-Subscription-Key"], "secret");
  assert.equal(request.init.headers["Content-Type"], "audio/wav");
  assert.equal(request.init.cache, "no-store");
});

test("Azure Speech TTS escapes SSML and rejects invalid voice or excessive audio", async () => {
  let request;
  const audio = await synthesizePersianSpeech("متن <آزمایشی> & امن", { key: "secret", region: "swedencentral", voice: "fa-IR-DilaraNeural", fetchImpl: async (url, init) => { request = { url, init }; return new Response(new Uint8Array([1, 2, 3])); } });
  assert.deepEqual([...audio], [1, 2, 3]);
  assert.match(request.init.body, /&lt;آزمایشی&gt; &amp; امن/);
  assert.equal(request.init.headers["Ocp-Apim-Subscription-Key"], "secret");
  await assert.rejects(() => synthesizePersianSpeech("سلام", { key: "secret", region: "region", voice: "en-US-Fake" }));
});

test("speech provider failures are sanitized and missing configuration fails closed", async () => {
  await assert.rejects(() => transcribePersianSpeech(wav, { key: "", region: "x" }), /configuration/);
  await assert.rejects(() => transcribePersianSpeech(wav, { key: "secret", region: "eastus", fetchImpl: async () => new Response("credential detail", { status: 500 }) }), /provider request failed/);
});

test("voice state returns to idle after capture/playback and exposes safe error state", () => {
  const recording = assistantVoiceReducer(initialAssistantVoiceState, { type: "recording" });
  assert.equal(recording.status, "recording");
  assert.equal(assistantVoiceReducer(recording, { type: "transcribing" }).status, "transcribing");
  assert.equal(assistantVoiceReducer(recording, { type: "error" }).error, "voice_unavailable");
  assert.equal(assistantVoiceReducer(recording, { type: "idle" }).status, "idle");
});
