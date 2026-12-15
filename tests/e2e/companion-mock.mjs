// A local stand-in for an OpenAI-compatible provider, used only by E2E.
// It answers in the exact shapes the real APIs use, so the app's real server code
// (route handlers, validation, quota, caching) runs end to end without network access.
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_PORT ?? 54410);
const log = [];

const plan = (en, ar, extra = {}) => ({
  en: { title: en, description: `${en} — a calm plan just for you two.`, steps: ["Pick a time", "Bring something sweet", "Take one photo together"], prepare: ["Blanket", "Thermos of tea"], location: null },
  ar: { title: ar, description: `${ar} — خطة هادئة لكما فقط.`, steps: ["اختارا وقتًا", "أحضرا شيئًا حلوًا", "التقطا صورة معًا"], prepare: ["بطانية", "ترمس شاي"], location: null },
  mood: "cozy", budget: "free", place: "out", mode: "in_person", setting: "outdoor", minutes: 120, cover: "sea", ...extra,
});

function answer(system, user) {
  if (system.includes('"question"')) {
    return {
      question: { en: "What tiny thing made you smile this week?", ar: "ما الشيء الصغير الذي أسعدك هذا الأسبوع؟" },
      daily_challenge: { en: "Send a song that fits your mood right now.", ar: "أرسل أغنية تناسب مزاجك الآن." },
      weekly_challenge: { en: "Plan a 20-minute call with no phones nearby but the one you're on.", ar: "خططا لمكالمة مدتها ٢٠ دقيقة بلا مشتتات." },
    };
  }
  if (/picnic/i.test(user)) return { plans: [plan("Sunset picnic by the sea", "نزهة الغروب على البحر"), plan("Seaside walk and karak", "مشي على البحر وكرك", { minutes: 60 }), plan("Shell hunting morning", "صباح جمع الأصداف")] };
  return { plans: [plan("Rooftop stargazing", "تأمل النجوم من السطح", { place: "home", cover: "stars" }), plan("Midnight bakery run", "مشوار مخبز منتصف الليل", { budget: "affordable", cover: "cafe" }), plan("Video call movie night", "ليلة فيلم بمكالمة فيديو", { mode: "virtual", place: "home", setting: "indoor", cover: "film" })] };
}

createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    const auth = req.headers.authorization ?? "";
    log.push({ path: req.url, auth: auth === "Bearer test-key" ? "ok" : "bad" });
    res.setHeader("content-type", "application/json");
    if (req.url === "/__log") return res.end(JSON.stringify(log));
    if (auth !== "Bearer test-key") { res.statusCode = 401; return res.end(JSON.stringify({ error: { message: "bad key" } })); }
    if (req.url === "/v1/chat/completions") {
      const j = JSON.parse(body.toString());
      const system = j.messages.find((m) => m.role === "system")?.content ?? "";
      const user = j.messages.find((m) => m.role === "user")?.content ?? "";
      return res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: JSON.stringify(answer(system, user)) } }] }));
    }
    if (req.url === "/v1/audio/transcriptions") {
      // The app must send real recorded audio (multipart with a non-empty file).
      const ok = body.length > 1000 && body.includes(Buffer.from('name="file"'));
      if (!ok) { res.statusCode = 400; return res.end(JSON.stringify({ error: { message: "no audio" } })); }
      return res.end(JSON.stringify({ text: "Let's have a picnic by the sea on Thursday evening" }));
    }
    res.statusCode = 404;
    res.end("{}");
  });
}).listen(PORT, "127.0.0.1", () => console.log(`companion mock on ${PORT}`));
