// Provider adapters for the planning companion. Switch providers with environment variables
// (see config.ts); nothing here runs in the browser, and keys never leave the server.

export type ProviderName = "gemini" | "openai" | "groq";

export interface ProviderConfig {
  provider: ProviderName;
  apiKey: string;
  model: string;
  transcribeModel: string;
  baseUrl: string;
  timeoutMs: number;
}

export const DEFAULTS: Record<ProviderName, { model: string; transcribeModel: string; baseUrl: string }> = {
  gemini: { model: "gemini-2.5-flash", transcribeModel: "gemini-2.5-flash", baseUrl: "https://generativelanguage.googleapis.com/v1beta" },
  openai: { model: "gpt-4o-mini", transcribeModel: "gpt-4o-mini-transcribe", baseUrl: "https://api.openai.com/v1" },
  groq: { model: "llama-3.3-70b-versatile", transcribeModel: "whisper-large-v3-turbo", baseUrl: "https://api.groq.com/openai/v1" },
};

export class ProviderError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Fetch = typeof fetch;

/** Models sometimes wrap JSON in a code fence or add a sentence; take the outermost object. */
export function parseJsonLoose(raw: string): unknown {
  const t = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new ProviderError(502, "invalid_json");
  }
}

async function call(f: Fetch, url: string, init: RequestInit, timeoutMs: number) {
  const res = await f(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) {
    // Never echo the provider's body: it can contain request details.
    throw new ProviderError(res.status, `provider_${res.status}`);
  }
  return res;
}

/** Asks the model for one JSON object. */
export async function generateJson(cfg: ProviderConfig, system: string, user: string, opts: { temperature?: number } = {}, f: Fetch = fetch): Promise<unknown> {
  const temperature = opts.temperature ?? 0.9;
  if (cfg.provider === "gemini") {
    const res = await call(f, `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json", temperature },
      }),
    }, cfg.timeoutMs);
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const out = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    return parseJsonLoose(out);
  }
  // OpenAI and Groq share the chat-completions format.
  const res = await call(f, `${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: cfg.model,
      temperature,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  }, cfg.timeoutMs);
  const data = await res.json() as { choices?: { message?: { content?: string } }[] };
  return parseJsonLoose(data.choices?.[0]?.message?.content ?? "");
}

function base64(bytes: ArrayBuffer) {
  return Buffer.from(bytes).toString("base64");
}

/** Speech to text for a voice note (Arabic or English, detected automatically). */
export async function transcribe(cfg: ProviderConfig, audio: Blob, mime: string, f: Fetch = fetch): Promise<string> {
  if (cfg.provider === "gemini") {
    const res = await call(f, `${cfg.baseUrl}/models/${encodeURIComponent(cfg.transcribeModel)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [
            { inline_data: { mime_type: mime, data: base64(await audio.arrayBuffer()) } },
            { text: "Transcribe this voice note exactly, in the language it is spoken (Arabic or English). Return only the transcript." },
          ],
        }],
        generationConfig: { temperature: 0 },
      }),
    }, cfg.timeoutMs);
    const data = await res.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return (data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "").trim();
  }
  const ext = mime.includes("mp4") || mime.includes("m4a") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("mpeg") ? "mp3" : mime.includes("wav") ? "wav" : "webm";
  const form = new FormData();
  form.append("file", new File([audio], `voice.${ext}`, { type: mime }));
  form.append("model", cfg.transcribeModel);
  form.append("response_format", "json");
  const res = await call(f, `${cfg.baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { authorization: `Bearer ${cfg.apiKey}` },
    body: form,
  }, cfg.timeoutMs);
  const data = await res.json() as { text?: string };
  return (data.text ?? "").trim();
}

/** Reads the provider settings from an environment object (process.env on the server). */
export function readConfig(env: Record<string, string | undefined>): ProviderConfig | null {
  const provider = (env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (provider !== "gemini" && provider !== "openai" && provider !== "groq") return null;
  const specific = { gemini: env.GEMINI_API_KEY, openai: env.OPENAI_API_KEY, groq: env.GROQ_API_KEY }[provider];
  const apiKey = (env.AI_API_KEY || specific || "").trim();
  if (!apiKey) return null;
  const d = DEFAULTS[provider];
  return {
    provider,
    apiKey,
    model: env.AI_MODEL?.trim() || d.model,
    transcribeModel: env.AI_TRANSCRIBE_MODEL?.trim() || d.transcribeModel,
    baseUrl: (env.AI_BASE_URL?.trim() || d.baseUrl).replace(/\/+$/, ""),
    timeoutMs: Math.min(60_000, Math.max(5_000, Number(env.AI_TIMEOUT_MS) || 30_000)),
  };
}
