import { describe, expect, it } from "vitest";

import { groupViewRows, namedGroup } from "@/lib/view-grouping";

import { stickyGroup } from "./sticky-group-header";

const rows = [
  { id: "a", date: new Date(2026, 8, 18), category: "one" },
  { id: "b", date: new Date(2026, 8, 19), category: "one" },
  { id: "c", date: new Date(2026, 7, 18), category: "two" },
];
const category = {
  category: (row: (typeof rows)[number]) =>
    namedGroup(row.category, row.category, "No category"),
};

// Group header 36px, rows 40px, like the ledger tables.
function measurementsFor(items: readonly { itemType: string }[]) {
  let start = 0;
  return items.map((item) => {
    const measurement = { start };
    start += item.itemType === "group" ? 36 : 40;
    return measurement;
  });
}

describe("sticky group header", () => {
  const items = groupViewRows(rows, "category", category, "asc");
  // [group one, a, b, group two, c]
  const measurements = measurementsFor(items);
  const totalSize = 36 + 40 + 40 + 36 + 40;

  it("pins nothing when the list is not grouped", () => {
    const ungrouped = groupViewRows(rows, "none");
    expect(
      stickyGroup(ungrouped, 1, measurementsFor(ungrouped), 120),
    ).toBeNull();
  });

  it("pins nothing without a visible item", () => {
    expect(stickyGroup(items, -1, measurements, totalSize)).toBeNull();
    expect(
      stickyGroup(items, items.length, measurements, totalSize),
    ).toBeNull();
  });

  it("pins the group of the first visible row, not the rows above it", () => {
    // First visible item is row b (index 2), deep inside group one.
    expect(stickyGroup(items, 2, measurements, totalSize)).toEqual({
      index: 0,
      start: 0,
      end: 116,
    });
  });

  it("pins the header itself when it is the first visible item", () => {
    expect(stickyGroup(items, 3, measurements, totalSize)).toEqual({
      index: 3,
      start: 116,
      end: totalSize,
    });
  });

  it("ends the pinning wrapper at the last group's end", () => {
    const sticky = stickyGroup(items, 4, measurements, totalSize);
    expect(sticky).toEqual({ index: 3, start: 116, end: totalSize });
  });

  it("spans only the header for a folded group, so it cannot pin", () => {
    const folded = groupViewRows(rows, "category", category, "asc", [
      "group:category:one",
    ]);
    // [group one, group two, c]
    const foldedMeasurements = measurementsFor(folded);
    expect(stickyGroup(folded, 0, foldedMeasurements, 112)).toEqual({
      index: 0,
      start: 0,
      end: 36,
    });
  });
});
