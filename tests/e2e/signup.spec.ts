import { test, expect, type Browser } from "@playwright/test";
import { PASSWORD, STRANGER } from "./fixtures";
import { confirmationLink } from "./mail";

// Normal sign-up: name, email, password, confirmation by email, then straight on — no second
// sign-in. Tests that need to read the confirmation email run only against the local stack
// (its mail catcher); the rest are safe against production, where they create no account.
const LOCAL = process.env.E2E_PROD_CONFIRM !== "yes";
const NEWCOMER = { email: "newcomer@e2e.test", name: "Layla" };
const PENDING = { email: "pending@e2e.test", name: "Huda" };

test.describe.configure({ mode: "serial" });

async function page(browser: Browser) {
  return (await browser.newContext({ timezoneId: "Asia/Riyadh", locale: "en-US" })).newPage();
}

test("sign in and sign up link to each other, keeping where you were going", async ({ browser }) => {
  const p = await page(browser);
  await p.goto("/login?next=%2Ftime");
  await p.getByTestId("to-signup").click();
  await expect(p).toHaveURL(/\/signup\?next=%2Ftime$/);
  await expect(p.getByRole("heading", { level: 1 })).toBeVisible();
  await p.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(p).toHaveURL(/\/login\?next=%2Ftime$/);
  await p.context().close();
});

test("sign-up checks the form before sending anything", async ({ browser }) => {
  const p = await page(browser);
  await p.goto("/signup");
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p.getByText("Required").first()).toBeVisible();
  await p.getByLabel("Your name").fill("Someone");
  await p.getByLabel("Email").fill("not-an-email");
  await p.getByLabel("Password", { exact: true }).fill("short");
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p.getByText("At least 8 characters.").first()).toBeVisible();
  await expect(p.getByTestId("check-email")).toHaveCount(0);
  await p.context().close();
});

test("an existing account is pointed to sign in", async ({ browser }) => {
  const p = await page(browser);
  await p.goto("/signup");
  await p.getByLabel("Your name").fill("Again");
  await p.getByLabel("Email").fill(STRANGER.email);
  await p.getByLabel("Password", { exact: true }).fill("another-Password-9");
  await p.getByLabel("Confirm password").fill("another-Password-9");
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p.getByText("There's already an account for this email.")).toBeVisible();
  await p.getByRole("link", { name: "Sign in instead" }).click();
  await expect(p).toHaveURL(/\/login$/);
  await p.context().close();
});

test("a new person signs up, confirms by email and is signed in — no second sign-in", async ({ browser }) => {
  test.skip(!LOCAL, "reads the confirmation email from the local mail catcher");
  const p = await page(browser);
  await p.goto("/signup");
  await p.getByLabel("Your name").fill(NEWCOMER.name);
  await p.getByLabel("Email").fill(NEWCOMER.email);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByLabel("Confirm password").fill(PASSWORD);
  const sentAt = Date.now();
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p.getByTestId("check-email")).toContainText(NEWCOMER.email);

  await p.goto(await confirmationLink(NEWCOMER.email, sentAt));
  // Signed in, and onboarding says where they stand: not the founder, no invitation yet.
  await expect(p).toHaveURL(/\/welcome$/);
  await expect(p.getByTestId("welcome-waiting")).toBeVisible();
  await expect(p.getByText(`Signed in as ${NEWCOMER.email}`)).toBeVisible();
  await p.reload();
  await expect(p.getByTestId("welcome-waiting")).toBeVisible();
  // Not founder, not invited: no way to create a space or see anything inside one.
  await expect(p.getByRole("button", { name: "Create our space" })).toHaveCount(0);
  await p.goto("/messages");
  await expect(p).toHaveURL(/\/welcome$/);
  await p.context().close();

  // The chosen password works on its own afterwards.
  const again = await page(browser);
  await again.goto("/login");
  await again.getByLabel("Email").fill(NEWCOMER.email);
  await again.getByLabel("Password").fill(PASSWORD);
  await again.getByRole("button", { name: "Sign in" }).click();
  await expect(again).toHaveURL(/\/welcome$/);
  await again.context().close();
});

test("signing in before confirming explains it, resends, and a link opened elsewhere still confirms", async ({ browser }) => {
  test.skip(!LOCAL, "reads the confirmation email from the local mail catcher");
  const p = await page(browser);
  await p.goto("/signup");
  await p.getByLabel("Your name").fill(PENDING.name);
  await p.getByLabel("Email").fill(PENDING.email);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByLabel("Confirm password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create account" }).click();
  await expect(p.getByTestId("check-email")).toBeVisible();

  await p.goto("/login");
  await p.getByLabel("Email").fill(PENDING.email);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Sign in" }).click();
  await expect(p.getByText("Please confirm your email first", { exact: false })).toBeVisible();
  const resentAt = Date.now();
  await p.getByRole("button", { name: "Send the confirmation email again" }).click();
  await expect(p.getByRole("button", { name: /Sent/ })).toBeVisible();

  // Opened in a different browser (no PKCE verifier there): confirmed, asked to sign in.
  const other = await page(browser);
  await other.goto(await confirmationLink(PENDING.email, resentAt));
  await expect(other).toHaveURL(/\/login\?error=confirmed/);
  await expect(other.getByText("Your email is confirmed. Sign in to continue.")).toBeVisible();
  await other.getByLabel("Email").fill(PENDING.email);
  await other.getByLabel("Password").fill(PASSWORD);
  await other.getByRole("button", { name: "Sign in" }).click();
  await expect(other).toHaveURL(/\/welcome$/);
  for (const x of [p, other]) await x.context().close();
});
