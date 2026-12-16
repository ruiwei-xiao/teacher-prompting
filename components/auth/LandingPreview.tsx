"use client";

import { useEffect, useState } from "react";

// An illustrative preview of the product shown next to the sign-in panel.
// It has two views, the instructor authoring a bot and students chatting
// with it. Nothing here talks to the server: all content is fixed sample
// data that plays back on a timer.

type View = "instructor" | "students";
type ChatMessage = { role: "student" | "bot"; text: string };
type StudentChat = {
  name: string;
  initials: string;
  color: string;
  messages: ChatMessage[];
};

const TICK_MS = 50;

const SECTIONS = ["Role", "Teaching goal", "Guardrails", "Example dialogue"];
const ACTIVE_SECTION = 2;
const GUARDRAIL_TEXT =
  "Never paste a full solution. Give one hint at a time and ask the student what they expect the code to do.";
const SUGGESTION =
  "Ask students to run their code and share the error before you hint.";

// Instructor timeline, in ticks.
const TYPE_END = GUARDRAIL_TEXT.length;
const SUGGEST_AT = TYPE_END + 12;
const APPLY_AT = SUGGEST_AT + 34;
const INSTRUCTOR_END = APPLY_AT + 60;

const STUDENTS: StudentChat[] = [
  {
    name: "Maya",
    initials: "MA",
    color: "bg-rose-500",
    messages: [
      { role: "student", text: "My loop never stops. Can you just fix it?" },
      {
        role: "bot",
        text: "Let's find it together. What value does i have after the first pass?",
      },
      { role: "student", text: "Oh, it stays 0. I never increase it!" },
      { role: "bot", text: "Exactly. Where would you add that update?" },
    ],
  },
  {
    name: "Leo",
    initials: "LE",
    color: "bg-amber-500",
    messages: [
      {
        role: "student",
        text: "I get IndexError: list index out of range.",
      },
      {
        role: "bot",
        text: "Good that you shared the error. How long is the list, and what is the largest index you use?",
      },
      { role: "student", text: "Length 5, and I go up to 5. Should it be 4?" },
      { role: "bot", text: "Try it and tell me what range(5) gives you." },
    ],
  },
  {
    name: "Priya",
    initials: "PR",
    color: "bg-emerald-500",
    messages: [
      { role: "student", text: "Why does my function return None?" },
      {
        role: "bot",
        text: "What do you expect it to return? Point me to the line that sends the value back.",
      },
      { role: "student", text: "I print the result but never return it." },
      { role: "bot", text: "That's the difference. What will you change?" },
    ],
  },
  {
    name: "Sam",
    initials: "SA",
    color: "bg-violet-500",
    messages: [
      { role: "student", text: "Is a dict faster than a list here?" },
      {
        role: "bot",
        text: "What operation does your code repeat most often?",
      },
    ],
  },
];

// Student timeline, in ticks, for one student's conversation.
const FIRST_MSG_AT = 8;
const MSG_GAP = 30;
const TYPING_LEAD = 16;
const CHAT_TICKS = FIRST_MSG_AT + 4 * MSG_GAP + 40;
const STUDENTS_SHOWN_PER_ROUND = 2;
const STUDENTS_END = CHAT_TICKS * STUDENTS_SHOWN_PER_ROUND;

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return reduce;
}

