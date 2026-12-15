// Push notification wording (English / Arabic). Calm, no guilt, no pressure.

export interface Claimed {
  id: string;
  type: string;
  data: Record<string, unknown> | null;
  url: string | null;
  created_at: string;
  actor_name: string | null;
  locale: "en" | "ar" | null;
  preferences: {
    push_enabled: boolean;
    quiet_hours_enabled: boolean;
    quiet_start: string;
    quiet_end: string;
    timezone: string;
  } | null;
  subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[];
}

const STATUS = {
  en: {
    available: "is available", busy: "is busy right now", thinking_of_you: "is thinking of you",
    lets_catch_up: "would love to catch up", need_you: "needs you",
  },
  ar: {
    available: "متاح الآن", busy: "مشغول الآن", thinking_of_you: "أفكر فيك",
    lets_catch_up: "لنتحدث قريبًا", need_you: "أحتاجك",
  },
} as const;

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function pushText(n: Claimed): { title: string; body: string } {
  const ar = n.locale === "ar";
  const who = n.actor_name ?? (ar ? "صديقك" : "Your friend");
  const d = n.data ?? {};
  const preview = str(d.preview);
  const title = str(d.title);
  const event = str(d.event);

  switch (n.type) {
    case "message": {
      const kind = str(d.kind);
      const body = kind === "image" ? (ar ? "📷 صورة" : "📷 Photo")
        : kind === "voice" ? (ar ? "🎙️ رسالة صوتية" : "🎙️ Voice note")
        : preview;
      return { title: who, body };
    }
    case "life_update":
      return { title: ar ? `تحديث جديد من ${who}` : `${who} shared an update`, body: preview };
    case "comment":
      return { title: ar ? `تعليق جديد من ${who}` : `${who} commented`, body: preview };
    case "reminder":
      return event === "due"
        ? { title: ar ? "تذكير" : "Don't forget", body: title }
        : { title: ar ? `تذكير جديد من ${who}` : `${who} added a reminder`, body: title };
    case "plan_invitation": {
      const call = str(d.kind) === "call";
      if (event === "rescheduled") {
        return { title: ar ? `وقت جديد مقترح من ${who}` : `${who} suggested a new time`, body: title };
      }
      return {
        title: ar ? (call ? `دعوة لمكالمة من ${who}` : `دعوة للقاء من ${who}`)
          : (call ? `${who} invited you to a call` : `${who} invited you to meet up`),
        body: title,
      };
    }
    case "invitation_response": {
      const verbs = ar
        ? { accepted: "قبول", declined: "اعتذار", cancelled: "إلغاء" }
        : { accepted: "accepted", declined: "declined", cancelled: "cancelled" };
      const verb = verbs[event as keyof typeof verbs] ?? (ar ? "رد" : "responded to");
      return { title: ar ? `${who}: ${verb} الدعوة` : `${who} ${verb} the invitation`, body: title };
    }
    case "weekly_catchup":
      return event === "prompt"
        ? { title: ar ? "لقاء الأسبوع" : "Weekly catch-up", body: ar ? "أربعة أسئلة صغيرة عن أسبوعك" : "Four small questions about your week" }
        : { title: ar ? `لقاء الأسبوع من ${who}` : `${who} shared their weekly catch-up`, body: "" };
    case "connection_status": {
      const table = ar ? STATUS.ar : STATUS.en;
      const s = table[str(d.status) as keyof typeof table] ?? "";
      return { title: ar ? `${who}: ${s}` : `${who} ${s}`.trim(), body: str(d.message) };
    }
    case "member_joined":
      return { title: ar ? `${who} في مساحتكما الآن` : `${who} joined your space`, body: "" };
    case "adventure": {
      const verbs = ar
        ? { proposed: "اقترح مغامرة", accept: "وافق على", request_changes: "اقترح تعديلات على", decline: "اعتذر عن", scheduled: "أضاف إلى تقويمكما", cancelled: "ألغى", note: "ترك ملاحظة على" }
        : { proposed: "proposed an adventure", accept: "said yes to", request_changes: "suggested changes to", decline: "passed on", scheduled: "put on your calendar", cancelled: "cancelled", note: "left a note on" };
      const verb = verbs[event as keyof typeof verbs] ?? verbs.proposed;
      return { title: ar ? `${who}: ${verb}` : `${who} ${verb}`, body: event === "note" && preview ? `${title} · ${preview}` : title };
    }
    case "letter":
      return d.own
        ? { title: ar ? "رسالتكما للمستقبل فُتحت ✦" : "Your letter to both of you just unlocked ✦", body: "" }
        : { title: ar ? "رسالة فُتحت لك الآن ✦" : "A letter just unlocked for you ✦", body: "" };
    case "moment": {
      const kind = str(d.kind);
      const t = kind === "song" ? (ar ? `${who} شارك أغنية` : `${who} shared a song`)
        : kind === "photo" ? (ar ? `${who}: ذكّرني هذا بك` : `${who}: this reminded me of you`)
        : (ar ? `${who} شارك لحظة صغيرة` : `${who} shared a little moment`);
      return { title: t, body: preview };
    }
    case "celebration":
      if (event === "streak") {
        const n = typeof d.days === "number" ? d.days : 0;
        return { title: ar ? `${n} يومًا متتاليًا معًا ✦` : `${n}-day streak together ✦`, body: ar ? "استمرا بهدوء، بلا ضغط." : "Keep going, gently." };
      }
      return { title: ar ? `أكملتما «${title}» معًا ✦` : `You completed “${title}” together ✦`, body: "" };
    default:
      return { title: "Between Us", body: "" };
  }
}

function minutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** True when `now` falls inside [start, end) in the given time zone; handles midnight crossing. */
export function inQuietHours(now: Date, start: string, end: string, timeZone: string): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const cur = h * 60 + m;
  const s = minutes(start);
  const e = minutes(end);
  if (s === e) return false;
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}
