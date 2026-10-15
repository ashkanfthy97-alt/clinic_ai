import "server-only";

type AzureConfig = { key: string; region: string; voice?: string; fetchImpl?: typeof fetch };

async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) throw new Error("Speech provider response invalid");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Speech provider response invalid");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    total += item.value.byteLength;
    if (total > maxBytes) { await reader.cancel(); throw new Error("Speech provider response invalid"); }
    chunks.push(item.value);
  }
  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.byteLength; }
  return data;
}

function validated(config: AzureConfig): AzureConfig {
  if (!config.key?.trim() || !/^[a-z0-9-]{2,40}$/i.test(config.region)) throw new Error("Speech provider configuration is required");
  return config;
}

export async function transcribePersianSpeech(audio: ArrayBuffer, config: AzureConfig): Promise<string> {
  const safe = validated(config);
  if (audio.byteLength < 44 || audio.byteLength > 5_000_000) throw new Error("Speech input invalid");
  const request = (safe.fetchImpl ?? fetch)(`https://${safe.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=fa-IR&format=simple`, {
    method: "POST", headers: { "Ocp-Apim-Subscription-Key": safe.key, "Content-Type": "audio/wav" }, body: audio, signal: AbortSignal.timeout(20_000), cache: "no-store",
  });
  let response: Response;
  try { response = await request; } catch { throw new Error("Speech provider request failed"); }
  if (!response.ok) throw new Error("Speech provider request failed");
  let result: unknown;
  try { result = JSON.parse(new TextDecoder().decode(await readBounded(response, 8_000))); } catch { throw new Error("Speech provider response invalid"); }
  if (!result || typeof result !== "object") throw new Error("Speech provider response invalid");
  const data = result as { RecognitionStatus?: unknown; DisplayText?: unknown };
  if (data.RecognitionStatus !== "Success" || typeof data.DisplayText !== "string") return "";
  return data.DisplayText.slice(0, 4_000);
}

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export async function synthesizePersianSpeech(text: string, config: AzureConfig): Promise<Uint8Array> {
  const safe = validated(config);
  if (!text.trim() || text.length > 3_000) throw new Error("Speech input invalid");
  const voice = safe.voice ?? "fa-IR-DilaraNeural";
  if (!/^fa-IR-[A-Za-z]+Neural$/.test(voice)) throw new Error("Speech provider configuration is invalid");
  const ssml = `<speak version="1.0" xml:lang="fa-IR"><voice xml:lang="fa-IR" name="${voice}">${escapeXml(text)}</voice></speak>`;
  let response: Response;
  try {
    response = await (safe.fetchImpl ?? fetch)(`https://${safe.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST", headers: { "Ocp-Apim-Subscription-Key": safe.key, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3" }, body: ssml, signal: AbortSignal.timeout(20_000), cache: "no-store",
    });
  } catch { throw new Error("Speech provider request failed"); }
  if (!response.ok) throw new Error("Speech provider request failed");
  const bytes = await readBounded(response, 8_000_000);
  if (!bytes.length || bytes.length > 8_000_000) throw new Error("Speech provider response invalid");
  return bytes;
}
