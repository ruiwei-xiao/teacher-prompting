"use client";

import { useEffect, useState } from "react";
import SyllabusCiteMini from "@/components/references/SyllabusCiteMini";
import DyslexiaReadMini from "@/components/references/DyslexiaReadMini";
import DesignChecklistMini from "@/components/references/DesignChecklistMini";

// An illustrative preview of the product shown next to the sign-in panel.
// Top left: an instructor (avatar + a miniature of the real editor, cycling
// through its three steps: Template Library → Prompt → Testing). Bottom
// right: a group of students (avatars + the published chat). Nothing here
// talks to the server: all content is fixed sample data on a timer.

type ChatMessage = { role: "student" | "bot"; text: string };
type StudentChat = {
  name: string;
  initials: string;
  color: string;
  messages: ChatMessage[];
};

const TICK_MS = 50;
const BOT_NAME = "Exam Prep Bot";

// --- Instructor timeline, in ticks ---------------------------------------

const TEMPLATES = [
  {
    id: "syllabus",
    name: "Syllabus Bot",
    audience: "Student-facing",
    tint: "bg-amber-50 dark:bg-amber-950/30",
    lines: ["When is the midterm?", "Week 7, in class."],
  },
  {
    id: "exam",
    name: "Exam Preparation Bot",
    audience: "Student-facing",
    tint: "bg-rose-50 dark:bg-rose-950/30",
    lines: ["Help me review for the midterm", "☑ Loops ☐ Lists ☐ Recursion · Which feels weakest?"],
  },
  {
    id: "design",
    name: "Instructional Design Bot",
    audience: "Teacher-facing",
    tint: "bg-emerald-50 dark:bg-emerald-950/30",
    lines: [],
  },
  {
    id: "dyslexia",
    name: "Dyslexia-friendly literacy support",
    audience: "Student-facing",
    tint: "bg-orange-50 dark:bg-orange-950/30",
    lines: [],
  },
];
const PICKED_TEMPLATE = 1;

const PROMPT_HEAD = "Teaching template: Exam Preparation Bot";
const FILL_IN = "[course code and name]";
const FILLED = "CSC108 Intro to Programming";
const PROMPT_TYPED =
  "Give hints before full solutions, and explain why a wrong answer is wrong.";
const REFERENCE_FILE = "Midterm scope.pdf";

const PICK_AT = 28;
const PROMPT_START = 60;
const FILL_START = PROMPT_START + 22; // teacher clicks the fill-in and types
const FILL_SPEED = 2; // characters per tick
const FILL_END = FILL_START + Math.ceil(FILLED.length / FILL_SPEED);
const TYPE_START = FILL_END + 12;
const TYPE_SPEED = 2;
const TYPE_END = TYPE_START + Math.ceil(PROMPT_TYPED.length / TYPE_SPEED);
const REFERENCE_AT = TYPE_END + 10;
const TESTING_START = REFERENCE_AT + 34;
const RUN_REGULAR_AT = TESTING_START + 14;
const READY_REGULAR_AT = RUN_REGULAR_AT + 30;
const APPROVE_REGULAR_AT = READY_REGULAR_AT + 14;
const RUN_EDGE_AT = APPROVE_REGULAR_AT + 10;
const READY_EDGE_AT = RUN_EDGE_AT + 30;
const APPROVE_EDGE_AT = READY_EDGE_AT + 14;
const INSTRUCTOR_LOOP = APPROVE_EDGE_AT + 60;

const STEPS = ["Template Library", "Prompt", "Testing"];
const STEP_HINTS = [
  "Pick one teaching template as the starting point. You can switch it later.",
  "Write the instructions your bot follows, and upload reference files such as your syllabus or exam scope.",
  "Click Run to let a simulated student chat with your bot. Read the chat, then Approve it.",
];

// --- Students -------------------------------------------------------------

