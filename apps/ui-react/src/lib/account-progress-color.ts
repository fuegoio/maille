import { AccountType } from "@maille/core/accounts";
import Color from "colorjs.io";

import { tokenColor } from "./token-color";

// Canonical tokens, mirroring ACCOUNT_TYPES_COLOR in stores/accounts.ts.
const BASE_COLOR_TOKENS = {
  [AccountType.BANK_ACCOUNT]: "--account-bank",
  [AccountType.INVESTMENT_ACCOUNT]: "--activity-investment",
  [AccountType.CASH]: "--account-cash",
  [AccountType.LIABILITIES]: "--account-liabilities",
  [AccountType.EXPENSE]: "--activity-expense",
  [AccountType.REVENUE]: "--activity-revenue",
  [AccountType.ASSETS]: "--account-assets",
};

/**
 * A shade of the account type's color for stacked distribution bars: the
 * lightness ramps down (70 to 40) as the index advances, so sibling accounts
 * of one type stay distinguishable without leaving the type's hue.
 */
export function getAccountTypeShadeColor(
  accountType: AccountType,
  index: number,
  count: number,
): Color {
  const color = tokenColor(BASE_COLOR_TOKENS[accountType]);
  color.lch.l = 70 + (index / count) * -30;
  return color;
}
