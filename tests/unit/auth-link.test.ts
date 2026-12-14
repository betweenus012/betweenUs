import { describe, expect, it } from "vitest";
import { destinationAfterLink, parseAuthFragment } from "@/lib/auth-link";
import { normalizeSiteUrl } from "@/lib/site-url";

describe("parseAuthFragment", () => {
  it("reads a Supabase invitation redirect", () => {
    expect(parseAuthFragment("#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=invite"))
      .toEqual({ kind: "session", accessToken: "a.b.c", refreshToken: "r1", type: "invite" });
  });
  it("reads an expired-link error", () => {
    expect(parseAuthFragment("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid"))
      .toEqual({ kind: "error", code: "otp_expired" });
  });
  it("ignores ordinary fragments", () => {
    expect(parseAuthFragment("")).toBeNull();
    expect(parseAuthFragment("#invite")).toBeNull();
    expect(parseAuthFragment("#access_token=only")).toBeNull();
  });
});

describe("destinationAfterLink", () => {
  it("asks invited and recovering accounts for a password", () => {
    expect(destinationAfterLink("invite")).toBe("/auth/set-password");
    expect(destinationAfterLink("recovery")).toBe("/auth/set-password");
    expect(destinationAfterLink("magiclink")).toBe("/");
  });
});

describe("normalizeSiteUrl", () => {
  it("keeps only the origin", () => {
    expect(normalizeSiteUrl("https://between-us-olive-six.vercel.app/")).toBe("https://between-us-olive-six.vercel.app");
    expect(normalizeSiteUrl(" https://between-us-olive-six.vercel.app/some/path ")).toBe("https://between-us-olive-six.vercel.app");
  });
  it("never uses a loopback address (local development uses the page's own origin)", () => {
    expect(normalizeSiteUrl("http://localhost:3000")).toBeNull();
    expect(normalizeSiteUrl("http://127.0.0.1:3100")).toBeNull();
    expect(normalizeSiteUrl("http://[::1]:3000")).toBeNull();
  });
  it("falls back (null) when unset or not http(s)", () => {
    expect(normalizeSiteUrl(undefined)).toBeNull();
    expect(normalizeSiteUrl("")).toBeNull();
    expect(normalizeSiteUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSiteUrl("not a url")).toBeNull();
  });
});
