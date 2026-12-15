import { test, expect, chromium, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { FOUNDER, FRIEND, PASSWORD } from "./fixtures";

// Voice, Our Little World and the friendship game, with two real people.
// Runs after between-us.spec.ts (same run), which creates the space for FOUNDER and FRIEND.
// Chromium's fake microphone produces real audio, so recording, upload and playback are genuine.
// The planning companion talks to tests/e2e/companion-mock.mjs (an OpenAI-compatible stand-in)
// through the app's real server routes.

const DB = process.env.LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const sql = (q: string) => execFileSync("psql", [DB, "-X", "-qAt", "-c", q]).toString().trim();
const MOCK = process.env.COMPANION_MOCK_URL ?? "http://127.0.0.1:54410";
const executablePath = process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium";

test.describe.configure({ mode: "serial" });

let mic: Browser;
let founder: Page;
let friend: Page;

async function person(mobile: boolean, email: string) {
  const ctx = await mic.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, timezoneId: "Asia/Riyadh", locale: "en-US", permissions: ["microphone"] }
    : { viewport: { width: 1280, height: 860 }, timezoneId: "Asia/Riyadh", locale: "en-US", permissions: ["microphone"] });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
  return page;
}

async function axe(page: Page, label: string) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([]);
}

/** Records about `ms` of (fake-microphone) audio inside `scope` and stops. */
async function record(page: Page, scope: ReturnType<Page["locator"]> | Page, ms = 2600) {
  await scope.getByTestId("voice-start").first().click();
  await expect(page.getByTestId("voice-recording").first()).toBeVisible();
  // The recorder must fit the screen (no sideways scrolling on a phone).
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.waitForTimeout(ms);
  await page.getByTestId("voice-recording").first().getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByTestId("voice-preview").first()).toBeVisible();
}

/** A celebration appears after a shared milestone; close it the way a person would. */
async function celebrated(page: Page) {
  const btn = page.getByRole("button", { name: "Lovely" });
  await expect(btn).toBeVisible();
  await expect(btn).toBeFocused();
  await btn.click();
  await expect(btn).toHaveCount(0);
}

const uid = (email: string) => sql(`select id from auth.users where email = '${email}'`);

