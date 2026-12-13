import { describe, expect, it } from "vitest";
import { AppError, isAppError } from "./errors.js";

describe("AppError", () => {
  it("serializes without a stack for clients", () => {
    const err = new AppError("VALIDATION", "Invalid input", 400, { field: "email" });
    expect(err.toClientJSON()).toEqual({
      error: {
        code: "VALIDATION",
        message: "Invalid input",
        details: { field: "email" },
      },
    });
    expect(isAppError(err)).toBe(true);
  });
});
