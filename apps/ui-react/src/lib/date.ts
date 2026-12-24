import { format } from "date-fns";

export function getGraphQLDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/**
 * Parses a date coming from the API (a YYYY-MM-DD day, possibly with a
 * time part) into a local-midnight Date anchored on that calendar day.
 * Budget period math is local, so anchor every date the same way:
 * round-tripping through getGraphQLDate then returns the same day in any
 * timezone.
 */
export function parseGraphQLDate(value: string): Date {
  const day = value.split("T")[0];
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, dayOfMonth ?? 1);
}
