import { describe, expect, it } from "vitest";
import { passwordSchema } from "@/lib/auth/password-policy";
import { getRequestInfo } from "@/lib/auth/request-info";
import {
  EMAIL_FAILURE_LIMIT,
  isLocked,
  LOCK_DURATION_MS,
  nextStateAfterFailure,
  THROTTLE_WINDOW_MS,
  throttleKey,
} from "@/lib/auth/login-throttle-rules";
import { describeDevice } from "@/lib/describe-device";
import { isSafeImageName } from "@/lib/property-images";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { buildContentSecurityPolicy, isPublicPath } from "@/proxy";

describe("password rules", () => {
  it("rejects passwords under 12 characters and accepts long passphrases", () => {
    expect(passwordSchema.safeParse("short-pass1").success).toBe(false);
    expect(passwordSchema.safeParse("violet canyon tractor").success).toBe(true);
  });
  it("rejects passwords over 128 characters", () => {
    expect(passwordSchema.safeParse("a".repeat(129)).success).toBe(false);
  });
});

describe("sign-in throttle rules", () => {
  const start = new Date("2026-12-18T10:00:00Z");
  const later = (ms: number) => new Date(start.getTime() + ms);

  it("locks after the fifth failure within the window", () => {
    let state = undefined;
    for (let i = 1; i < EMAIL_FAILURE_LIMIT; i++) {
      state = nextStateAfterFailure(state, later(i * 1000), EMAIL_FAILURE_LIMIT);
      expect(isLocked(state, later(i * 1000))).toBe(false);
    }
    state = nextStateAfterFailure(state, later(10_000), EMAIL_FAILURE_LIMIT);
    expect(state.failedAttempts).toBe(EMAIL_FAILURE_LIMIT);
    expect(isLocked(state, later(10_000))).toBe(true);
  });

  it("unlocks once the lock period has passed", () => {
    const state = { failedAttempts: 5, windowStartedAt: start, lockedUntil: later(LOCK_DURATION_MS) };
    expect(isLocked(state, later(LOCK_DURATION_MS - 1))).toBe(true);
    expect(isLocked(state, later(LOCK_DURATION_MS + 1))).toBe(false);
  });

  it("starts counting again after the window expires", () => {
    const state = { failedAttempts: 4, windowStartedAt: start, lockedUntil: null };
    expect(nextStateAfterFailure(state, later(THROTTLE_WINDOW_MS + 1), EMAIL_FAILURE_LIMIT).failedAttempts).toBe(1);
  });

  it("stores hashed keys, not emails, and treats case the same", () => {
    const key = throttleKey("email", "Person@Example.com");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("example");
    expect(key).toBe(throttleKey("email", "person@example.com"));
    expect(key).not.toBe(throttleKey("ip", "person@example.com"));
  });
});

describe("redirects after sign-in", () => {
  it("allows paths on this site", () => {
    expect(safeRedirectPath("/account")).toBe("/account");
    expect(safeRedirectPath("/opportunities?region=uk")).toBe("/opportunities?region=uk");
  });
  it("refuses other domains and odd values", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null, 42])
      expect(safeRedirectPath(bad)).toBe("/");
  });
});

describe("protected photo names", () => {
  it("accepts plain photo names", () => {
    expect(isSafeImageName("eq-bristol-1.jpg")).toBe(true);
    expect(isSafeImageName("18-glebe-road-huntingdon-2.jpg")).toBe(true);
  });
  it("refuses anything that could reach another folder or file", () => {
    for (const bad of ["../.env.local", "..%2F.env.local", "eq-bristol-1.png", "EQ-1.jpg", "a/b-1.jpg", "eq-bristol.jpg", ".jpg"])
      expect(isSafeImageName(bad)).toBe(false);
  });
});

describe("request details", () => {
  it("takes the first forwarded IP and discards invalid values", () => {
    expect(getRequestInfo(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })).ipAddress).toBe("203.0.113.7");
    expect(getRequestInfo(new Headers({ "x-forwarded-for": "not-an-ip" })).ipAddress).toBeNull();
    expect(getRequestInfo(new Headers()).ipAddress).toBeNull();
  });
  it("describes common devices", () => {
    expect(describeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15")).toBe("Safari on macOS");
    expect(describeDevice(null)).toBe("Unknown device");
  });
});

describe("content security policy", () => {
  it("only allows scripts carrying this request's nonce in production", () => {
    const csp = buildContentSecurityPolicy("abc123", false, true);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("keeps only the sign-in page public", () => {
    expect(isPublicPath("/sign-in")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/account")).toBe(false);
    expect(isPublicPath("/sign-in-other")).toBe(false);
  });
});
