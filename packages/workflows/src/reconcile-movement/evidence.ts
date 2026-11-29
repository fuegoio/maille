/**
 * The evidence pack types: the deterministic query results assembled before
 * the first LLM call, so the model starts from grounded history instead of
 * guessing. Pure data shapes — the queries live in the API app.
 */

export type EvidenceActivity = {
  id: string;
  name: string;
  date: string;
  category: string | null;
  subcategory: string | null;
  reconciled: boolean;
  transactions: { id: string; amount: number; fromAccount: string; toAccount: string }[];
  linkedMovements: { id: string; name: string; amount: number }[];
};

export type EvidenceSimilarMovement = {
  id: string;
  name: string;
  amount: number;
  date: string;
  links: { activityId: string; activityName: string; amount: number }[];
};

export type Evidence = {
  movement: {
    id: string;
    name: string;
    amount: number;
    date: string;
    account: { id: string; name: string; type: string };
  };
  similarMovements: EvidenceSimilarMovement[];
  activitiesByDateWindow: EvidenceActivity[];
  activitiesByName: EvidenceActivity[];
  vocabulary: {
    accounts: { id: string; name: string; type: string; defaultFund: string | null }[];
    categories: { id: string; name: string }[];
    subcategories: { id: string; name: string; category: string | null }[];
    projects: { id: string; name: string }[];
    funds: { id: string; name: string; parentFund: string | null }[];
    counterparties: { id: string; name: string }[];
  };
  /**
   * Each account's default fund (the same value the vocabulary carries per
   * account), keyed by account id. Not serialized into the task message;
   * the tool executor uses it to auto-attribute a fund when the model does
   * not set one.
   */
  defaultFundByAccount: Map<string, string | null>;
};
