export type InsertTextResult = {
  value: string;
  caret: number;
};

/**
 * Inserts `text` at [start, end) in `prev`, adding a single separating space
 * when the neighbouring text is not already whitespace. Returns the new value
 * and caret position right after the inserted text.
 */
export function insertAtSelection(
  prev: string,
  start: number,
  end: number,
  text: string,
): InsertTextResult {
  const safeStart = Math.min(Math.max(0, start), prev.length);
  const safeEnd = Math.min(Math.max(safeStart, end), prev.length);
  const before = prev.slice(0, safeStart);
  const after = prev.slice(safeEnd);
  const prefix = before && !/\s$/.test(before) ? " " : "";
  const suffix = after && !/^\s/.test(after) ? " " : "";
  const value = before + prefix + text + suffix + after;
  const caret = (before + prefix + text).length;
  return { value, caret };
}
