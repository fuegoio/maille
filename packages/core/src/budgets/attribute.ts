import _ from "lodash";

import { AccountType } from "../accounts/index";
import { accountTypeToActivityType } from "../activities/reconciliation";
import { ActivityType, type ActivityAmounts, type Transaction } from "../activities/types";

/** An account as seen by budget attribution. */
export type AttributedAccount = {
  id: string;
  type: AccountType;
  /** The owner's share of the account; 1 when the account is not shared. */
  proportion: number;
};

/**
 * The activity's per-type amounts attributed to one owner: the same
 * derivation as getActivityAmounts, but each leg's contribution is weighted
 * by the owner's proportion on the typed account that gives the leg its
 * type. With every proportion at 1 this is exactly getActivityAmounts.
 *
 * Shared accounts exist as per-user copies linked by a sharing proportion,
 * so each owner's ledger attributes its own share and the shares across
 * owners sum to the full amount — no cross-user reads are needed.
 *
 * Neutral transactions (no typed account on either side) have no typed
 * account to weight by; they count once, weighted by the destination
 * account's proportion.
 */
export const getActivityAttributedAmounts = (
  transactions: Transaction[],
  accounts: AttributedAccount[],
): ActivityAmounts => {
  const amounts: ActivityAmounts = {
    [ActivityType.EXPENSE]: 0,
    [ActivityType.REVENUE]: 0,
    [ActivityType.INVESTMENT]: 0,
    [ActivityType.ASSET]: 0,
    [ActivityType.NEUTRAL]: 0,
  };

  for (const transaction of transactions) {
    const fromAccount = accounts.find((a) => a.id === transaction.fromAccount);
    const toAccount = accounts.find((a) => a.id === transaction.toAccount);
    const fromType = fromAccount ? accountTypeToActivityType(fromAccount.type) : null;
    const toType = toAccount ? accountTypeToActivityType(toAccount.type) : null;

    if (fromType && fromAccount) {
      const attributed = transaction.amount * fromAccount.proportion;
      if (fromType === ActivityType.EXPENSE) {
        amounts[ActivityType.EXPENSE] -= attributed;
      } else if (fromType === ActivityType.REVENUE) {
        amounts[ActivityType.REVENUE] += attributed;
      } else if (fromType === ActivityType.INVESTMENT) {
        amounts[ActivityType.INVESTMENT] -= attributed;
      } else if (fromType === ActivityType.ASSET) {
        amounts[ActivityType.ASSET] -= attributed;
      }
    }

    if (toType && toAccount) {
      const attributed = transaction.amount * toAccount.proportion;
      if (toType === ActivityType.EXPENSE) {
        amounts[ActivityType.EXPENSE] += attributed;
      } else if (toType === ActivityType.REVENUE) {
        amounts[ActivityType.REVENUE] -= attributed;
      } else if (toType === ActivityType.INVESTMENT) {
        amounts[ActivityType.INVESTMENT] += attributed;
      } else if (toType === ActivityType.ASSET) {
        amounts[ActivityType.ASSET] += attributed;
      }
    }

    if (!fromType && !toType) {
      amounts[ActivityType.NEUTRAL] += transaction.amount * (toAccount?.proportion ?? 1);
    }
  }

  return {
    [ActivityType.EXPENSE]: _.round(amounts[ActivityType.EXPENSE], 2),
    [ActivityType.REVENUE]: _.round(amounts[ActivityType.REVENUE], 2),
    [ActivityType.INVESTMENT]: _.round(amounts[ActivityType.INVESTMENT], 2),
    [ActivityType.ASSET]: _.round(amounts[ActivityType.ASSET], 2),
    [ActivityType.NEUTRAL]: _.round(amounts[ActivityType.NEUTRAL], 2),
  };
};
