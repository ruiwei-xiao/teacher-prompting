/**
 * Fill-ins are the parts of a template the teacher must replace, written in
 * square brackets: "[course code and name]". LaTeX "\[ … \]" and Markdown
 * links "[text](url)" are not fill-ins.
 */
const FILL_IN = /\[([^\[\]\n]{2,80})\]/g;

export function findFillIn(text: string): { start: number; end: number } | null {
  FILL_IN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FILL_IN.exec(text))) {
    const start = match.index;
    const end = start + match[0].length;
    const escaped = start > 0 && text[start - 1] === "\\";
    const link = text[end] === "(";
    if (!escaped && !link && match[1].trim()) return { start, end };
  }
  return null;
}

/** Every fill-in left in a prompt, in order. */
export function listFillIns(text: string): string[] {
  const found: string[] = [];
  let rest = text;
  for (;;) {
    const hit = findFillIn(rest);
    if (!hit) return found;
    found.push(rest.slice(hit.start, hit.end));
    rest = rest.slice(hit.end);
  }
}
