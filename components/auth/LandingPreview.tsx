"use client";

import { useEffect, useState } from "react";

// A static, illustrative preview of the product shown next to the sign-in
// panel. Nothing here talks to the server: the bot and the chat are fixed
// sample content that plays back in a loop.

type PreviewMessage = { role: "student" | "bot"; text: string };

const PROMPT_SECTIONS: { label: string; text: string }[] = [
  {
    label: "Role",
    text: "A patient Python tutor for first-year CS students.",
  },
  {
    label: "Teaching goal",
    text: "Help students find bugs themselves by asking guiding questions.",
  },
  {
    label: "Guardrails",
    text: "Never paste a full solution. Hint one step at a time.",
  },
];

const MESSAGES: PreviewMessage[] = [
  {
    role: "student",
    text: "My loop never stops. Can you just fix it for me?",
  },
  {
    role: "bot",
    text: "Let's find it together. What value does i have after the first pass through the loop?",
  },
  {
    role: "student",
    text: "Oh, it stays 0. I never increase it!",
  },
  {
    role: "bot",
    text: "Exactly. Where in the loop would you add that update?",
  },
];

const FEATURES: { title: string; text: string }[] = [
  {
    title: "Design",
    text: "Write the bot's prompt section by section, with AI help.",
  },
  {
    title: "Test",
    text: "Chat with your draft and try it on sample student questions.",
  },
  {
    title: "Share",
    text: "Publish a link for students and review their sessions.",
  },
];

const STEP_MS = 1600;
const PAUSE_MS = 3200;

function usePlayback(total: number) {
  const [shown, setShown] = useState(total);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduce) return;

    let count = 0;
    let timer: ReturnType<typeof setTimeout>;
    setShown(0);

    const tick = () => {
      if (count >= total) {
        timer = setTimeout(() => {
          count = 0;
          setShown(0);
          timer = setTimeout(tick, 600);
        }, PAUSE_MS);
        return;
      }
      const isBot = MESSAGES[count]?.role === "bot";
      if (isBot) {
        setTyping(true);
        timer = setTimeout(() => {
          setTyping(false);
          count += 1;
          setShown(count);
          timer = setTimeout(tick, STEP_MS);
        }, 900);
      } else {
        count += 1;
        setShown(count);
        timer = setTimeout(tick, STEP_MS);
      }
    };

    timer = setTimeout(tick, 500);
    return () => clearTimeout(timer);
  }, [total]);

  return { shown, typing };
}

export default function LandingPreview() {
  const { shown, typing } = usePlayback(MESSAGES.length);

  return (
    <div className="w-full">
      <h2 className="type-display text-3xl text-slate-900 md:text-4xl dark:text-zinc-100">
        Build AI tutors that teach, not just answer.
      </h2>
      <p className="mt-3 max-w-xl text-base text-slate-600 dark:text-zinc-400">
        PAICraft lets teachers design, test and share course chatbots that guide
        students through problems step by step.
      </p>

      <div
        aria-hidden="true"
        className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-sky-100/60 dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-none"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-zinc-700 dark:bg-zinc-800/60">
          <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          <span className="ml-3 text-xs font-medium text-slate-500 dark:text-zinc-400">
            Debugging Coach · Python
          </span>
          <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            Published
          </span>
        </div>

        <div className="grid sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="hidden space-y-3 border-r border-slate-200 p-4 sm:block dark:border-zinc-700">
            <div className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase dark:text-zinc-500">
              Prompt
            </div>
            {PROMPT_SECTIONS.map((s) => (
              <div
                key={s.label}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-zinc-700 dark:bg-zinc-800/50"
              >
                <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                  {s.label}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                  {s.text}
                </div>
              </div>
            ))}
          </div>

          <div className="flex h-72 flex-col justify-end gap-2 p-4">
            {MESSAGES.slice(0, shown).map((m, i) => (
              <div
                key={i}
                className={[
                  "landing-preview-msg max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-snug",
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
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {FEATURES.map((f) => (
          <div key={f.title}>
            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
              {f.title}
            </div>
            <div className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              {f.text}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
