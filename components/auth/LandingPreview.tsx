"use client";

import { useEffect, useState } from "react";

// An illustrative preview of the product shown next to the sign-in panel.
// Top left: an instructor (avatar + authoring interface). Bottom right: a
// group of students (avatars + chat interface). Nothing here talks to the
// server: all content is fixed sample data that plays back on a timer.

type ChatMessage = { role: "student" | "bot"; text: string };
type StudentChat = {
  name: string;
  initials: string;
  color: string;
  messages: ChatMessage[];
};

const TICK_MS = 50;

const SECTIONS = ["Role", "Teaching goal", "Guardrails", "Examples"];
const ACTIVE_SECTION = 2;
const GUARDRAIL_TEXT =
  "Never paste a full solution. Give one hint at a time and ask what the student expects the code to do.";
const SUGGESTION = "Ask students to share the error message before hinting.";

// Instructor timeline, in ticks.
const TYPE_END = GUARDRAIL_TEXT.length;
const SUGGEST_AT = TYPE_END + 12;
const APPLY_AT = SUGGEST_AT + 34;
const INSTRUCTOR_LOOP = APPLY_AT + 70;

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
      { role: "student", text: "I get IndexError: list index out of range." },
      {
        role: "bot",
        text: "Thanks for sharing the error. How long is the list, and what is the largest index you use?",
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
        text: "What do you expect it to return? Which line sends the value back?",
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
      { role: "bot", text: "What operation does your code repeat most often?" },
      { role: "student", text: "Looking up a name to get a score." },
      { role: "bot", text: "Which structure is built for lookups by key?" },
    ],
  },
];

// Student timeline, in ticks, for one student's conversation.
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
        className="relative mt-8 flex flex-col gap-6 sm:block sm:h-[33rem]"
      >
        <div className="sm:absolute sm:top-0 sm:left-0 sm:w-[68%]">
          <InstructorCard tick={instructorTick} />
        </div>
        <div className="sm:absolute sm:right-0 sm:bottom-0 sm:z-10 sm:w-[60%]">
          <StudentsCard activeIndex={studentIndex} tick={studentTick} />
        </div>
      </div>
    </div>
  );
}

function WindowFrame({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-200/70 dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-black/30">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800/60">
        <span className="h-2 w-2 rounded-full bg-red-300" />
        <span className="h-2 w-2 rounded-full bg-amber-300" />
        <span className="h-2 w-2 rounded-full bg-emerald-300" />
        <span className="ml-2 truncate text-[11px] font-medium text-slate-500 dark:text-zinc-400">
          {title}
        </span>
        {badge && <span className="ml-auto shrink-0">{badge}</span>}
      </div>
      {children}
    </div>
  );
}

function InstructorCard({ tick }: { tick: number }) {
  const typed = GUARDRAIL_TEXT.slice(0, Math.min(tick, TYPE_END));
  const typing = tick < TYPE_END;
  const showSuggestion = tick >= SUGGEST_AT && tick < APPLY_AT;
  const applied = tick >= APPLY_AT;

  return (
    <div>
      <div className="mb-2 flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-600 text-sm font-semibold text-white ring-4 ring-white dark:ring-zinc-900">
          <PersonIcon />
        </span>
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Instructor
          </div>
          <div className="text-xs text-slate-500 dark:text-zinc-400">
            Designs the bot
          </div>
        </div>
      </div>

      <WindowFrame
        title="Debugging Coach · Prompt editor"
        badge={
          <span className="text-[10px] text-slate-400 dark:text-zinc-500">
            {applied ? "Saved" : "Editing…"}
          </span>
        }
      >
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
          <div className="space-y-0.5 border-r border-slate-200 p-2 dark:border-zinc-700">
            {SECTIONS.map((s, i) => (
              <div
                key={s}
                className={[
                  "flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px]",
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

          <div className="flex h-44 min-w-0 flex-col gap-2 p-3">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Guardrails
            </div>
            <div className="rounded-md border border-sky-300 p-2 text-[11px] leading-relaxed text-slate-700 ring-2 ring-sky-100 dark:border-sky-700 dark:text-zinc-200 dark:ring-sky-950">
              {typed}
              {applied && (
                <span className="landing-preview-msg rounded bg-emerald-100 px-0.5 dark:bg-emerald-900/50">
                  {" "}
                  {SUGGESTION}
                </span>
              )}
              {typing && (
                <span className="landing-preview-caret ml-px inline-block h-3 w-px translate-y-0.5 bg-sky-600" />
              )}
            </div>
            {showSuggestion && (
              <div className="landing-preview-msg flex items-start gap-2 rounded-md border border-violet-200 bg-violet-50 p-2 dark:border-violet-800 dark:bg-violet-950/40">
                <div className="min-w-0 flex-1 text-[11px] text-slate-700 dark:text-zinc-200">
                  <span className="font-semibold text-violet-700 dark:text-violet-300">
                    ✦ Suggestion:{" "}
                  </span>
                  {SUGGESTION}
                </div>
                <span className="shrink-0 rounded bg-violet-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                  Apply
                </span>
              </div>
            )}
          </div>
        </div>
      </WindowFrame>
    </div>
  );
}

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
      <WindowFrame
        title={`${active.name} · Debugging Coach`}
        badge={
          <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Live
          </span>
        }
      >
        <div className="flex h-48 flex-col justify-end gap-1.5 overflow-hidden p-3">
          {visible.map((m, i) => (
            <div
              key={`${activeIndex}-${i}`}
              className={[
                "landing-preview-msg max-w-[85%] rounded-2xl px-2.5 py-1.5 text-xs leading-snug",
                m.role === "student"
                  ? "self-end rounded-br-md bg-sky-600 text-white"
                  : "self-start rounded-bl-md bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-100",
              ].join(" ")}
            >
              {m.text}
            </div>
          ))}
          {typing && (
            <div className="landing-preview-msg flex gap-1 self-start rounded-2xl rounded-bl-md bg-slate-100 px-2.5 py-2.5 dark:bg-zinc-800">
              <span className="landing-preview-dot h-1.5 w-1.5 rounded-full bg-slate-400" />
              <span className="landing-preview-dot h-1.5 w-1.5 rounded-full bg-slate-400 [animation-delay:150ms]" />
              <span className="landing-preview-dot h-1.5 w-1.5 rounded-full bg-slate-400 [animation-delay:300ms]" />
            </div>
          )}
        </div>
      </WindowFrame>

      <div className="mt-2 flex items-center justify-end gap-2.5">
        <div className="text-right">
          <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
            Students
          </div>
          <div className="text-xs text-slate-500 dark:text-zinc-400">
            Learn with the bot
          </div>
        </div>
        <div className="flex -space-x-2">
          {STUDENTS.map((s, i) => (
            <span
              key={s.name}
              className={[
                "flex h-10 w-10 items-center justify-center rounded-full text-[11px] font-semibold text-white ring-4 transition-transform",
                s.color,
                i === activeIndex
                  ? "z-10 -translate-y-1 ring-sky-200 dark:ring-sky-800"
                  : "ring-white dark:ring-zinc-900",
              ].join(" ")}
            >
              {s.initials}
            </span>
          ))}
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-600 ring-4 ring-white dark:bg-zinc-700 dark:text-zinc-200 dark:ring-zinc-900">
            +20
          </span>
        </div>
      </div>
    </div>
  );
}

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z" />
    </svg>
  );
}
