import type { Fund, FundAllocation, FundMove } from "./types";

/** Hex colors a fund icon can take, shared by the API default and the UI picker.
 *  Anchors sit at roughly three-quarter chroma of the raw Tailwind 400 hues:
 *  present enough to tell funds apart, quiet enough to stay secondary to the
 *  activity type colors. */
export const FUND_COLORS = [
  "#8691e1", // indigo
  "#73a6e5", // blue
  "#65bae6", // sky
  "#67cebd", // teal
  "#74d791", // green
  "#aee16d", // lime
  "#efc365", // amber
  "#ea9c62", // orange
  "#e5807e", // red
  "#e382b2", // pink
  "#a592e5", // violet
  "#d9abde" /* plum */,
] as const;

/** Color assigned to funds created without an explicit choice. */
export const DEFAULT_FUND_COLOR: string = FUND_COLORS[0];

/** Hue names for the picker, keyed by the anchor hex. */
export const FUND_COLOR_NAMES: Record<(typeof FUND_COLORS)[number], string> = {
  "#8691e1": "Indigo",
  "#73a6e5": "Blue",
  "#65bae6": "Sky",
  "#67cebd": "Teal",
  "#74d791": "Green",
  "#aee16d": "Lime",
  "#efc365": "Amber",
  "#ea9c62": "Orange",
  "#e5807e": "Red",
  "#e382b2": "Pink",
  "#a592e5": "Violet",
  "#d9abde": "Plum",
};

/**
 * Sum of moves leaving a fund (excluding internal balance-sheet flows).
 * fromFund = null means money entered from outside the tracked balance sheet.
 */
export const getFundOutflows = (fundId: string, fundMoves: FundMove[]): number =>
  fundMoves.filter((m) => m.fromFund === fundId).reduce((total, m) => total + m.amount, 0);

/**
 * Sum of moves entering a fund.
 * toFund = null means money left the tracked balance sheet entirely
 * (e.g. an expense consuming the fund) — still counts as an inflow of the
 * receiving side being null, i.e. the move is a draw-down of fromFund.
 */
export const getFundInflows = (fundId: string, fundMoves: FundMove[]): number =>
  fundMoves.filter((m) => m.toFund === fundId).reduce((total, m) => total + m.amount, 0);

/** Sum of a fund's opening allocations: the money earmarked at its start. */
const getFundAllocated = (fundId: string, fundAllocations: FundAllocation[]): number =>
  fundAllocations
    .filter((allocation) => allocation.fund === fundId)
    .reduce((total, allocation) => total + allocation.amount, 0);

export const getFundBalance = (
  fundId: string,
  fundMoves: FundMove[],
  fundAllocations: FundAllocation[] = [],
): number =>
  getFundInflows(fundId, fundMoves) -
  getFundOutflows(fundId, fundMoves) +
  getFundAllocated(fundId, fundAllocations);

export const getFundsBalances = (
  funds: Fund[],
  fundMoves: FundMove[],
  fundAllocations: FundAllocation[] = [],
) =>
  funds.map((fund) => ({
    fund,
    balance: getFundBalance(fund.id, fundMoves, fundAllocations),
  }));

/**
 * The total held by funds. Allocations cross the boundary from Untracked
 * into a fund, so they count like an inflow from a null side.
 */
export const getTotalFundsBalance = (
  fundMoves: FundMove[],
  fundAllocations: FundAllocation[] = [],
): number =>
  fundMoves.reduce(
    (total, m) => total + (m.toFund ? m.amount : 0) - (m.fromFund ? m.amount : 0),
    0,
  ) + fundAllocations.reduce((total, allocation) => total + allocation.amount, 0);

/** Every fund sitting strictly below the given fund in the tree. */
export const getFundDescendants = (fundId: string, funds: Fund[]): Set<string> => {
  const descendants = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const fund of funds) {
      if (fund.parentFund === fundId || (fund.parentFund && descendants.has(fund.parentFund))) {
        if (fund.id !== fundId && !descendants.has(fund.id)) {
          descendants.add(fund.id);
          grew = true;
        }
      }
    }
  }
  return descendants;
};

/**
 * Reparenting a fund under itself or one of its descendants would create a
 * cycle; both are invalid.
 */
export const wouldCreateCycle = (
  fundId: string,
  newParentFund: string | null,
  funds: Fund[],
): boolean => {
  if (!newParentFund) return false;
  return newParentFund === fundId || getFundDescendants(fundId, funds).has(newParentFund);
};

/**
 * A subtree's balance is the money that entered it minus the money that left
 * it. Summing the members' own balances yields exactly that: a move between
 * two funds inside the subtree cancels out, while a move crossing the subtree
 * boundary counts once on the inside side. Opening allocations of the
 * subtree's funds count as money entering it.
 */
export const getFundTreeBalance = (
  fundId: string,
  funds: Fund[],
  fundMoves: FundMove[],
  fundAllocations: FundAllocation[] = [],
): number => {
  const ids = new Set([fundId, ...getFundDescendants(fundId, funds)]);
  return (
    fundMoves.reduce(
      (total, m) =>
        total +
        (m.toFund && ids.has(m.toFund) ? m.amount : 0) -
        (m.fromFund && ids.has(m.fromFund) ? m.amount : 0),
      0,
    ) +
    fundAllocations
      .filter((allocation) => ids.has(allocation.fund))
      .reduce((total, allocation) => total + allocation.amount, 0)
  );
};

/** A fund flattened for a tree view: the fund, its depth, and whether it opens. */
export type FundTreeNode = {
  fund: Fund;
  depth: number;
  hasChildren: boolean;
};

/**
 * Depth-first, name-sorted flattening of the fund forest. Cycles are guarded
 * against defensively: a fund reached through a cycle appears at most once.
 */
export const flattenFundTree = (funds: Fund[]): FundTreeNode[] => {
  const byName = (a: Fund, b: Fund) => a.name.localeCompare(b.name);
  const childrenOf = new Map<string, Fund[]>();
  const roots: Fund[] = [];
  for (const fund of funds) {
    if (fund.parentFund && fund.parentFund !== fund.id) {
      const siblings = childrenOf.get(fund.parentFund) ?? [];
      siblings.push(fund);
      childrenOf.set(fund.parentFund, siblings);
    } else {
      roots.push(fund);
    }
  }
  for (const siblings of childrenOf.values()) siblings.sort(byName);
  roots.sort(byName);

  const nodes: FundTreeNode[] = [];
  const seen = new Set<string>();
  const walk = (fund: Fund, depth: number) => {
    if (seen.has(fund.id)) return;
    seen.add(fund.id);
    const children = childrenOf.get(fund.id) ?? [];
    nodes.push({ fund, depth, hasChildren: children.length > 0 });
    for (const child of children) walk(child, depth + 1);
  };
  for (const root of roots) walk(root, 0);

  // A malformed parent pointer (parent id not among the funds) would strand
  // a fund; append anything left so it stays visible.
  for (const fund of funds) if (!seen.has(fund.id)) walk(fund, 0);

  return nodes;
};

/** The chain from a fund's root parent down to (excluding) the fund itself. */
export const getFundAncestors = (fundId: string, funds: Fund[]): Fund[] => {
  const byId = new Map(funds.map((fund) => [fund.id, fund]));
  const ancestors: Fund[] = [];
  const seen = new Set<string>([fundId]);
  let current = byId.get(fundId)?.parentFund ?? null;
  while (current && !seen.has(current)) {
    const fund = byId.get(current);
    if (!fund) break;
    ancestors.unshift(fund);
    seen.add(current);
    current = fund.parentFund;
  }
  return ancestors;
};
