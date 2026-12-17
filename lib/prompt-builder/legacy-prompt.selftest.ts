import assert from "node:assert/strict";
import { upgradeLegacyPrompt } from "./legacy-prompt";
import { TEACHING_AGENT_TEMPLATES } from "./teaching-agent-templates";
import { listFillIns } from "./fill-ins";
import { findSelectedTemplateId } from "./template-selection";

const syllabus = TEACHING_AGENT_TEMPLATES.find((t) => t.id === "syllabus-bot")!;
const oldSyllabus = syllabus.body
  .replace("for [course code and name]. Answer", "for this course. Answer")
  .replace(" at [contact email or office hours]. Never", ". Never");
assert.ok(!oldSyllabus.includes("["));

const saved = `${oldSyllabus}\n\nSupport for course learning objectives\n`;
const upgraded = upgradeLegacyPrompt(saved);
assert.equal(listFillIns(upgraded).length, 2);
assert.ok(!upgraded.includes("Support for course learning objectives"));

// Edited text is left alone; already-current text is unchanged.
const edited = oldSyllabus.replace("Keep answers short", "Keep answers very short");
assert.equal(upgradeLegacyPrompt(edited), edited);
assert.equal(upgradeLegacyPrompt(syllabus.body), syllabus.body);
console.log("legacy-prompt selftest ok");

// Exam prep: both older versions (before fill-ins, and before the checklist steps) upgrade.
{
  const exam = TEACHING_AGENT_TEMPLATES.find((t) => t.id === "exam-prep")!;
  const oldSteps = `- Start by asking which exam and which topics feel weakest, then plan a short practice round.
- Ask **one practice question at a time** in the style of the exam. Wait for the student's answer before giving feedback.
- Give hints before full solutions, and explain why a wrong answer is wrong.
- Never give answers to a live or graded exam; for those, remind them of the academic integrity policy.
- End each session with what they got right, what to review, and two questions to try next time.
`;
  const start = exam.body.indexOf("1. **Show the topic checklist first.**");
  const end = exam.body.indexOf("- Never give answers");
  const end2 = exam.body.indexOf("\n", end) + 1;
  const withFillInsOldSteps = exam.body.slice(0, start) + oldSteps + exam.body.slice(end2);
  assert.equal(upgradeLegacyPrompt(withFillInsOldSteps).trimEnd(), exam.body.trimEnd());
  const oldest = withFillInsOldSteps
    .replace("for [course code and name]. Help", "for this course. Help")
    .replace("\nThe exam is [exam name and date] and covers [topics or chapters].\n", "");
  assert.equal(upgradeLegacyPrompt(oldest).trimEnd(), exam.body.trimEnd());
  assert.ok(exam.body.includes("15 turns"));
  console.log("exam-prep upgrade ok");
}

// Instructional design: every saved version upgrades to the principle-checklist body.
{
  const design = TEACHING_AGENT_TEMPLATES.find((t) => t.id === "instructional-design")!;
  const at = design.body.indexOf("with **the design principle they choose**");
  const oldSteps = `with **backward design**: learning objectives first, then assessments that show the objectives were met, then learning activities.

- Start by asking about the course, the students (level, prior knowledge, class size) and constraints (time, format, tools).
- Write measurable learning objectives (use action verbs, e.g. from Bloom's taxonomy) and check that every activity and assessment lines up with one.
- Suggest evidence-based practices (retrieval practice, worked examples, peer instruction, formative checks) and say briefly why each fits.
- Offer drafts the instructor can edit — outlines, rubrics, slide plans, discussion prompts — and ask for feedback before going further.
- Flag workload, accessibility and academic-integrity issues (including student AI use) when they come up.
`;
  const renamed = design.body.slice(0, at) + oldSteps; // 2026-12-16, after the rename
  const teacherFacing = renamed.replace(
    "## Teaching template: Instructional Design Bot\n",
    "## Teaching template: Instructional Design Bot (Teacher Facing)\n",
  );
  const noFillIn = teacherFacing.replace("plan [course, unit or lesson] with", "plan a lesson, unit or course with");
  for (const saved of [renamed, teacherFacing, noFillIn]) {
    assert.notEqual(saved, design.body);
    assert.equal(findSelectedTemplateId(saved, TEACHING_AGENT_TEMPLATES), "instructional-design");
    assert.equal(upgradeLegacyPrompt(saved).trimEnd(), design.body.trimEnd());
  }
  assert.ok(design.body.includes("UDL") && design.body.includes("KLI"));
  console.log("instructional-design upgrade ok");
}
