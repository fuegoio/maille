export function escapeAccents(string: string): string {
  return string.normalize("NFD").replace(/[\u0300-\u036F]/g, "");
}

export function searchCompare(search: string, value: string): boolean {
  const valueUniform = escapeAccents(value).toLowerCase();
  const searchUniform = escapeAccents(search).toLowerCase();
  return valueUniform.includes(searchUniform.toLowerCase());
}

/** Count noun phrases stay grammatical: "1 transaction", "2 transactions". */
export function pluralize(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
