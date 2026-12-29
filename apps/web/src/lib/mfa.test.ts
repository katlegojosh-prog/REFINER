import { describe, expect, it } from "vitest";

import { cleanCode, codeReady } from "./mfa";

describe("the phone code field", () => {
  it("keeps the digits of a pasted code", () => {
    expect(cleanCode("123 456")).toBe("123456");
    expect(cleanCode("123-456")).toBe("123456");
  });

  it("drops letters and stops at six digits", () => {
    expect(cleanCode("12ab34")).toBe("1234");
    expect(cleanCode("1234567")).toBe("123456");
  });

  it("is ready only with all six digits", () => {
    expect(codeReady("123456")).toBe(true);
    expect(codeReady("12345")).toBe(false);
    expect(codeReady("")).toBe(false);
  });
});
