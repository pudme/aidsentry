import { describe, expect, it } from "vitest";
import { allowLocalAuth } from "./mode.js";

describe("AIDSENTRY_MODE", () => {
  it("does not allow fake auth when mode is aws", () => {
    expect(allowLocalAuth("aws")).toBe(false);
  });

  it("allows fake auth when mode is local", () => {
    expect(allowLocalAuth("local")).toBe(true);
  });
});
