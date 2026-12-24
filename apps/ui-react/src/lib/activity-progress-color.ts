import { ActivityType } from "@maille/core/activities";
import Color from "colorjs.io";

import { tokenColor } from "./token-color";

// Canonical tokens, mirroring ACTIVITY_TYPES_COLOR in stores/activities.ts.
const BASE_COLOR_TOKENS = {
  [ActivityType.REVENUE]: "--activity-revenue",
  [ActivityType.EXPENSE]: "--activity-expense",
  [ActivityType.INVESTMENT]: "--activity-investment",
  [ActivityType.ASSET]: "--activity-asset",
  [ActivityType.NEUTRAL]: "--activity-neutral",
};

/**
 * A shade of the activity type's color for stacked distribution bars: the
 * lightness ramps down (80 to 30) as the index advances, so sibling
 * categories of one type stay distinguishable without leaving the type's hue.
 */
export function getActivityTypeShadeColor(
  activityType: ActivityType,
  index: number,
  count: number,
): Color {
  const color = tokenColor(BASE_COLOR_TOKENS[activityType]);
  color.lch.l = 80 + (index / count) * -50;
  return color;
}
