import { describe, expect, it, vi } from "vitest";
import { generateJson, parseJsonLoose, ProviderError, readConfig, transcribe, type ProviderConfig } from "@/lib/companion/provider";
import { PlanSchema, PlansResponse, FiltersSchema } from "@/lib/companion/schema";

const plan = {
  en: { title: "Stargazing on the roof", description: "Blankets, tea and the sky.", steps: ["Make tea", "Find the moon"], prepare: ["Blanket"], location: null },
  ar: { title: "تأمل النجوم على السطح", description: "بطانيات وشاي والسماء.", steps: ["حضّر الشاي", "ابحث عن القمر"], prepare: ["بطانية"] },
  mood: "cozy", budget: "free", place: "home", mode: "in_person", setting: "outdoor", minutes: "90", cover: "not-a-cover",
};

function cfg(provider: ProviderConfig["provider"]): ProviderConfig {
  return readConfig({ AI_PROVIDER: provider, AI_API_KEY: "test-key", AI_BASE_URL: "https://mock.invalid/v1/" })!;
}

function mockFetch(body: unknown, status = 200) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
}

describe("provider configuration", () => {
  it("is off without a provider or a key", () => {
    expect(readConfig({})).toBeNull();
    expect(readConfig({ AI_PROVIDER: "openai" })).toBeNull();
    expect(readConfig({ AI_PROVIDER: "other", AI_API_KEY: "k" })).toBeNull();
  });
  it("reads provider-specific keys and defaults", () => {
    const g = readConfig({ AI_PROVIDER: "Gemini", GEMINI_API_KEY: "g" })!;
    expect(g.provider).toBe("gemini");
    expect(g.apiKey).toBe("g");
    expect(g.model).toBe("gemini-2.5-flash");
    const q = readConfig({ AI_PROVIDER: "groq", GROQ_API_KEY: "q", AI_MODEL: "custom", AI_TIMEOUT_MS: "999999" })!;
    expect(q.model).toBe("custom");
    expect(q.baseUrl).toBe("https://api.groq.com/openai/v1");
    expect(q.timeoutMs).toBe(60_000);
    expect(cfg("openai").baseUrl).toBe("https://mock.invalid/v1");
  });
});

describe("generateJson", () => {
  it("calls OpenAI-compatible chat completions with a bearer key and JSON mode", async () => {
    for (const p of ["openai", "groq"] as const) {
      const f = mockFetch({ choices: [{ message: { content: "```json\n{\"ok\":1}\n```" } }] });
      const out = await generateJson(cfg(p), "sys", "user", {}, f as unknown as typeof fetch);
      expect(out).toEqual({ ok: 1 });
      const [url, init] = f.mock.calls[0];
      expect(String(url)).toBe("https://mock.invalid/v1/chat/completions");
      expect((init!.headers as Record<string, string>).authorization).toBe("Bearer test-key");
      const body = JSON.parse(String(init!.body));
      expect(body.response_format).toEqual({ type: "json_object" });
      expect(body.messages[0]).toEqual({ role: "system", content: "sys" });
    }
  });
  it("calls Gemini generateContent with the key in a header, not the URL", async () => {
    const f = mockFetch({ candidates: [{ content: { parts: [{ text: "{\"a\":" }, { text: "2}" }] } }] });
    const out = await generateJson(cfg("gemini"), "sys", "user", {}, f as unknown as typeof fetch);
    expect(out).toEqual({ a: 2 });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://mock.invalid/v1/models/gemini-2.5-flash:generateContent");
    expect(String(url)).not.toContain("test-key");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    expect(JSON.parse(String(init!.body)).generationConfig.responseMimeType).toBe("application/json");
  });
  it("never echoes a provider's error body", async () => {
    const f = mockFetch({ error: { message: "secret detail sk-123" } }, 429);
    const err = await generateJson(cfg("openai"), "s", "u", {}, f as unknown as typeof fetch).catch((e: ProviderError) => e) as ProviderError;
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.status).toBe(429);
    expect(err.message).toBe("provider_429");
  });
});

describe("transcribe", () => {
  it("posts multipart audio to /audio/transcriptions for OpenAI and Groq", async () => {
    const f = mockFetch({ text: "  نخرج نتمشى الخميس  " });
    const text = await transcribe(cfg("groq"), new Blob([new Uint8Array(10)], { type: "audio/webm" }), "audio/webm", f as unknown as typeof fetch);
    expect(text).toBe("نخرج نتمشى الخميس");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://mock.invalid/v1/audio/transcriptions");
    const form = init!.body as FormData;
    expect(form.get("model")).toBe("whisper-large-v3-turbo");
    expect((form.get("file") as File).name).toBe("voice.webm");
  });
  it("sends inline audio to Gemini", async () => {
    const f = mockFetch({ candidates: [{ content: { parts: [{ text: "let's go for a walk" }] } }] });
    const text = await transcribe(cfg("gemini"), new Blob([new Uint8Array([1, 2, 3])], { type: "audio/mp4" }), "audio/mp4", f as unknown as typeof fetch);
    expect(text).toBe("let's go for a walk");
    const body = JSON.parse(String(f.mock.calls[0][1]!.body));
    expect(body.contents[0].parts[0].inline_data).toEqual({ mime_type: "audio/mp4", data: "AQID" });
  });
});

describe("parsing and validation", () => {
  it("extracts the outer object from chatty output", () => {
    expect(parseJsonLoose("Sure! {\"x\": {\"y\": 1}} Enjoy")).toEqual({ x: { y: 1 } });
    expect(() => parseJsonLoose("no json here")).toThrow(ProviderError);
  });
  it("accepts a bilingual plan and repairs an unknown cover", () => {
    const p = PlanSchema.parse(plan);
    expect(p.minutes).toBe(90);
    expect(p.cover).toBe("stars");
    expect(p.en.prepare).toEqual(["Blanket"]);
  });
  it("rejects plans missing a language or with bad values", () => {
    expect(PlanSchema.safeParse({ ...plan, ar: undefined }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, mood: "angry" }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...plan, minutes: 5 }).success).toBe(false);
    expect(PlansResponse.safeParse({ plans: [] }).success).toBe(false);
    expect(PlansResponse.safeParse({ plans: Array(5).fill(plan) }).success).toBe(false);
  });
  it("filters are strict", () => {
    expect(FiltersSchema.safeParse({ mood: "cozy", extra: 1 }).success).toBe(false);
    expect(FiltersSchema.parse({ maxMinutes: "60" })).toEqual({ maxMinutes: 60 });
  });
});
