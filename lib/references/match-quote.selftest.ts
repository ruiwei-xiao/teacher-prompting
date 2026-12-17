import { matchQuote } from "./match-quote";

function assert(c: boolean, m: string) {
  if (!c) throw new Error(m);
}
const pieces = [
  { str: "Assessment" },
  { str: "Midterm test:  Week 7 " },
  { str: "(Oct 14) – worth 25%" },
  { str: "Late work loses 10% per day." },
];
const exact = matchQuote(pieces, "Midterm test: Week 7 (Oct 14) - worth 25%");
assert(exact.length === 2 && exact[0].piece === 1 && exact[1].piece === 2, `spans pieces: ${JSON.stringify(exact)}`);
assert(exact[0].start === 0 && exact[1].end === pieces[2].str.length, "covers the whole passage");

const curly = matchQuote(pieces, "late work loses 10% per day");
assert(curly.length === 1 && curly[0].piece === 3, "case-insensitive");

const punct = matchQuote(pieces, "Midterm test Week 7 Oct 14");
assert(punct.length >= 1 && punct[0].piece === 1, "ignores punctuation");

const para = matchQuote(pieces, "The midterm test: Week 7 (Oct 14) is worth about 25%");
assert(para.length >= 1, "falls back to the longest word run");

assert(matchQuote(pieces, "nothing like this anywhere here").length === 0, "no false match");
console.log("match-quote selftest passed");
