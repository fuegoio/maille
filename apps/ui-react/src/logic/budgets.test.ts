import type { BudgetPeriodRow } from "@maille/core/budgets";

import { describe, expect, it } from "vitest";

import { getSpentTone } from "./budgets";

const row = (partial: Partial<BudgetPeriodRow> = {}): BudgetPeriodRow => ({
  periodStart: new Date(2026, 0, 1),
  periodEnd: new Date(2026, 1, 1),
  allowance: 300,
  spent: 0,
  planned: 0,
  adjustments: 0,
  carriedOver: 0,
  remaining: 300,
  projected: 300,
  ...partial,
});

describe("getSpentTone", () => {
  it("marks spent under the available allowance as good", () => {
    expect(getSpentTone(row({ spent: 140 }))).toBe("good");
  });

  it("marks spent at the allowance as good", () => {
    expect(getSpentTone(row({ spent: 300 }))).toBe("good");
  });

  it("marks spent over the available allowance as bad", () => {
    expect(getSpentTone(row({ spent: 350 }))).toBe("bad");
  });

  it("marks zero spent against a large allowance as good", () => {
    expect(getSpentTone(row({ spent: 0, allowance: 9000 }))).toBe("good");
  });

  it("counts carried over and adjustments in the available allowance", () => {
    expect(getSpentTone(row({ spent: 350, carriedOver: 100 }))).toBe("good");
    expect(getSpentTone(row({ spent: 350, adjustments: -100 }))).toBe("bad");
  });
});
