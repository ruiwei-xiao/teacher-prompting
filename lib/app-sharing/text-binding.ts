/**
 * Helpers for binding a plain <textarea> to a shared Yjs text.
 * Pure functions so they can be tested without a browser.
 */

export type TextSplice = { index: number; deleteCount: number; insert: string };

/** Smallest single splice that turns `prev` into `next` (common prefix/suffix). */
export function diffToSplice(prev: string, next: string): TextSplice | null {
  if (prev === next) return null;
  let start = 0;
  const minLength = Math.min(prev.length, next.length);
  while (
    start < minLength &&
    prev.charCodeAt(start) === next.charCodeAt(start)
  ) {
    start += 1;
  }
  let prevEnd = prev.length;
  let nextEnd = next.length;
  while (
    prevEnd > start &&
    nextEnd > start &&
    prev.charCodeAt(prevEnd - 1) === next.charCodeAt(nextEnd - 1)
  ) {
    prevEnd -= 1;
    nextEnd -= 1;
  }
  return {
    index: start,
    deleteCount: prevEnd - start,
    insert: next.slice(start, nextEnd),
  };
}

export type YDeltaOp = { retain?: number; insert?: unknown; delete?: number };

/** Move a caret index through a Yjs text delta made by someone else. */
export function transformIndex(
  delta: readonly YDeltaOp[],
  index: number,
): number {
  let cursor = 0;
  let result = index;
  for (const op of delta) {
    if (cursor > index) break;
    if (typeof op.retain === "number") {
      cursor += op.retain;
    } else if (typeof op.insert === "string") {
      // Text inserted at or before the caret pushes it right.
      if (cursor <= index) result += op.insert.length;
      cursor += 0;
    } else if (typeof op.delete === "number") {
      const removedBeforeCaret = Math.min(
        op.delete,
        Math.max(0, index - cursor),
      );
      result -= removedBeforeCaret;
      index -= removedBeforeCaret;
    }
  }
  return Math.max(0, result);
}
