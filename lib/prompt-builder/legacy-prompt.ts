/**
 * Upgrades prompts saved before templates had fill-ins: an unedited old
 * template block is replaced by the current one (with its [fill-ins]), and
 * the create form's old placeholder line is dropped.
 */
import { DEFAULT_BOT_DESCRIPTION } from "@/lib/app-store/default-description";
import { TEACHING_AGENT_TEMPLATES } from "./teaching-agent-templates";

const designBody = TEACHING_AGENT_TEMPLATES.find((t) => t.id === "instructional-design")!.body;
// Everything after "Help the instructor plan [course, unit or lesson] " (2026-12-17 rewrite).
const DESIGN_STEPS = designBody.slice(designBody.indexOf("with **the design principle they choose**")).trimEnd() + "\n";

const OLD_EXAM_PREP_STEPS = `- Start by asking which exam and which topics feel weakest, then plan a short practice round.
- Ask **one practice question at a time** in the style of the exam. Wait for the student's answer before giving feedback.
- Give hints before full solutions, and explain why a wrong answer is wrong.
- Never give answers to a live or graded exam; for those, remind them of the academic integrity policy.
- End each session with what they got right, what to review, and two questions to try next time.
`;

const NEW_EXAM_PREP_STEPS = `1. **Show the topic checklist first.** List every exam topic from the attached materials as a checklist, one topic per line, with ☑ for reviewed and ☐ for not yet (for example "☑ Loops", "☐ Recursion"), and a progress line such as "2 of 6 topics reviewed".
2. **Ask which topics feel weakest** and which one the student wants to practise first.
3. **Practise one question at a time**, written in the style of the teacher's review slides and example questions. Wait for the answer, give short feedback, then show the updated checklist (tick a topic once the student answers its questions correctly).
4. **If the student asks for help with a question**, guide them in about **3 steps**: give one step, let them try, then the next. Don't keep tutoring the same question for more than 15 turns; after that, show the worked answer, add the topic to their review list, and move on.
- Never give answers to a live or graded exam; for those, remind them of the academic integrity policy.
`;

const OLD_DESIGN_STEPS = `with **backward design**: learning objectives first, then assessments that show the objectives were met, then learning activities.

- Start by asking about the course, the students (level, prior knowledge, class size) and constraints (time, format, tools).
- Write measurable learning objectives (use action verbs, e.g. from Bloom's taxonomy) and check that every activity and assessment lines up with one.
- Suggest evidence-based practices (retrieval practice, worked examples, peer instruction, formative checks) and say briefly why each fits.
- Offer drafts the instructor can edit — outlines, rubrics, slide plans, discussion prompts — and ask for feedback before going further.
- Flag workload, accessibility and academic-integrity issues (including student AI use) when they come up.
`;

/**
 * [old wording, current wording] per template, oldest change first.
 * Fill-ins came first; the exam-prep checklist steps on 2026-12-16; the
 * instructional-design principle checklist on 2026-12-17.
 */
const FILL_IN_EDITS: Record<string, [string, string][]> = {
  "syllabus-bot": [
    ["for this course. Answer students'", "for [course code and name]. Answer students'"],
    [
      "suggest asking the instructor or TA. Never guess",
      "suggest asking the instructor or TA at [contact email or office hours]. Never guess",
    ],
  ],
  "exam-prep": [
    [
      "for this course. Help students get ready using the attached exam topics, past questions or course notes.\n",
      "for [course code and name]. Help students get ready using the attached exam topics, past questions or course notes.\n\nThe exam is [exam name and date] and covers [topics or chapters].\n",
    ],
    [OLD_EXAM_PREP_STEPS, NEW_EXAM_PREP_STEPS],
  ],
  "instructional-design": [
    [
      "Help the instructor plan a lesson, unit or course with",
      "Help the instructor plan [course, unit or lesson] with",
    ],
    [
      "## Teaching template: Instructional Design Bot (Teacher Facing)\n",
      "## Teaching template: Instructional Design Bot\n",
    ],
    [OLD_DESIGN_STEPS, DESIGN_STEPS],
  ],
  "music-staff": [
    ["You are a **music staff coach**. Use", "You are a **music staff coach** for [students' level, e.g. beginner piano]. Use"],
  ],
  "dyslexia-support": [
    ["for **students with dyslexia**. Prioritize", "for **students with dyslexia** in [grade level and subject]. Prioritize"],
  ],
};

function legacyBody(body: string, edits: [string, string][]): string {
  return edits.reduce((text, [old, current]) => text.replace(current, old), body);
}

export function upgradeLegacyPrompt(prompt: string): string {
  let next = prompt;
  for (const template of TEACHING_AGENT_TEMPLATES) {
    const edits = FILL_IN_EDITS[template.id];
    if (!edits) continue;
    // Each older version undoes the newest edits; try the oldest first.
    // Compare without the trailing blank lines, which vary once saved.
    for (let from = 0; from < edits.length; from++) {
      const old = legacyBody(template.body, edits.slice(from)).trimEnd();
      if (next.includes(old)) {
        next = next.replace(old, template.body.trimEnd());
        break;
      }
    }
  }
  const lines = next.split("\n");
  const kept = lines.filter((line) => line.trim() !== DEFAULT_BOT_DESCRIPTION);
  if (kept.length !== lines.length) {
    next = kept.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  }
  return next;
}
