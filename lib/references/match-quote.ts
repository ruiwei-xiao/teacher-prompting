/**
 * Find a quoted passage in a document's text pieces (pdf.js text items or
 * one plain-text string), tolerant of spacing, case, curly quotes and
 * dashes. Falls back to the longest matching run of the quote's words when
 * the model paraphrased slightly. Returns per-piece character ranges.
 */

export type TextPiece = { str: string };
export type PieceRange = { piece: number; start: number; end: number };

function normChar(ch: string): string {
  if (/[‘’‚′`]/.test(ch)) return "'";
  if (/[“”„″]/.test(ch)) return '"';
  if (/[‐‑‒–—―−]/.test(ch)) return "-";
  if (/\s/.test(ch)) return " ";
  return ch.toLowerCase();
}

type Index = { text: string; map: { piece: number; char: number }[] };

/** Normalized text of all pieces (joined by spaces) and a map back to pieces. */
function buildIndex(pieces: TextPiece[], keep: (ch: string) => boolean): Index {
  let text = "";
  const map: Index["map"] = [];
  const push = (ch: string, piece: number, char: number) => {
    if (ch === " " && (text === "" || text.endsWith(" "))) return;
    text += ch;
    map.push({ piece, char });
  };
  pieces.forEach((p, pi) => {
    for (let ci = 0; ci < p.str.length; ci++) {
      const ch = normChar(p.str[ci]);
      if (ch === " " || keep(ch)) push(ch, pi, ci);
    }
    push(" ", pi, p.str.length);
  });
  return { text, map };
}

function normQuote(quote: string, keep: (ch: string) => boolean): string {
  let out = "";
  for (const raw of quote) {
    const ch = normChar(raw);
    if (ch === " " || keep(ch)) {
      if (ch === " " && (out === "" || out.endsWith(" "))) continue;
      out += ch;
    }
  }
  return out.trim();
}

function toRanges(index: Index, from: number, to: number): PieceRange[] {
  const ranges: PieceRange[] = [];
  for (let i = from; i < to; i++) {
    const { piece, char } = index.map[i];
    const last = ranges[ranges.length - 1];
    if (last && last.piece === piece) last.end = Math.max(last.end, char + 1);
    else ranges.push({ piece, start: char, end: char + 1 });
  }
  return ranges;
}

const any = () => true;
const alnum = (ch: string) => /[\p{L}\p{N}%$]/u.test(ch);

export function matchQuote(pieces: TextPiece[], quote: string): PieceRange[] {
  for (const keep of [any, alnum]) {
    const index = buildIndex(pieces, keep);
    const q = normQuote(quote, keep);
    if (q.length < 3) continue;
    const at = index.text.indexOf(q);
    if (at !== -1) return toRanges(index, at, at + q.length);
  }
  // Longest run of consecutive quote words that appears in the document.
  const index = buildIndex(pieces, alnum);
  const words = normQuote(quote, alnum).split(" ").filter(Boolean);
  for (let len = words.length - 1; len >= Math.min(4, words.length); len--) {
    for (let start = 0; start + len <= words.length; start++) {
      const q = words.slice(start, start + len).join(" ");
      const at = index.text.indexOf(q);
      if (at !== -1) return toRanges(index, at, at + q.length);
    }
  }
  return [];
}
