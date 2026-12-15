import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { FOUNDER, FRIEND, PASSWORD, STRANGER } from "./fixtures";
import { confirmationLink } from "./mail";

const sql = (q: string) => execFileSync("psql", [process.env.LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres", "-X", "-qAt", "-c", q]).toString().trim();

// One serial story through the whole product with two real people (and one outsider).
test.describe.configure({ mode: "serial" });

let founder: Page;
let friend: Page;
let inviteLink = "";

async function newPerson(browser: Browser, mobile: boolean) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, timezoneId: "Asia/Riyadh", locale: "en-US" }
    : { viewport: { width: 1280, height: 860 }, timezoneId: "Asia/Riyadh", locale: "en-US" });
  return ctx.newPage();
}

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function axe(page: Page, label: string) {
  // Entrance animations fade content in; measure contrast on the settled page.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`)).toEqual([]);
}

test.beforeAll(async ({ browser }) => {
  founder = await newPerson(browser, false);
  friend = await newPerson(browser, true);
});

test("unauthenticated visitors are sent to sign in", async () => {
  await friend.goto("/messages");
  await expect(friend).toHaveURL(/\/login\?next=%2Fmessages/);
  await axe(friend, "login");
});

test("founder signs in, creates the space and gets an invitation link right away", async ({ baseURL }) => {
  await founder.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(founder, FOUNDER.email);
  if (process.env.E2E_SPACE_EXISTS === "yes") {
    // Production re-runs use a prepared test space.
    await expect(founder).toHaveURL(/\/$/);
    await founder.goto("/settings");
    await founder.getByRole("button", { name: "Create invitation link" }).click();
  } else {
    await expect(founder).toHaveURL(/\/welcome/);
    await expect(founder.getByRole("heading", { name: "Create your private space" })).toBeVisible();
    await axe(founder, "welcome");
    await founder.getByLabel("Space name").fill("Noor & Sara");
    await founder.getByRole("button", { name: "Create our space" }).click();
    // The link is made automatically, no email needed.
    await expect(founder.getByTestId("space-ready")).toBeVisible();
    await expect(founder.getByRole("heading", { name: "Now invite your best friend" })).toBeVisible();
  }
  const link = founder.getByTestId("invite-link");
  await expect(link).toContainText("/invite/");
  inviteLink = (await link.textContent())!.trim();
  expect(inviteLink).toMatch(/\/invite\/[0-9a-f]{64}$/);
  // The link points at this site (in production: the configured public URL, never localhost).
  expect(new URL(inviteLink).origin).toBe(new URL(baseURL!).origin);
  await founder.getByTestId("copy-invite").click();
  await expect(founder.getByTestId("copy-invite")).toHaveText("Copied");
  expect(await founder.evaluate(() => navigator.clipboard.readText())).toBe(inviteLink);
  if (process.env.E2E_SPACE_EXISTS !== "yes") {
    await axe(founder, "space ready");
    await founder.getByRole("button", { name: "Enter our space" }).click();
    await expect(founder).toHaveURL(/\/$/);
  }
});

test("a new link replaces the old one", async ({ browser }) => {
  await founder.goto("/settings#invite");
  await expect(founder.getByText("An invitation link is waiting to be used")).toBeVisible();
  await founder.getByRole("button", { name: "Create a new link" }).click();
  const link = founder.getByTestId("invite-link");
  await expect(link).toContainText("/invite/");
  const fresh = (await link.textContent())!.trim();
  expect(fresh).not.toBe(inviteLink);
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(new URL(inviteLink).pathname);
  await expect(anon.getByText("This invitation was withdrawn.")).toBeVisible();
  await anon.context().close();
  inviteLink = fresh;
});

test("sign-in works without JavaScript and never puts credentials in the URL", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  await page.goto("/login");
  await page.getByLabel("Email").fill(STRANGER.email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login\?error=invalid/);
  await expect(page.getByRole("alert")).toContainText("don't match");
  await page.getByLabel("Email").fill(STRANGER.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Signed in on this very host (not bounced back to sign-in on another hostname).
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:3100\/welcome$|^https:\/\/[^/]+\/welcome$/);
  expect(urls.filter((u) => u.includes("password") || u.includes(encodeURIComponent(PASSWORD)))).toEqual([]);
  await ctx.close();
});

