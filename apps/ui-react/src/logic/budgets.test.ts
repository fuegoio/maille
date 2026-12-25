import { describe, expect, it } from "vitest";

import { getBalanceTone } from "./budgets";

describe("getBalanceTone", () => {
  it("marks a positive balance as good", () => {
    expect(getBalanceTone(159.3)).toBe("good");
  });

  it("marks a zero balance as good", () => {
    expect(getBalanceTone(0)).toBe("good");
  });

  it("marks a negative balance as bad", () => {
    expect(getBalanceTone(-500)).toBe("bad");
  });
});
