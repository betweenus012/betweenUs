import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { sameOrigin } from "@/lib/same-origin";

describe("sameOrigin", () => {
  it("stays on the host the browser used, keeping path and query", () => {
    const req = new NextRequest("http://localhost:3100/auth/callback?code=x", { headers: { host: "127.0.0.1:3100" } });
    expect(sameOrigin(req, "/invite/abc?auto=1").toString()).toBe("http://127.0.0.1:3100/invite/abc?auto=1");
  });
  it("uses the forwarded host and protocol behind a proxy", () => {
    const req = new NextRequest("http://internal/auth/callback", {
      headers: { host: "internal", "x-forwarded-host": "between-us-olive-six.vercel.app", "x-forwarded-proto": "https" },
    });
    expect(sameOrigin(req, "/").toString()).toBe("https://between-us-olive-six.vercel.app/");
  });
  it("never leaves the origin, even for a protocol-relative path", () => {
    const req = new NextRequest("https://a.example/x", { headers: { host: "a.example" } });
    expect(sameOrigin(req, "//evil.example/steal").host).toBe("a.example");
  });
});
