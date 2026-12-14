import { execFileSync } from "node:child_process";
import { test, expect, type Browser } from "@playwright/test";
import { FOUNDER, PASSWORD } from "./fixtures";

// An invitation sent by Supabase Auth itself (the Dashboard's "Invite user"): the email link
// goes to Supabase's /auth/v1/verify, which redirects to the site with the session in the URL
// fragment. The person must end up signed in ON THIS SITE, choose a password, and continue.
//
// Local runs create a real invitation link with the local Auth admin API. Production runs
// pass a link prepared for a fresh, temporary account (E2E_AUTH_LINK / E2E_AUTH_LINK_EMAIL).
const INVITED = process.env.E2E_AUTH_LINK_EMAIL ?? "invited@e2e.test";
const LOCAL = !process.env.E2E_AUTH_LINK;
let link = process.env.E2E_AUTH_LINK ?? "";

async function signedIn(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  return page;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ baseURL }) => {
  if (link) return;
  const api = process.env.LOCAL_API_URL;
  const key = process.env.LOCAL_SERVICE_ROLE_KEY;
  test.skip(!api || !key, "needs the local stack (or E2E_AUTH_LINK for a production run)");
  const res = await fetch(`${api}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: key!, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "invite", email: INVITED, redirect_to: baseURL }),
  });
  expect(res.ok, await res.clone().text()).toBeTruthy();
  link = (await res.json()).action_link;
});

test("a Supabase invitation link signs the person in on this site and asks for a password", async ({ page, baseURL }) => {
  await page.goto(link);
  await expect(page).toHaveURL(/\/auth\/set-password$/);
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  expect(page.url()).not.toContain("access_token");
  await expect(page.getByText(`Signed in as ${INVITED}`)).toBeVisible();

  await page.getByLabel("What should they call you?").fill("Invited Friend");
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save and continue" }).click();

  // Not part of a space yet, and not the founder: the app says what to do next.
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Waiting for an invitation" })).toBeVisible();

  // The session is stored, not just held in memory: a refresh keeps them signed in.
  await page.reload();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { name: "Waiting for an invitation" })).toBeVisible();
});

test("the chosen password works for signing in again", async ({ browser }) => {
  const page = await signedIn(browser, INVITED);
  await expect(page).toHaveURL(/\/welcome$/);
  await page.context().close();
});

test("a used invitation link explains itself instead of failing silently", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?error=link$/);
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  await expect(page.getByText("This link is invalid or has expired")).toBeVisible();
  await page.context().close();
});

// The rest of the story: that account is then invited into the space by the founder
// (the in-app invitation link) and must end up IN the space, and stay there on refresh.
test("the founder's invitation takes that account into the space, and a refresh keeps it there", async ({ browser, baseURL }) => {
  const founder = await signedIn(browser, FOUNDER.email);
  if (process.env.E2E_SPACE_EXISTS === "yes") {
    await expect(founder).toHaveURL(/\/$/);
    await founder.goto("/settings");
  } else {
    await expect(founder).toHaveURL(/\/welcome$/);
    await founder.getByRole("button", { name: "Create our space" }).click();
    await expect(founder).toHaveURL(/\/settings/);
  }
  await founder.getByLabel("Friend's email").fill(INVITED);
  await founder.getByRole("button", { name: "Create invitation link" }).click();
  const inviteLink = (await founder.getByTestId("invite-link").textContent())!.trim();
  expect(new URL(inviteLink).origin).toBe(new URL(baseURL!).origin);

  // Not signed in yet: the invitation says the account exists and asks them to sign in first.
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(new URL(inviteLink).pathname);
  await friend.getByRole("link", { name: "Sign in to accept" }).click();
  await friend.getByLabel("Email").fill(INVITED);
  await friend.getByLabel("Password").fill(PASSWORD);
  await friend.getByRole("button", { name: "Sign in" }).click();
  await expect(friend).toHaveURL(new RegExp(`/invite/[0-9a-f]{64}$`));
  await expect(friend.getByRole("button", { name: "Accept invitation" })).toBeVisible();

  // Signed in without the link (e.g. straight to the site): the app finds the invitation
  // waiting for this email and offers it, instead of a dead end.
  await friend.goto("/");
  await expect(friend).toHaveURL(/\/welcome$/);
  await expect(friend.getByTestId("welcome-invited")).toBeVisible();
  await friend.getByRole("button", { name: "Accept invitation" }).click();

  // In the space on this site, not on sign-in.
  await expect(friend).toHaveURL(/\/$/);
  expect(new URL(friend.url()).origin).toBe(new URL(baseURL!).origin);
  await expect(friend.getByRole("heading", { level: 1 })).toContainText("Invited Friend");
  await friend.reload();
  await expect(friend).toHaveURL(/\/$/);
  await expect(friend.getByRole("heading", { level: 1 })).toContainText("Invited Friend");
  await friend.goto("/messages");
  await expect(friend).toHaveURL(/\/messages$/);

  // A brand-new browser session: signing in goes straight into the space.
  const again = await signedIn(browser, INVITED);
  await expect(again).toHaveURL(/\/$/);
  await expect(again.getByRole("heading", { level: 1 })).toContainText("Invited Friend");
  for (const p of [founder, friend, again]) await p.context().close();
});

// Local runs only: leave the local database as the main story expects it (no space yet).
test.afterAll(() => {
  if (!LOCAL) return;
  const db = process.env.LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  if (!["127.0.0.1", "localhost"].includes(new URL(db).hostname)) throw new Error("refusing non-local cleanup");
  execFileSync("psql", [db, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-c",
    `delete from public.friendship_spaces; delete from auth.users where email = '${INVITED}';`]);
});
