import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const B = "http://127.0.0.1:3100";
const OUT = process.argv[2];
const ADV_PROPOSED = process.argv[3];
const ADV_DONE = process.argv[4];
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const manifest = [];
const DEV = {
  desktop: { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
async function ctxFor(locale, device) {
  const ctx = await b.newContext({ ...DEV[device], timezoneId: "Asia/Riyadh", locale: locale === "ar" ? "ar-SA" : "en-US", permissions: ["microphone"] });
  await ctx.addCookies([{ name: "bu_locale", value: locale, url: B }]);
  return ctx;
}
async function settle(p) {
  await p.waitForLoadState("networkidle").catch(() => {});
  await p.waitForTimeout(900);
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity)).catch(() => {});
}
async function shot(p, locale, device, key, title, full = true) {
  await settle(p);
  const dir = await p.evaluate(() => document.documentElement.dir);
  const file = `shots/${key}-${locale}-${device}.jpg`;
  await p.screenshot({ path: `${OUT}/${file}`, fullPage: full, type: "jpeg", quality: 72 });
  manifest.push({ key, title, locale, device, file, dir });
  console.log(file, dir);
}
async function login(p, email) {
  await p.goto(B + "/login");
  await p.locator("input[type=email]").fill(email);
  await p.locator("input[type=password]").fill("e2e-Password-1");
  await p.locator("form button[type=submit]").first().click();
  await p.waitForURL(/\/$/);
}
for (const locale of (process.argv[5] ?? "en,ar").split(",")) {
  for (const device of ["desktop", "mobile"]) {
    const ctx = await ctxFor(locale, device);
    const p = await ctx.newPage();
    await p.goto(B + "/login"); await shot(p, locale, device, "01-signin", "Sign in", false);
    await p.goto(B + "/signup"); await shot(p, locale, device, "02-signup", "Sign up", false);
    await login(p, "friend@e2e.test");
    if (locale === "ar") {
      await p.goto(B + "/settings");
      await p.getByText("العربية", { exact: true }).click();
      await p.waitForFunction(() => document.documentElement.dir === "rtl");
      await p.goto(B + "/");
    }
    await shot(p, locale, device, "03-home", "Home");
    await p.goto(B + "/world"); await shot(p, locale, device, "04-world", "Our Little World");
    await p.goto(B + "/world/adventures"); await shot(p, locale, device, "05-explorer", "Adventure planner: filters and collection");
    await p.getByTestId("dream-up").click();
    await p.getByTestId("generated-plans").waitFor();
    await p.getByTestId("generated-plans").scrollIntoViewIfNeeded();
    await shot(p, locale, device, "06-generated", "Adventure planner: plans made for you");
    await p.goto(B + "/world/adventures/" + ADV_PROPOSED); await shot(p, locale, device, "07-proposal", "Plan together: a proposal waiting for you");
    await p.goto(B + "/world/adventures/" + ADV_DONE); await shot(p, locale, device, "08-completed", "Plan together: agreed, scheduled and completed");
    await p.goto(B + "/messages"); await shot(p, locale, device, "09-messages", "Messages with voice notes", false);
    await p.getByTestId("voice-start").click();
    await p.waitForTimeout(1800);
    await shot(p, locale, device, "10-recording", "Recording a voice note (pause, cancel, done)", false);
    await p.getByTestId("voice-recording").getByRole("button").last().click();
    await p.getByTestId("voice-preview").waitFor();
    await shot(p, locale, device, "11-preview", "Listening back before sending", false);
    await p.goto(B + "/updates"); await shot(p, locale, device, "12-updates", "Life updates with voice");
    await p.goto(B + "/world/game"); await shot(p, locale, device, "13-streak", "Shared streak, calendar and weekly leaderboard");
    await p.goto(B + "/someday"); await shot(p, locale, device, "14-bucket", "Our bucket list");
    await p.goto(B + "/world/letters"); await shot(p, locale, device, "15-letters", "Letters to future us");
    await p.goto(B + "/world/surprise"); await p.getByTestId("envelope").click().catch(() => {});
    await shot(p, locale, device, "16-surprise", "Surprise me");
    if (locale === "ar") {
      await p.goto(B + "/settings");
      await p.getByText("English", { exact: true }).click();
      await p.waitForFunction(() => document.documentElement.dir === "ltr");
    }
    await ctx.close();
  }
}
writeFileSync(`${OUT}/manifest-${process.argv[5] ?? 'all'}.json`, JSON.stringify(manifest, null, 1));
await b.close();
