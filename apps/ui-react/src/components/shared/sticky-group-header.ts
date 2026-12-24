import type { GroupedRow } from "@/lib/view-grouping";

export interface StickyGroup {
  /** Index of the group header to pin. */
  index: number;
  /** Content offset where the pinning wrapper starts: the header's natural position. */
  start: number;
  /** Content offset where the pinning wrapper ends: the next header's position. */
  end: number;
}

/**
 * The group header to pin at the viewport top: the group owning the first
 * visible item. The header sticks with CSS `position: sticky` inside a
 * wrapper spanning its whole group, so it stays pinned while its rows
 * scroll underneath and is pushed out by the next group's header.
 *
 * Only the measured offsets of the group boundaries are read. Returns
 * null when the list is not grouped.
 */
export function stickyGroup<T>(
  items: readonly GroupedRow<T>[],
  firstVisibleIndex: number,
  measurements: readonly { start: number }[],
  totalSize: number,
): StickyGroup | null {
  if (firstVisibleIndex < 0 || firstVisibleIndex >= items.length) return null;

  let index = -1;
  for (let i = firstVisibleIndex; i >= 0; i--) {
    if (items[i].itemType === "group") {
      index = i;
      break;
    }
  }
  if (index === -1) return null;

  let end = totalSize;
  for (let i = index + 1; i < items.length; i++) {
    if (items[i].itemType === "group") {
      end = measurements[i].start;
      break;
    }
  }

  return { index, start: measurements[index].start, end };
}
