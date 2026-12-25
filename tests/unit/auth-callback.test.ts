// @vitest-environment node
import { describe, expect, it } from "vitest";

import { safeNext } from "@/lib/auth/safe-next";

const BASE = "https://app.sakina.example";

describe("callback safeNext (#50)", () => {
  it.each(["/login/reset/confirm", "/account?tab=1", "/appointments/a-1#top"])(
    "keeps safe relative paths: %s",
    (value) => {
      expect(safeNext(value, BASE)).toBe(value);
    },
  );

  it.each([
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    "/\\evil.com",
    "/%5cevil.com\\",
    "//evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "",
    null,
  ])("rejects unsafe target %s", (value) => {
    expect(safeNext(value, BASE)).toBe("/login/reset/confirm");
  });

  it("rejects control characters injected before a relative path", () => {
    expect(safeNext("/\t//evil.com", BASE)).toBe("/login/reset/confirm");
    expect(safeNext("/\u0000/evil.com", BASE)).toBe("/login/reset/confirm");
  });
});