test.beforeAll(async () => {
  mic = await chromium.launch({ executablePath, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
  founder = await person(false, FOUNDER.email);
  friend = await person(true, FRIEND.email);
});

test.afterAll(async () => { await mic?.close(); });

test("a voice message is recorded, previewed, sent with its waveform and plays for the other person", async () => {
  await founder.goto("/messages");
  await friend.goto("/messages");
  await record(friend, friend);
  // Pause/resume and delete are available before sending; send the previewed recording.
  await friend.getByRole("button", { name: "Send voice note" }).click();
  await expect(founder.getByTestId("voice-player")).toHaveCount(1);
  const row = sql(`select attachment_duration_ms, array_length(waveform, 1), attachment_mime from public.messages where kind = 'voice' and sender_id = '${uid(FRIEND.email)}'`);
  const [dur, bars, mime] = row.split("|");
  expect(Number(dur)).toBeGreaterThan(1500);
  expect(Number(bars)).toBe(64);
  expect(mime).toMatch(/^audio\//);
  // Stored privately: the object exists in the private bucket and is not public.
  expect(sql(`select b.public from storage.buckets b where b.id = 'voice'`)).toBe("f");
  // It really plays.
  await founder.getByTestId("voice-player").getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(() => founder.evaluate(() => document.querySelector("audio")?.currentTime ?? 0)).toBeGreaterThan(0.2);
  await founder.getByRole("button", { name: /Playback speed/ }).click();
  expect(await founder.evaluate(() => document.querySelector("audio")?.playbackRate)).toBe(1.5);
  // A voice message counts for points (once).
  expect(sql(`select count(*) from public.point_events where user_id = '${uid(FRIEND.email)}' and action = 'voice_message'`)).toBe("1");
});

test("an offline voice message waits for the connection and is stored once", async () => {
  await record(founder, founder);
  await founder.context().setOffline(true);
  await founder.getByRole("button", { name: "Send voice note" }).click();
  await expect(founder.getByText("Waiting for a connection…")).toBeVisible();
  await founder.context().setOffline(false);
  await expect(friend.getByTestId("voice-player")).toHaveCount(2);
  expect(sql(`select count(*) from public.messages where kind = 'voice' and sender_id = '${uid(FOUNDER.email)}'`)).toBe("1");
  expect(sql(`select count(*) from storage.objects where bucket_id = 'voice' and name like '%/${uid(FOUNDER.email)}/messages/%'`)).toBe("1");
});

test("a blocked microphone explains what to do", async () => {
  const blocked = await chromium.launch({ executablePath, args: ["--use-fake-device-for-media-stream", "--deny-permission-prompts"] });
  const ctx = await blocked.newContext({ timezoneId: "Asia/Riyadh", locale: "en-US" });
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(FRIEND.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/updates");
  await page.getByRole("button", { name: "Share an update" }).first().click();
  await page.getByTestId("voice-start").click();
  await expect(page.getByRole("alert").filter({ hasText: /Microphone access is off|No microphone/ })).toBeVisible();
  await blocked.close();
});

test("a life update combines words, a voice note and comments by voice", async () => {
  await friend.goto("/updates");
  await friend.getByRole("button", { name: "Share an update" }).first().click();
  await friend.locator("#update-body").fill("Long day, but the sunset was unreal");
  const sheet = friend.getByRole("dialog");
  await record(friend, sheet);
  await sheet.getByRole("button", { name: "Share", exact: true }).click();
  await expect(friend.getByRole("dialog")).toHaveCount(0);
  await founder.goto("/updates");
  const card = founder.locator("article", { hasText: "the sunset was unreal" }).first();
  await expect(card.getByTestId("voice-player")).toBeVisible();
  expect(sql(`select array_length(waveform, 1) from public.update_attachments where kind = 'audio'`)).toBe("64");
  // Voice comment.
  await card.getByRole("link", { name: /Comments|^\d+$/ }).first().click();
  await record(founder, founder.locator("form").last());
  await founder.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(founder.locator("li").getByTestId("voice-player")).toHaveCount(1);
  expect(sql(`select count(*) from public.update_comments where voice_clip_id is not null and body is null`)).toBe("1");
});

test("the companion dreams up plans and turns a spoken idea into a plan", async () => {
  await friend.goto("/world/adventures");
  await friend.getByRole("button", { name: "Cozy" }).click();
  await friend.getByTestId("dream-up").click();
  const generated = friend.getByTestId("generated-plans");
  await expect(generated.getByTestId("plan-card")).toHaveCount(3);
  await expect(generated).toContainText("Rooftop stargazing");
  // Say it instead.
  await record(friend, friend.locator("section").first());
  await friend.getByRole("button", { name: "Say your idea" }).last().click();
  await expect(generated).toContainText("Sunset picnic by the sea");
  await expect(friend.getByText(/We heard: “Let's have a picnic by the sea/)).toBeVisible();
  // The provider only ever saw the server's key; the browser never had it.
  const log = await (await fetch(`${MOCK}/__log`)).json() as { path: string; auth: string }[];
  expect(log.some((l) => l.path === "/v1/audio/transcriptions")).toBe(true);
  expect(log.every((l) => l.path === "/__log" || l.auth === "ok")).toBe(true);
  const html = await friend.content();
  expect(html).not.toContain("test-key");
  const status = await friend.evaluate(async () => (await fetch("/api/companion/status")).text());
  expect(status).not.toContain("test-key");
  await axe(friend, "adventures");
});

test("plan together: propose, accept, vote on a date and it lands on the shared calendar", async () => {
  const card = friend.getByTestId("generated-plans").getByTestId("plan-card").filter({ hasText: "Sunset picnic by the sea" });
  await card.getByRole("button", { name: `Propose to ${FOUNDER.name}` }).click();
  await expect(friend).toHaveURL(/\/world\/adventures\/[0-9a-f-]{36}$/);
  const url = new URL(friend.url()).pathname;
  await expect(friend.getByTestId("adventure-title")).toHaveText("Sunset picnic by the sea");

  await founder.goto(url);
  await founder.getByTestId("accept-adventure").click();
  await celebrated(founder);
  await expect(founder.getByText("Pick a date together")).toBeVisible();
  await founder.getByRole("button", { name: "Suggest a time" }).click();
  await expect(founder.getByTestId("date-option")).toHaveCount(1);
  // Changing your mind updates the same vote.
  const opt = founder.getByTestId("date-option");
  await opt.getByRole("button", { name: "Maybe" }).click();
  await expect(opt.getByRole("button", { name: "Maybe" })).toHaveAttribute("aria-pressed", "true");
  await opt.getByRole("button", { name: "Works for me" }).click();
  await expect(opt.getByRole("button", { name: "Works for me" })).toHaveAttribute("aria-pressed", "true");
  expect(sql(`select count(*) from public.adventure_votes`)).toBe("1");
  // The person who suggested it already said yes; the other one agrees.
  await friend.reload();
  await friend.getByTestId("date-option").getByRole("button", { name: "Works for me" }).click();
  await expect(friend.getByTestId("schedule")).toBeVisible();
  await friend.getByTestId("schedule").click();
  await celebrated(friend);
  await expect(friend.getByText(/On your calendar for/)).toBeVisible();
  const id = url.split("/").pop();
  expect(sql(`select p.status from public.adventures a join public.plan_invitations p on p.id = a.invitation_id where a.id = '${id}'`)).toBe("accepted");
  expect(Number(sql(`select count(*) from public.reminders where title like '%Sunset picnic by the sea%'`))).toBeGreaterThan(0);
  await friend.goto("/time");
  await expect(friend.getByText("Sunset picnic by the sea").first()).toBeVisible();

  // Completing it celebrates and rewards both, once.
  await founder.goto(url);
  await founder.getByTestId("complete-adventure").click();
  await celebrated(founder);
  await expect(founder.getByText("Completed").first()).toBeVisible();
  expect(sql(`select count(*) from public.point_events where action = 'plan_completed' and source_id = '${id}'`)).toBe("2");
});

test("daily question answered by both keeps the shared streak", async () => {
  for (const p of [founder, friend]) {
    await p.goto("/world");
    const q = p.getByTestId("daily-answer");
    await q.locator("textarea").fill(p === founder ? "Our call on Sunday" : "Your voice note");
    await q.getByRole("button", { name: "Share my answer" }).click();
    await expect(q.getByText("You answered")).toBeVisible();
  }
  await expect(friend.getByTestId("daily-answer")).toContainText("Our call on Sunday");
  await friend.goto("/world/game");
  await expect(friend.getByTestId("streak-count")).toHaveText("1");
  await expect(friend.getByTestId("leaderboard")).toBeVisible();
  await axe(friend, "game");
});

test("a sealed letter stays hidden until it unlocks", async () => {
  await founder.goto("/world/letters");
  await founder.getByTestId("write-letter").click();
  await founder.getByLabel("On the envelope").fill("For a rainy day");
  await founder.getByLabel("Your letter").fill("Remember the picnic? Let's do it again.");
  await founder.getByText("In a month", { exact: true }).click();
  await expect(founder.getByRole("radio", { name: "In a month" })).toBeChecked();
  await founder.getByTestId("seal-letter").click();
  await expect(founder.getByTestId("letter").filter({ hasText: "For a rainy day" })).toBeVisible();

  await friend.goto("/world/letters");
  await expect(friend.getByTestId("sealed-letter")).toHaveCount(1);
  await expect(friend.getByText("Remember the picnic?")).toHaveCount(0);
  // Time passes (the unlock date moves into the past) and the release job runs.
  sql(`update public.letters set unlock_at = now() - interval '1 minute' where title = 'For a rainy day'`);
  sql(`select private.release_letters()`);
  expect(sql(`select count(*) from public.notifications where type = 'letter' and recipient_id = '${uid(FRIEND.email)}'`)).toBe("1");
  await friend.reload();
  const letter = friend.getByTestId("letter").filter({ hasText: "For a rainy day" });
  await expect(letter.getByText("Ready to open ✦")).toBeVisible();
  await letter.getByRole("button", { name: "Open" }).click();
  // Celebrations also fade on their own.
  await expect(friend.getByRole("button", { name: "Lovely" })).toHaveCount(0, { timeout: 8000 });
  await expect(letter.getByText("Remember the picnic?")).toBeVisible();
  await expect.poll(() => sql(`select opened_at is not null from public.letters where title = 'For a rainy day'`)).toBe("t");
  await axe(friend, "letters");
});

test("surprise envelopes open and world pages fit on a phone", async () => {
  await friend.goto("/world/surprise");
  await friend.getByTestId("envelope").click();
  await expect(friend.getByTestId("surprise-card")).toBeVisible();
  for (const path of ["/world", "/world/adventures", "/world/letters", "/world/game", "/world/surprise", "/someday"]) {
    await friend.goto(path);
    await friend.waitForLoadState("networkidle");
    const overflow = await friend.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await friend.goto("/world");
  await axe(friend, "world");
});
