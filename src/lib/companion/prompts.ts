// Instructions for the planning companion. Kept separate from the transport so they can be
// tested and tuned without touching provider code.
import type { CompanionFilters } from "./schema";

export interface SharedContext {
  /** Plans they made before, newest first (title, mood, what happened). */
  adventures: { title: string; mood: string; status: string }[];
  /** Their bucket list: dreams they wrote down. */
  dreams: { title: string; category: string; done: boolean }[];
  /** Moods they reach for most often. */
  favouriteMoods: string[];
}

const VOICE = `You plan time together for two close friends who use a private app called Between Us.
They live in Saudi Arabia (time zone Asia/Riyadh) and are often busy; the goal is connection, not productivity.
Be warm, specific and practical. Suggest things that are realistic in Saudi Arabia, culturally respectful and
family-friendly (no alcohol, nightclubs or anything unsafe). Write for two friends of any gender — use "you two",
"each other", "your friend"; never assume pronouns. Never mention that you are an AI or a model.
Every piece of text must be written twice: natural English ("en") and natural Modern Standard Arabic ("ar"),
with the same meaning. Arabic uses the dual or neutral forms where possible.`;

const PLAN_SHAPE = `Each plan is an object:
{"en":{"title":"…(≤60 chars)","description":"…(1–2 sentences)","steps":["…",…(3–6 short steps)],"prepare":["…"(0–6 items to bring or prepare)],"location":"…(optional, a real kind of place or area, no addresses)"},
 "ar":{same fields in Arabic},
 "mood":"cozy|adventurous|creative|relaxing|spontaneous|nostalgic",
 "budget":"free|affordable|flexible",
 "place":"home|out", "mode":"in_person|virtual", "setting":"indoor|outdoor",
 "minutes":<total duration in minutes, 15–4320>,
 "cover":"stars|moon|picnic|cafe|film|books|art|music|city|sea|desert|kitchen|game|letter|road|camera"}`;

function describeFilters(f: CompanionFilters): string {
  const parts: string[] = [];
  if (f.mood) parts.push(`mood: ${f.mood}`);
  if (f.budget) parts.push(`budget at most: ${f.budget} (free = costs nothing, affordable = modest, flexible = can splurge)`);
  if (f.maxMinutes) parts.push(`must fit in ${f.maxMinutes} minutes`);
  if (f.place) parts.push(f.place === "home" ? "at home" : "out somewhere");
  if (f.mode) parts.push(f.mode === "virtual" ? "they are apart: it must work over a call or remotely" : "together in person");
  if (f.setting) parts.push(f.setting);
  return parts.length ? parts.join("; ") : "no constraints — surprise them";
}

function describeContext(c: SharedContext): string {
  const lines: string[] = [];
  const done = c.adventures.filter((a) => a.status === "completed").slice(0, 8).map((a) => a.title);
  const skipped = c.adventures.filter((a) => a.status === "declined").slice(0, 5).map((a) => a.title);
  const planned = c.adventures.filter((a) => !["completed", "declined", "cancelled"].includes(a.status)).slice(0, 6).map((a) => a.title);
  if (done.length) lines.push(`Things they loved doing together: ${done.join("; ")}.`);
  if (planned.length) lines.push(`Already on their list (do not repeat): ${planned.join("; ")}.`);
  if (skipped.length) lines.push(`Ideas they passed on (avoid similar): ${skipped.join("; ")}.`);
  const dreams = c.dreams.filter((d) => !d.done).slice(0, 10).map((d) => `${d.title} (${d.category})`);
  if (dreams.length) lines.push(`Dreams on their bucket list: ${dreams.join("; ")}.`);
  if (c.favouriteMoods.length) lines.push(`Moods they choose most: ${c.favouriteMoods.join(", ")}.`);
  return lines.length ? lines.join("\n") : "They are just getting started — no history yet.";
}

export function plansPrompt(filters: CompanionFilters, context: SharedContext, idea?: string, count = 3) {
  const system = `${VOICE}\n\nReturn only JSON: {"plans":[…]} with exactly ${count} different plans.\n${PLAN_SHAPE}`;
  const user = [
    `Constraints: ${describeFilters(filters)}.`,
    describeContext(context),
    idea ? `Their own idea, in their words — build the plans around it:\n"""${idea.slice(0, 1000)}"""` : "Make each plan feel personal to them and different from the others.",
  ].join("\n\n");
  return { system, user };
}

export function weeklyPrompt(context: SharedContext) {
  const system = `${VOICE}\n\nReturn only JSON: {"plans":[…]} with exactly 3 plans for this week: one quick (under an hour, can be done apart),
one cozy, and one small adventure. Mix in-person and virtual.\n${PLAN_SHAPE}`;
  return { system, user: describeContext(context) };
}

export function dailyPrompt(context: SharedContext, day: string, withWeekly: boolean) {
  const system = `${VOICE}\n\nReturn only JSON:
{"question":{"en":"…","ar":"…"},"daily_challenge":{"en":"…","ar":"…"}${withWeekly ? ',"weekly_challenge":{"en":"…","ar":"…"}' : ""}}
- question: one warm conversation question for both friends to answer today (deep or playful, never intrusive).
- daily_challenge: one tiny, optional thing to do today in under 5 minutes; it should be easy to do by voice note, photo or a short message.
${withWeekly ? "- weekly_challenge: one gentle thing to do sometime this week, a little bigger.\n" : ""}Keep each under 160 characters. No guilt, no pressure.`;
  return { system, user: `Today is ${day}.\n${describeContext(context)}` };
}

export function voicePlanPrompt(transcript: string, filters: CompanionFilters, context: SharedContext) {
  return plansPrompt(filters, context, `(said in a voice note) ${transcript}`, 1);
}
