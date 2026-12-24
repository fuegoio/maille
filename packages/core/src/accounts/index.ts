export * from "./assets";
export * from "./counterparties";
export * from "./investments";

export enum AccountType {
  BANK_ACCOUNT = "bank_account",
  INVESTMENT_ACCOUNT = "investment_account",
  CASH = "cash",

  LIABILITIES = "liabilities",
  ASSETS = "assets",

  EXPENSE = "expense",
  REVENUE = "revenue",
}

export const ACCOUNT_TYPES = [
  AccountType.BANK_ACCOUNT,
  AccountType.INVESTMENT_ACCOUNT,
  AccountType.ASSETS,
  AccountType.CASH,
  AccountType.LIABILITIES,
  AccountType.EXPENSE,
  AccountType.REVENUE,
];

export const isAccountType = (value: string): value is AccountType => {
  return Object.values(AccountType).includes(value as AccountType);
};

export type AccountSharing = {
  role: "primary" | "secondary";
  sharedWith: string;
  proportion: number;
};

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  default: boolean;
  startingBalance: number | null;
  startingCashBalance: number | null;
  movements: boolean;
  /**
   * The fund new transactions on this account classify into. Null means
   * automatic: the fund holding the largest share of the account's balance.
   */
  defaultFund: string | null;
  sharing: AccountSharing[];
};

export * from "./depreciation";