export default function LandingPreview() {
  const reduce = usePrefersReducedMotion();
  const [view, setView] = useState<View>("instructor");
  const [autoRotate, setAutoRotate] = useState(true);
  const [tick, setTick] = useState(0);
  // Which student's chat the student view starts on in this round.
  const [studentOffset, setStudentOffset] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => clearInterval(id);
  }, [reduce]);

  useEffect(() => {
    if (reduce) return;
    const end = view === "instructor" ? INSTRUCTOR_END : STUDENTS_END;
    if (tick < end) return;
    setTick(0);
    if (view === "students") {
      setStudentOffset((o) => (o + STUDENTS_SHOWN_PER_ROUND) % STUDENTS.length);
    }
    if (autoRotate) {
      setView((v) => (v === "instructor" ? "students" : "instructor"));
    }
  }, [tick, view, autoRotate, reduce]);

  function choose(next: View) {
    setAutoRotate(false);
    setView(next);
    setTick(0);
  }

  // With reduced motion, show each view in its finished state.
  const t = reduce ? Number.MAX_SAFE_INTEGER : tick;

  return (
    <div className="w-full">
      <h2 className="type-display text-3xl text-slate-900 md:text-4xl dark:text-zinc-100">
        Build AI tutors that teach, not just answer.
      </h2>
      <p className="mt-3 max-w-xl text-base text-slate-600 dark:text-zinc-400">
        Instructors design and test course chatbots. Students get a tutor that
        guides them through problems step by step.
      </p>

      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-sky-100/60 dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-none">
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-zinc-700 dark:bg-zinc-800/60">
          <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          <span className="ml-3 hidden truncate text-xs font-medium text-slate-500 sm:inline dark:text-zinc-400">
            Debugging Coach · Python
          </span>
          <div
            role="tablist"
            aria-label="Preview"
            className="ml-auto flex rounded-full bg-slate-200/70 p-0.5 dark:bg-zinc-700/70"
          >
            {(
              [
                ["instructor", "Instructor"],
                ["students", "Students"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => choose(key)}
                className={[
                  "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                  view === key
                    ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-100"
                    : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div aria-hidden="true" className="h-80">
          {view === "instructor" ? (
            <InstructorView tick={t} />
          ) : (
            <StudentsView tick={t} offset={studentOffset} />
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          [
            "Design",
            "Write the bot's prompt section by section, with AI help.",
          ],
          ["Test", "Chat with your draft and try it on sample questions."],
          ["Share", "Publish a link for students and review their sessions."],
        ].map(([title, text]) => (
          <div key={title}>
            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              {title}
            </div>
            <div className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              {text}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function InstructorView({ tick }: { tick: number }) {
  const typed = GUARDRAIL_TEXT.slice(0, Math.min(tick, TYPE_END));
  const typing = tick < TYPE_END;
  const showSuggestion = tick >= SUGGEST_AT && tick < APPLY_AT;
  const applied = tick >= APPLY_AT;

  return (
    <div className="landing-preview-msg grid h-full grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
      <div className="space-y-1 border-r border-slate-200 p-3 dark:border-zinc-700">
        <div className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase dark:text-zinc-500">
          Prompt
        </div>
        {SECTIONS.map((s, i) => (
          <div
            key={s}
            className={[
              "flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs",
              i === ACTIVE_SECTION
                ? "bg-sky-50 font-semibold text-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
                : "text-slate-600 dark:text-zinc-400",
            ].join(" ")}
          >
            <span
              className={[
                "h-1.5 w-1.5 shrink-0 rounded-full",
                i < ACTIVE_SECTION
                  ? "bg-emerald-500"
                  : i === ACTIVE_SECTION
                    ? "bg-sky-500"
                    : "bg-slate-300 dark:bg-zinc-600",
              ].join(" ")}
            />
            <span className="truncate">{s}</span>
          </div>
        ))}
      </div>

      <div className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Guardrails
          </div>
          <div className="text-[11px] text-slate-400 dark:text-zinc-500">
            {applied ? "Saved" : "Editing…"}
          </div>
        </div>
        <div className="min-h-28 rounded-lg border border-sky-300 bg-white p-3 text-xs leading-relaxed text-slate-700 ring-2 ring-sky-100 dark:border-sky-700 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-sky-950">
          {typed}
          {applied && (
            <span className="landing-preview-msg rounded bg-emerald-100 px-0.5 dark:bg-emerald-900/50">
              {" "}
              {SUGGESTION}
            </span>
          )}
          {typing && (
            <span className="landing-preview-caret ml-px inline-block h-3.5 w-px translate-y-0.5 bg-sky-600" />
          )}
        </div>

        {showSuggestion && (
          <div className="landing-preview-msg rounded-lg border border-violet-200 bg-violet-50 p-3 dark:border-violet-800 dark:bg-violet-950/40">
            <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-300">
              ✦ Assistant suggestion
            </div>
            <div className="mt-1 text-xs text-slate-700 dark:text-zinc-200">
              {SUGGESTION}
            </div>
            <div className="mt-2 flex gap-2">
              <span className="rounded-md bg-violet-600 px-2 py-0.5 text-[11px] font-medium text-white">
                Apply
              </span>
              <span className="rounded-md px-2 py-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                Dismiss
              </span>
            </div>
          </div>
        )}
        {applied && (
          <div className="landing-preview-msg flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              Test chat ready
            </span>
            Try the draft before you publish.
          </div>
        )}
      </div>
    </div>
  );
}

function StudentsView({ tick, offset }: { tick: number; offset: number }) {
  const round = Math.min(
    Math.floor(tick / CHAT_TICKS),
    STUDENTS_SHOWN_PER_ROUND - 1,
  );
  const activeIndex = (offset + round) % STUDENTS.length;
  const active = STUDENTS[activeIndex];
  const local =
    tick === Number.MAX_SAFE_INTEGER ? tick : tick - round * CHAT_TICKS;

  const appearAt = (i: number) => FIRST_MSG_AT + i * MSG_GAP;
  const visible = active.messages.filter((_, i) => local >= appearAt(i));
  const next = visible.length;
  const typing =
    next < active.messages.length &&
    active.messages[next].role === "bot" &&
    local >= appearAt(next) - TYPING_LEAD;

  return (
    <div className="grid h-full grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
      <div className="flex flex-col border-r border-slate-200 dark:border-zinc-700">
        <div className="flex items-center gap-1.5 px-3 pt-3 pb-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase dark:text-zinc-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          24 chatting now
        </div>
        <div className="space-y-0.5 px-1.5">
          {STUDENTS.map((s, i) => (
            <div
              key={s.name}
              className={[
                "flex items-center gap-2 rounded-lg px-1.5 py-1.5",
                i === activeIndex ? "bg-slate-100 dark:bg-zinc-800" : "",
              ].join(" ")}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white ${s.color}`}
              >
                {s.initials}
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-800 dark:text-zinc-100">
                  {s.name}
                </div>
                <div className="truncate text-[10px] text-slate-500 dark:text-zinc-400">
                  {s.messages[0].text}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-end gap-2 overflow-hidden p-4">
        {visible.map((m, i) => (
          <div
            key={`${activeIndex}-${i}`}
            className={[
              "landing-preview-msg max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-snug sm:text-sm",
              m.role === "student"
                ? "self-end rounded-br-md bg-sky-600 text-white"
                : "self-start rounded-bl-md bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-100",
            ].join(" ")}
          >
            {m.text}
          </div>
        ))}
        {typing && (
          <div className="landing-preview-msg flex gap-1 self-start rounded-2xl rounded-bl-md bg-slate-100 px-3 py-3 dark:bg-zinc-800">
            <span className="landing-preview-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
            <span className="landing-preview-dot h-1.5 w-1.5 rounded-full bg-slate-400 [animation-delay:150ms]" />
            <span className="landing-preview-dot h-1.5 w-1.5 rounded-full bg-slate-400 [animation-delay:300ms]" />
          </div>
        )}
      </div>
    </div>
  );
}