const STUDENTS: StudentChat[] = [
  {
    name: "Maya",
    initials: "MA",
    color: "bg-rose-500",
    messages: [
      { role: "student", text: "Can you just tell me what's on the midterm?" },
      { role: "bot", text: "☑ Lists  ☐ Loops  ☐ Functions · 1 of 3 reviewed. Which feels weakest?" },
      { role: "student", text: "Loops, I guess." },
      { role: "bot", text: "Q1: what does range(3) produce?" },
      { role: "student", text: "0, 1, 2, 3?" },
      {
        role: "bot",
        text: "Close! Does range include its stop value? Try again.",
      },
    ],
  },
  {
    name: "Leo",
    initials: "LE",
    color: "bg-amber-500",
    messages: [
      { role: "student", text: "Quiz me on lists, one question at a time." },
      { role: "bot", text: "What does nums[-1] return for nums = [4, 7, 9]?" },
      { role: "student", text: "9, the last item." },
      { role: "bot", text: "Correct. Next: how would you add 5 to the end?" },
    ],
  },
  {
    name: "Priya",
    initials: "PR",
    color: "bg-emerald-500",
    messages: [
      { role: "student", text: "I keep mixing up print and return." },
      {
        role: "bot",
        text: "Good one to review. If a function only prints, what does the caller get back?",
      },
      { role: "student", text: "Nothing… None?" },
      { role: "bot", text: "Exactly. When would you need return instead?" },
    ],
  },
  {
    name: "Sam",
    initials: "SA",
    color: "bg-violet-500",
    messages: [
      { role: "student", text: "How much time should I spend on each topic?" },
      {
        role: "bot",
        text: "Which topic from the scope feels weakest right now?",
      },
      { role: "student", text: "Probably nested loops." },
      { role: "bot", text: "Let's start there with a short tracing question." },
    ],
  },
];

const FIRST_MSG_AT = 8;
const MSG_GAP = 30;
const TYPING_LEAD = 16;
const CHAT_TICKS = FIRST_MSG_AT + 4 * MSG_GAP + 40;

// Shown in finished state when the user prefers reduced motion.
const DONE = Number.MAX_SAFE_INTEGER;

export default function LandingPreview() {
  const [reduce, setReduce] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    setReduce(prefersReduced);
    if (prefersReduced) return;
    const id = setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const instructorTick = reduce ? DONE : tick % INSTRUCTOR_LOOP;
  const studentIndex = reduce
    ? 0
    : Math.floor(tick / CHAT_TICKS) % STUDENTS.length;
  const studentTick = reduce ? DONE : tick % CHAT_TICKS;

  return (
    <div className="w-full">
      <h2 className="type-display text-3xl text-slate-900 md:text-4xl dark:text-zinc-100">
        Build AI tutors that teach, not just answer.
      </h2>
      <p className="mt-3 max-w-xl text-base text-slate-600 dark:text-zinc-400">
        Instructors design and test course chatbots. Students get a tutor that
        guides them through problems step by step.
      </p>

      <div
        aria-hidden="true"
        className="mt-8 flex flex-col gap-5"
      >
        {/* The instructor stands left of the editor, pointing at it. */}
        <div className="flex items-end gap-2 sm:gap-4">
          <Figure
            src="/landing/teacher.webp"
            width={480}
            height={480}
            className="w-24 sm:w-40"
            title="Instructor"
            subtitle="Designs the bot"
          />
          <div className="min-w-0 flex-1 sm:max-w-[32rem]">
            <InstructorCard tick={instructorTick} />
          </div>
        </div>
        {/* Students gather right of the chat they use. */}
        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end sm:gap-4 sm:pl-[12%]">
          <div className="min-w-0 flex-1">
            <StudentsCard activeIndex={studentIndex} tick={studentTick} />
          </div>
          <Figure
            src="/landing/students.webp"
            width={800}
            height={534}
            className="w-56 self-end sm:w-64"
            title="Students"
            subtitle="Learn with the bot"
          />
        </div>
      </div>
    </div>
  );
}

const CARD_CLASS =
  "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_12px_40px_-20px_rgba(15,23,42,0.35)] dark:border-zinc-700 dark:bg-zinc-900";

// --- Instructor -----------------------------------------------------------

