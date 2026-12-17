import { citationInstruction, listSourceFiles, parseCitations } from "./citations";
import { wrapReference } from "@/lib/prompt-builder/reference-blocks";

function assert(c: boolean, m: string) {
  if (!c) throw new Error(m);
}
const id = "ref_" + "a".repeat(32);
const prompt = "Be helpful." + wrapReference("Syllabus.pdf", `[Uploaded PDF: Syllabus.pdf]\nSource id: ${id}\nMidterm: Week 7`) + wrapReference("Notes.txt", "plain notes");

const files = listSourceFiles(prompt);
assert(files.length === 1 && files[0].id === id && files[0].name === "Syllabus.pdf", "lists only files with ids");
assert(citationInstruction(prompt).includes(id), "instruction names the id");
assert(citationInstruction("no refs") === "", "no instruction without files");

const r = parseCitations(`The midterm is in Week 7.\n\n[[source:${id}|"Midterm: Week 7, Oct 14, 25%"]]`);
assert(r.text === "The midterm is in Week 7.", `text stripped: ${JSON.stringify(r.text)}`);
assert(r.citations.length === 1 && r.citations[0].quote === "Midterm: Week 7, Oct 14, 25%", "quote parsed");

const curly = parseCitations(`Yes.\n[[source:${id}|“Late work loses 10% per day”]]`);
assert(curly.citations[0]?.quote === "Late work loses 10% per day", "curly quotes stripped");

const partial = parseCitations(`Answer here.\n[[source:${id}|"half a quo`);
assert(partial.text === "Answer here." && partial.citations.length === 0, "partial marker hidden");

assert(parseCitations("No markers.").text === "No markers.", "plain text untouched");
console.log("citations selftest passed");
