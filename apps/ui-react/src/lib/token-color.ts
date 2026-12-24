import Color from "colorjs.io";

/**
 * Reads a canonical design token (packages/theme/src/tokens.css) as a
 * colorjs Color, so computed shades derive from the token and follow the
 * active theme (.dark is carried by document.documentElement).
 */
export function tokenColor(token: string): Color {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
  return new Color(value);
}
