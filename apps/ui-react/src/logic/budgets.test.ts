import type { BudgetPeriodRow } from "@maille/core/budgets";

import { ActivityType } from "@maille/core/activities";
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
  it("marks an expense under the available allowance as good", () => {
    expect(getSpentTone(row({ spent: 140 }), ActivityType.EXPENSE)).toBe(
      "good",
    );
  });

  it("marks an expense at the allowance as good", () => {
    expect(getSpentTone(row({ spent: 300 }), ActivityType.EXPENSE)).toBe(
      "good",
    );
  });

  it("marks an expense over the available allowance as bad", () => {
    expect(getSpentTone(row({ spent: 350 }), ActivityType.EXPENSE)).toBe("bad");
  });

  it("counts carried over and adjustments in the available allowance", () => {
    expect(
      getSpentTone(row({ spent: 350, carriedOver: 100 }), ActivityType.EXPENSE),
    ).toBe("good");
    expect(
      getSpentTone(
        row({ spent: 350, adjustments: -100 }),
        ActivityType.EXPENSE,
      ),
    ).toBe("bad");
  });

  it("inverts the polarity for revenue: meeting the target is good", () => {
    expect(getSpentTone(row({ spent: 300 }), ActivityType.REVENUE)).toBe(
      "good",
    );
    expect(getSpentTone(row({ spent: 450 }), ActivityType.REVENUE)).toBe(
      "good",
    );
  });

  it("marks revenue below the target as bad", () => {
    expect(getSpentTone(row({ spent: 140 }), ActivityType.REVENUE)).toBe("bad");
    expect(getSpentTone(row({ spent: 0 }), ActivityType.REVENUE)).toBe("bad");
  });
});
