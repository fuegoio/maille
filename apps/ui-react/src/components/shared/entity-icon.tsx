import { resolveEntityIcon } from "@/lib/entity-icons";
import { cn } from "@/lib/utils";

/**
 * Monochrome identity mark for categories, subcategories and projects.
 * Renders the curated icon set in muted foreground so entity marks stay
 * quiet next to amounts and names; legacy emoji values resolve through
 * the same map. Size via className (default 14px, matching group markers).
 * A category's chosen color tints the mark when passed.
 */
export function EntityIcon({
  value,
  className,
  color,
}: {
  value: string | null | undefined;
  className?: string;
  color?: string | null;
}) {
  if (!value) return null;
  const Icon = resolveEntityIcon(value);
  return (
    <Icon
      aria-hidden="true"
      className={cn("size-3.5 shrink-0 text-muted-foreground", className)}
      strokeWidth={1.75}
      style={color ? { color } : undefined}
    />
  );
}