test("friend opens the link, signs up, confirms their email and lands in the space", async () => {
  await friend.goto(new URL(inviteLink).pathname);
  await expect(friend.getByText("You're invited").first()).toBeVisible();
  await expect(friend.getByRole("heading", { name: "Noor & Sara" })).toBeVisible();
  await expect(friend.getByText("Noor invited you to Noor & Sara.")).toBeVisible();
  await axe(friend, "invite");
  // An open link: the friend uses whichever email they like.
  await expect(friend.getByLabel("Email")).not.toHaveAttribute("readonly", "");
  await friend.getByLabel("Email").fill(FRIEND.email);
  await friend.getByLabel("Your name").fill(FRIEND.name);
  await friend.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await friend.getByLabel("Confirm password").fill(PASSWORD + "x");
  await friend.getByRole("button", { name: "Create account" }).click();
  await expect(friend.getByText("Passwords don't match", { exact: false })).toBeVisible();
  await friend.getByLabel("Confirm password").fill(PASSWORD);
  const sentAt = Date.now();
  await friend.getByRole("button", { name: "Create account" }).click();
  await expect(friend.getByTestId("check-email")).toContainText(FRIEND.email);
  // Not a member until the email is confirmed.
  expect(await sql(`select count(*) from public.friendship_members m join auth.users u on u.id = m.user_id where u.email = '${FRIEND.email}'`)).toBe("0");

  // Opening the email's link (on this device) signs them in and the invitation accepts itself.
  await friend.goto(await confirmationLink(FRIEND.email, sentAt));
  await expect(friend).toHaveURL(/\/$/);
  await expect(friend.getByRole("heading", { level: 1 })).toContainText(FRIEND.name);
  // The session survives a refresh: still in the space, not sent to sign in.
  await friend.reload();
  await expect(friend).toHaveURL(/\/$/);
  await expect(friend.getByRole("heading", { level: 1 })).toContainText(FRIEND.name);
  await axe(friend, "home");
});

test("the used link cannot be reused", async ({ browser }) => {
  const anon = await (await browser.newContext()).newPage();
  await anon.goto(new URL(inviteLink).pathname);
  await expect(anon.getByText("already been used", { exact: false })).toBeVisible();
  await anon.context().close();
});

test("an outsider holding the link cannot get in, and sees nothing of the space", async ({ browser }) => {
  const outsider = await newPerson(browser, true);
  await signIn(outsider, STRANGER.email);
  await expect(outsider).toHaveURL(/\/welcome/);
  await outsider.goto(new URL(inviteLink).pathname);
  await expect(outsider.getByText("already been used", { exact: false })).toBeVisible();
  await expect(outsider.getByRole("button", { name: "Accept invitation" })).toHaveCount(0);
  await expect(outsider.getByText("Noor & Sara")).toHaveCount(0);
  await outsider.goto("/messages");
  await expect(outsider).toHaveURL(/\/welcome/);
  // They may start a space of their own, separate from Noor & Sara's.
  await expect(outsider.getByRole("button", { name: "Create our space" })).toBeVisible();
  expect(await sql(`select count(*) from public.friendship_members m join auth.users u on u.id = m.user_id where u.email = '${STRANGER.email}'`)).toBe("0");
  await outsider.context().close();
});

test("messages arrive in realtime", async () => {
  await founder.goto("/messages");
  await friend.goto("/messages");
  await expect(founder.getByLabel("Write something…")).toBeEnabled();
  await friend.getByLabel("Write something…").fill("Hello from Sara");
  // On the phone the composer must sit above the tab bar: a real tap on Send has to land on it.
  const send = friend.getByRole("button", { name: "Send" });
  const box = (await send.boundingBox())!;
  const hit = await friend.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("aria-label"), [box.x + box.width / 2, box.y + box.height / 2]);
  expect(hit).toBe("Send");
  await send.click();
  await expect(founder.getByText("Hello from Sara")).toBeVisible();
  await founder.getByLabel("Write something…").fill("Hi Sara!");
  await founder.getByRole("button", { name: "Send" }).click();
  await expect(friend.getByText("Hi Sara!")).toBeVisible();
  // Plain messages carry no reply quote.
  await expect(friend.getByTestId("reply-quote")).toHaveCount(0);
  // Reply to Noor's message with a reaction first.
  const bubble = friend.locator("li", { hasText: "Hi Sara!" }).last();
  await bubble.getByRole("button", { name: "Message options" }).click();
  await friend.getByRole("menuitem").first().click();
  await bubble.getByRole("button", { name: "Message options" }).click();
  await friend.getByRole("button", { name: "Reply" }).click();
  await friend.getByLabel("Write something…").fill("Replying to you");
  await friend.getByLabel("Write something…").press("Enter");
  await expect(founder.getByTestId("reply-quote")).toHaveCount(1);
  await expect(founder.getByTestId("reply-quote")).toContainText("Hi Sara!");
  await axe(friend, "messages");
});

test("connection status is shared, never inferred", async () => {
  await friend.goto("/");
  await friend.getByRole("button", { name: /Your status/ }).click();
  await friend.getByRole("radio", { name: /Thinking of you/ }).click();
  await expect(friend.getByRole("radio", { name: /Thinking of you/ })).toHaveAttribute("aria-checked", "true");
  await friend.getByLabel("A few words (optional)").fill("on the train");
  await friend.getByRole("button", { name: "Share", exact: true }).click();
  await expect(friend.getByRole("button", { name: /Your status/ })).toContainText("Thinking of you");
  await founder.goto("/");
  await expect(founder.getByText("on the train").first()).toBeVisible();
  await expect(founder.getByText("Thinking of you").first()).toBeVisible();
});

