/** Hex colors a category icon can take, shared by the API and the UI picker.
 *  Anchors come from the same three-quarter-chroma family as the fund
 *  colors, so category marks harmonize with the rest of the palette while
 *  staying secondary to the activity type colors. A category without a
 *  chosen color keeps its monochrome icon. */
export const CATEGORY_COLORS = [
  "#8691e1", // indigo
  "#73a6e5", // blue
  "#67cebd", // teal
  "#74d791", // green
  "#efc365", // amber
  "#ea9c62", // orange
  "#e5807e", // red
  "#e382b2", // pink
] as const;

/** Hue names for the picker, keyed by the anchor hex. */
export const CATEGORY_COLOR_NAMES: Record<(typeof CATEGORY_COLORS)[number], string> = {
  "#8691e1": "Indigo",
  "#73a6e5": "Blue",
  "#67cebd": "Teal",
  "#74d791": "Green",
  "#efc365": "Amber",
  "#ea9c62": "Orange",
  "#e5807e": "Red",
  "#e382b2": "Pink",
};
