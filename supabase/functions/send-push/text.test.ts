import { assertEquals } from "jsr:@std/assert@1";
import { inQuietHours, pushText, type Claimed } from "./text.ts";

const base: Claimed = {
  id: "x", type: "message", data: { kind: "text", preview: "hi" }, url: "/messages",
  created_at: "", actor_name: "Bea", locale: "en", preferences: null, subscriptions: [],
};

Deno.test("quiet hours crossing midnight in Riyadh", () => {
  // 21:30 UTC = 00:30 Riyadh
  assertEquals(inQuietHours(new Date("2026-12-14T21:30:00Z"), "23:00", "08:00", "Asia/Riyadh"), true);
  // 06:00 UTC = 09:00 Riyadh
  assertEquals(inQuietHours(new Date("2026-12-14T06:00:00Z"), "23:00", "08:00", "Asia/Riyadh"), false);
  // end is exclusive: 05:00 UTC = 08:00 Riyadh
  assertEquals(inQuietHours(new Date("2026-12-14T05:00:00Z"), "23:00", "08:00", "Asia/Riyadh"), false);
});

Deno.test("quiet hours within one day", () => {
  assertEquals(inQuietHours(new Date("2026-12-14T11:00:00Z"), "13:00", "15:00", "Asia/Riyadh"), true);
  assertEquals(inQuietHours(new Date("2026-12-14T13:00:00Z"), "13:00", "15:00", "Asia/Riyadh"), false);
  assertEquals(inQuietHours(new Date("2026-12-14T11:00:00Z"), "10:00", "10:00", "Asia/Riyadh"), false);
});

Deno.test("message text", () => {
  assertEquals(pushText(base), { title: "Bea", body: "hi" });
  assertEquals(pushText({ ...base, data: { kind: "voice" } }).body, "🎙️ Voice note");
  assertEquals(pushText({ ...base, locale: "ar", data: { kind: "image" } }).body, "📷 صورة");
});

Deno.test("status and invitations", () => {
  assertEquals(pushText({ ...base, type: "connection_status", data: { status: "need_you", message: "call me" } }),
    { title: "Bea needs you", body: "call me" });
  assertEquals(pushText({ ...base, type: "invitation_response", data: { event: "accepted", title: "Dinner" } }).title,
    "Bea accepted the invitation");
  assertEquals(pushText({ ...base, type: "plan_invitation", data: { kind: "call", title: "Catch up" } }).title,
    "Bea invited you to a call");
});

Deno.test("little world and celebrations", () => {
  assertEquals(pushText({ ...base, type: "adventure", data: { event: "proposed", title: "Stargazing" } }),
    { title: "Bea proposed an adventure", body: "Stargazing" });
  assertEquals(pushText({ ...base, type: "adventure", data: { event: "note", title: "Picnic", preview: "bring dates" } }).body,
    "Picnic · bring dates");
  assertEquals(pushText({ ...base, type: "letter", data: { event: "unlocked" } }).title, "A letter just unlocked for you ✦");
  assertEquals(pushText({ ...base, type: "moment", data: { kind: "song", preview: "" } }).title, "Bea shared a song");
  assertEquals(pushText({ ...base, type: "celebration", data: { event: "streak", days: 7 } }).title, "7-day streak together ✦");
  assertEquals(pushText({ ...base, locale: "ar", type: "celebration", data: { event: "adventure_completed", title: "نزهة" } }).title,
    "أكملتما «نزهة» معًا ✦");
});