function InstructorCard({ tick }: { tick: number }) {
  const step = tick < PROMPT_START ? 0 : tick < TESTING_START ? 1 : 2;

  return (
    <div>
      <div className={CARD_CLASS}>
        {/* Editor header */}
        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-zinc-700">
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3 shrink-0 text-slate-500"
            fill="currentColor"
          >
            <path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
          </svg>
          <span className="truncate text-xs font-semibold text-slate-900 dark:text-zinc-100">
            {BOT_NAME}
          </span>
          <span className="ml-auto hidden shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700 sm:inline dark:bg-zinc-800 dark:text-zinc-300">
            GPT-5.4 mini
          </span>
          <span className="shrink-0 rounded-md bg-sky-600 px-2 py-0.5 text-[10px] font-medium text-white">
            Publish
          </span>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-1.5 border-b border-slate-100 px-3 py-2 dark:border-zinc-800">
          {STEPS.map((label, i) => (
            <div key={label} className="flex items-center gap-1.5">
              {i > 0 && (
                <span className="relative h-px w-4 overflow-hidden bg-slate-200 dark:bg-zinc-700">
                  <span
                    className="absolute inset-y-0 left-0 bg-sky-500 transition-[width] duration-500"
                    style={{ width: step >= i ? "100%" : "0%" }}
                  />
                </span>
              )}
              <span
                className={[
                  "flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] transition-colors duration-300",
                  i === step
                    ? "border-slate-300 font-medium text-slate-900 dark:border-zinc-600 dark:text-zinc-100"
                    : "border-transparent text-slate-500 dark:text-zinc-400",
                ].join(" ")}
              >
                <span
                  className={[
                    "flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] font-semibold transition-colors duration-300",
                    i < step
                      ? "bg-sky-600 text-white"
                      : i === step
                        ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "bg-slate-200 text-slate-600 dark:bg-zinc-700 dark:text-zinc-300",
                  ].join(" ")}
                >
                  {i < step ? <CheckIcon className="h-2 w-2" /> : i + 1}
                </span>
                <span className="whitespace-nowrap">{label}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="border-b border-slate-100 px-3 py-1.5 text-[9.5px] text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
          {STEP_HINTS[step]}
        </div>

        <div className="h-52 overflow-hidden p-3">
          {step === 0 && <TemplateStep tick={tick} />}
          {step === 1 && <PromptStep tick={tick} />}
          {step === 2 && <TestingStep tick={tick} />}
        </div>

        <div className="grid grid-cols-3 border-t border-slate-100 px-3 py-1.5 text-[10px] text-slate-400 dark:border-zinc-800 dark:text-zinc-500">
          <span>{step > 0 ? "← Back" : ""}</span>
          <span className="text-center">Step {step + 1} of 3</span>
          <span className="text-right text-slate-600 dark:text-zinc-300">
            {step < 2 ? `Next: ${STEPS[step + 1]} →` : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

function TemplateStep({ tick }: { tick: number }) {
  const picked = tick >= PICK_AT;
  return (
    <div className="landing-preview-msg flex h-full flex-col">
      <div className="grid grid-cols-4 gap-2.5 px-1 pt-1.5">
        {TEMPLATES.map((t, i) => {
          const selected = picked && i === PICKED_TEMPLATE;
          return (
            <div key={t.id} className="min-w-0">
              <div
                className={[
                  "relative h-28 overflow-hidden rounded-lg border p-1.5 transition-all duration-300",
                  t.tint,
                  selected
                    ? "border-sky-500 ring-2 ring-sky-200 dark:ring-sky-900"
                    : "border-slate-200 dark:border-zinc-700",
                ].join(" ")}
              >
                {t.id === "syllabus" ? (
                  <SyllabusCiteMini compact />
                ) : t.id === "dyslexia" ? (
                  <DyslexiaReadMini compact />
                ) : t.id === "design" ? (
                  <DesignChecklistMini compact />
                ) : (
                  <>
                    <div className="ml-auto w-fit max-w-[90%] rounded-md border border-sky-200 bg-sky-50 px-1 py-0.5 text-[8px] leading-tight text-slate-700">
                      {t.lines[0]}
                    </div>
                    <div className="mt-1 w-fit max-w-[90%] rounded-md border border-slate-200 bg-white px-1 py-0.5 text-[8px] leading-tight text-slate-700">
                      {t.lines[1]}
                    </div>
                  </>
                )}
                {selected && (
                  <span className="landing-preview-msg absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-sky-600 text-white ring-2 ring-white dark:ring-zinc-900">
                    <CheckIcon className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
              <div className="mt-1 truncate text-[10px] font-medium text-slate-800 dark:text-zinc-200">
                {t.name}
              </div>
              <div className="truncate text-[9px] text-slate-500 dark:text-zinc-400">
                {t.audience}
              </div>
            </div>
          );
        })}
      </div>
      {picked && (
        <div className="landing-preview-msg mt-auto flex items-center gap-2 self-start rounded-md bg-slate-900 px-2 py-1 text-[9.5px] text-white dark:bg-zinc-100 dark:text-zinc-900">
          Added Exam Preparation Bot to your prompt.
          <span className="font-semibold text-sky-300 dark:text-sky-700">Undo</span>
        </div>
      )}
    </div>
  );
}

function PromptStep({ tick }: { tick: number }) {
  const fillChars = Math.max(0, (tick - FILL_START) * FILL_SPEED);
  const filling = tick >= FILL_START;
  const fillDone = fillChars >= FILLED.length;
  const selecting = tick >= FILL_START - 8 && !filling;
  const typedChars = Math.max(0, (tick - TYPE_START) * TYPE_SPEED);
  const typed = PROMPT_TYPED.slice(0, typedChars);
  const typing = tick >= TYPE_START && typedChars < PROMPT_TYPED.length;
  const showReference = tick >= REFERENCE_AT;
  const caret = (
    <span className="landing-preview-caret ml-px inline-block h-3 w-px translate-y-0.5 bg-sky-600" />
  );
  const bold = "font-semibold text-slate-900 dark:text-zinc-50";

  return (
    <div className="landing-preview-msg flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-700">
      {!filling && (
        <div className="flex items-center gap-1.5 border-b border-rose-100 bg-rose-50/60 px-2.5 py-1 text-[9.5px] text-rose-700 dark:border-rose-950 dark:bg-rose-950/30 dark:text-rose-300">
          <span className="h-1 w-1 rounded-full bg-rose-500" />1 spot to fill in for your course.
        </div>
      )}
      <div className="min-h-0 flex-1 px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-700 dark:text-zinc-200">
        <div className={["mb-1", bold].join(" ")}>{PROMPT_HEAD}</div>
        <div>
          You are an <span className={bold}>exam preparation coach</span> for{" "}
          {filling ? (
            <>
              {FILLED.slice(0, fillChars)}
              {!fillDone && caret}
            </>
          ) : (
            <span
              className={[
                "rounded px-0.5 text-rose-700 shadow-[inset_0_0_0_1px_rgb(253_164_175)] transition-colors dark:text-rose-300",
                selecting
                  ? "bg-sky-200/80 dark:bg-sky-800/60"
                  : "bg-rose-100/80 dark:bg-rose-950/40",
              ].join(" ")}
            >
              {FILL_IN}
            </span>
          )}
          .
        </div>
        <ul className="mt-1 list-disc pl-4">
          <li>
            Ask <span className={bold}>one practice question at a time</span>.
          </li>
          {tick >= TYPE_START && (
            <li>
              {typed}
              {typing && caret}
            </li>
          )}
        </ul>
      </div>
      <div className="border-t border-slate-200 bg-slate-50/90 px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-950/60">
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="font-semibold text-slate-800 dark:text-zinc-200">
            Reference materials
          </span>
          <span className="text-slate-400">Optional</span>
        </div>
        {showReference ? (
          <div className="landing-preview-msg mt-1 flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[9.5px] text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
            <svg
              viewBox="0 0 20 20"
              className="h-3 w-3 text-slate-400"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M5 2.5h6l4 4v11H5z" strokeLinejoin="round" />
            </svg>
            {REFERENCE_FILE}
          </div>
        ) : (
          <div className="mt-1 rounded-md border border-dashed border-slate-300 py-0.5 text-center text-[9.5px] dark:border-zinc-600">
            <span className="font-medium text-sky-700 dark:text-sky-400">Upload files</span>
            <span className="text-slate-400"> or drop here</span>
          </div>
        )}
      </div>
    </div>
  );
}

type TestState = "idle" | "running" | "ready" | "approved";

function testState(
  tick: number,
  runAt: number,
  readyAt: number,
  approveAt: number,
): TestState {
  if (tick >= approveAt) return "approved";
  if (tick >= readyAt) return "ready";
  if (tick >= runAt) return "running";
  return "idle";
}

function TestingStep({ tick }: { tick: number }) {
  const regular = testState(
    tick,
    RUN_REGULAR_AT,
    READY_REGULAR_AT,
    APPROVE_REGULAR_AT,
  );
  const edge = testState(tick, RUN_EDGE_AT, READY_EDGE_AT, APPROVE_EDGE_AT);
  const approved = [regular, edge].filter((s) => s === "approved").length;
  return (
    <div className="landing-preview-msg flex flex-col gap-2">
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="font-semibold text-slate-900 dark:text-zinc-100">
          Test students
        </span>
        <span className="tabular text-slate-500 dark:text-zinc-400">
          {approved} of 2 approved
        </span>
      </div>
      <TestCard
        name="Regular student"
        summary="Follows along and asks ordinary questions."
        state={regular}
      />
      <TestCard
        name="Edge case"
        summary="Asks for the answer outright or gets frustrated."
        state={edge}
      />
    </div>
  );
}

const STATE_LABEL: Record<TestState, string> = {
  idle: "Not run yet",
  running: "Running…",
  ready: "Ready to review",
  approved: "Approved",
};

function TestCard({
  name,
  summary,
  state,
}: {
  name: string;
  summary: string;
  state: TestState;
}) {
  return (
    <div
      className={[
        "rounded-lg border px-2.5 py-2 transition-colors duration-300",
        state === "approved"
          ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
          : "border-slate-200 dark:border-zinc-700",
      ].join(" ")}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-[10.5px] font-semibold text-slate-900 dark:text-zinc-100">
          {name}
        </span>
        <span
          className={[
            "rounded-full px-1.5 text-[9px]",
            state === "approved"
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
              : state === "ready"
                ? "bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300"
                : "bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400",
          ].join(" ")}
        >
          {STATE_LABEL[state]}
        </span>
      </div>
      <div className="mt-0.5 truncate text-[9.5px] text-slate-500 dark:text-zinc-400">
        {summary}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        <span className="flex items-center gap-1 rounded bg-sky-600 px-1.5 py-0.5 text-[9px] font-medium text-white">
          {state === "running" ? (
            <span className="flex gap-0.5">
              <span className="landing-preview-dot h-1 w-1 rounded-full bg-white" />
              <span className="landing-preview-dot h-1 w-1 rounded-full bg-white [animation-delay:150ms]" />
              <span className="landing-preview-dot h-1 w-1 rounded-full bg-white [animation-delay:300ms]" />
            </span>
          ) : (
            <span>▶</span>
          )}
          {state === "idle" || state === "running" ? "Run" : "Run again"}
        </span>
        <span
          className={[
            "flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-medium transition-colors duration-300",
            state === "approved"
              ? "border-emerald-600 bg-emerald-600 text-white"
              : state === "ready"
                ? "border-slate-300 text-slate-700 dark:border-zinc-600 dark:text-zinc-200"
                : "border-slate-200 text-slate-300 dark:border-zinc-700 dark:text-zinc-600",
          ].join(" ")}
        >
          <CheckIcon className="h-2 w-2" />
          {state === "approved" ? "Approved" : "Approve"}
        </span>
      </div>
    </div>
  );
}

// --- Students -------------------------------------------------------------

function StudentsCard({
  activeIndex,
  tick,
}: {
  activeIndex: number;
  tick: number;
}) {
  const active = STUDENTS[activeIndex];
  const appearAt = (i: number) => FIRST_MSG_AT + i * MSG_GAP;
  const visible = active.messages.filter((_, i) => tick >= appearAt(i));
  const next = visible.length;
  const typing =
    next < active.messages.length &&
    active.messages[next].role === "bot" &&
    tick >= appearAt(next) - TYPING_LEAD;

  return (
    <div>
      <div className={CARD_CLASS}>
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-zinc-700">
          <div className="min-w-0">
            <div className="text-[9px] font-medium tracking-wide text-slate-500 uppercase dark:text-zinc-400">
              Published chatbot
            </div>
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-zinc-100">
              {BOT_NAME}
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
            <span
              className={[
                "flex h-4 w-4 items-center justify-center rounded-full text-[7px] font-semibold text-white",
                active.color,
              ].join(" ")}
            >
              {active.initials}
            </span>
            {active.name}
          </span>
        </div>

        <div className="flex h-44 flex-col justify-end gap-2 overflow-hidden bg-slate-50/60 px-3 py-2.5 dark:bg-zinc-950/40">
          {visible.map((m, i) => (
            <div
              key={`${activeIndex}-${i}`}
              className={[
                "landing-preview-msg flex items-end gap-1.5",
                m.role === "student" ? "justify-end" : "justify-start",
              ].join(" ")}
            >
              {m.role === "bot" && <BotAvatar />}
              <div
                className={[
                  "max-w-[80%] rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug text-slate-800 dark:text-zinc-100",
                  m.role === "student"
                    ? "border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40"
                    : "border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900",
                ].join(" ")}
              >
                {m.text}
              </div>
            </div>
          ))}
          {typing && (
            <div className="landing-preview-msg flex items-end gap-1.5">
              <BotAvatar />
              <div className="flex gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-zinc-700 dark:bg-zinc-900">
                <span className="landing-preview-dot h-1 w-1 rounded-full bg-slate-400" />
                <span className="landing-preview-dot h-1 w-1 rounded-full bg-slate-400 [animation-delay:150ms]" />
                <span className="landing-preview-dot h-1 w-1 rounded-full bg-slate-400 [animation-delay:300ms]" />
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-1.5 border-t border-slate-200 px-3 py-2 dark:border-zinc-700">
          <span className="h-6 w-6 shrink-0 rounded-md border border-slate-200 dark:border-zinc-700" />
          <span className="flex h-6 min-w-0 flex-1 items-center truncate rounded-md border border-slate-200 px-2 text-[10px] text-slate-400 dark:border-zinc-700">
            Message, voice, file, or image
          </span>
          <span className="flex h-6 shrink-0 items-center rounded-md bg-sky-600 px-2 text-[10px] font-medium text-white">
            Send
          </span>
        </div>
      </div>
    </div>
  );
}

function BotAvatar() {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[7px] font-semibold text-slate-600 dark:bg-zinc-700 dark:text-zinc-300">
      AI
    </span>
  );
}

function CheckIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
    >
      <path
        d="M3.5 8.5l3 3 6-7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Figure({
  src,
  width,
  height,
  className,
  title,
  subtitle,
}: {
  src: string;
  width: number;
  height: number;
  className: string;
  title: string;
  subtitle: string;
}) {
  return (
    <figure className={["shrink-0", className].join(" ")}>
      {/* White illustration backgrounds blend into the page in light mode;
          in dark mode they sit on a soft light card. */}
      <div className="dark:rounded-2xl dark:bg-zinc-100 dark:p-1.5">
        <img
          src={src}
          width={width}
          height={height}
          alt=""
          draggable={false}
          className="h-auto w-full mix-blend-multiply select-none"
        />
      </div>
      <figcaption className="mt-1 text-center">
        <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
          {title}
        </div>
        <div className="text-xs text-slate-500 dark:text-zinc-400">
          {subtitle}
        </div>
      </figcaption>
    </figure>
  );
}