test("a call invitation can be sent and accepted", async () => {
  await founder.goto("/time?tab=plans");
  await founder.getByRole("button", { name: "New invitation" }).first().click();
  await founder.getByLabel("Title").fill("Coffee call");
  await founder.getByRole("button", { name: "Send invitation" }).click();
  await expect(founder).toHaveURL(/\/time\/events\/[0-9a-f-]{36}/);

  await friend.goto("/");
  await expect(friend.getByText("Coffee call")).toBeVisible();
  await friend.getByText("Coffee call").click();
  await friend.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(friend.getByText("Confirmed").first()).toBeVisible();
  await axe(friend, "event");

  await founder.goto("/");
  await expect(founder.getByText("Coffee call")).toBeVisible();
});

test("availability overlap is shown to both", async () => {
  for (const page of [founder, friend]) {
    await page.goto("/time?tab=mine");
    await page.getByRole("button", { name: "Add availability" }).first().click();
    for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
      await page.getByRole("button", { name: day, exact: true }).click();
    }
    await page.locator("#av-start").fill("08:00");
    await page.locator("#av-end").fill("23:00");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("08:00–23:00").first()).toBeVisible();
  }
  await founder.goto("/time");
  await expect(founder.getByText(/h free together/).first()).toBeVisible();
  await friend.goto("/time");
  await expect(friend.getByText(/h free together/).first()).toBeVisible();
});

test("reminders and life updates are shared", async () => {
  await founder.goto("/reminders?new=1");
  await founder.getByLabel("What").fill("Sara's dentist appointment");
  await founder.getByRole("button", { name: "Save" }).click();
  await expect(founder.getByText("Sara's dentist appointment")).toBeVisible();

  await friend.goto("/updates?new=1");
  await friend.locator("#update-body").fill("Finished the big project today!");
  await friend.getByRole("button", { name: "Share", exact: true }).click();
  await expect(friend.getByText("Finished the big project today!")).toBeVisible();

  await founder.goto("/updates");
  await expect(founder.getByText("Finished the big project today!")).toBeVisible();
  await friend.goto("/reminders");
  await expect(friend.getByText("Sara's dentist appointment")).toBeVisible();
  await axe(friend, "reminders");
});

test("someday ideas can be added", async () => {
  await friend.goto("/someday");
  await friend.getByRole("button", { name: "Add idea" }).first().click();
  await friend.getByRole("textbox", { name: "Idea" }).fill("Try the new café downtown");
  await friend.getByRole("button", { name: "Save" }).click();
  await expect(friend.getByText("Try the new café downtown")).toBeVisible();
  await founder.goto("/someday");
  await expect(founder.getByText("Try the new café downtown")).toBeVisible();
  await axe(friend, "someday");
});

test("switching to Arabic renders right-to-left", async () => {
  await friend.goto("/settings");
  await friend.getByText("العربية", { exact: true }).click();
  await expect(friend.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(friend.locator("html")).toHaveAttribute("lang", "ar");
  await friend.goto("/");
  await expect(friend.locator("html")).toHaveAttribute("dir", "rtl");
  await axe(friend, "home-ar");
  await friend.goto("/settings");
  await friend.getByText("English", { exact: true }).click();
  await expect(friend.locator("html")).toHaveAttribute("dir", "ltr");
});

test("the space is complete: no further invitations", async () => {
  await founder.goto("/settings");
  await expect(founder.getByLabel("Friend's email (optional)")).toHaveCount(0);
  await axe(founder, "settings");
});

test("mobile layout does not overflow horizontally", async () => {
  for (const path of ["/", "/time", "/messages", "/updates", "/someday", "/reminders", "/settings"]) {
    await friend.goto(path);
    await friend.waitForLoadState("networkidle");
    const overflow = await friend.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("PWA manifest and service worker are served", async () => {
  // Fetched through the browser, exactly as a phone installing the app would.
  const m = await friend.goto("/manifest.webmanifest");
  expect(m?.ok()).toBeTruthy();
  const json = await m!.json();
  expect(json.display).toBe("standalone");
  expect(json.icons.length).toBeGreaterThan(2);
  const sw = await friend.goto("/sw.js");
  expect(sw?.ok()).toBeTruthy();
  expect(await sw!.text()).toContain("notificationclick");
  const off = await friend.goto("/offline");
  expect(off?.ok()).toBeTruthy();
  await friend.goto("/");
  const registered = await friend.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  expect(registered).toBe(true);
});
