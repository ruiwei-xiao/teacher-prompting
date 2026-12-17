/**
 * Small looping illustration of the Instructional Design Bot: the instructor
 * picks a principle (UDL), the bot walks its checklist, and the part of the
 * instructor's own syllabus it is discussing is highlighted. Used on the
 * template card, in the template preview and in the landing preview.
 */

function Box({ done }: { done?: boolean }) {
  return <span className="inline-block w-[1.1em] shrink-0">{done ? "☑" : "☐"}</span>;
}

/** ☐ that turns into ☑ partway through the loop. */
function TickingBox() {
  return (
    <span className="inline-grid w-[1.1em] shrink-0">
      <span className="dsn-todo [grid-area:1/1]">☐</span>
      <span className="dsn-done [grid-area:1/1] text-emerald-600 dark:text-emerald-400">☑</span>
    </span>
  );
}

const PRINCIPLES = ["UDL", "KLI", "Backward"];

export default function DesignChecklistMini({ compact = false }: { compact?: boolean }) {
  const text = compact ? "text-[7px]" : "text-[9.5px]";
  const bubble = compact ? "rounded-md px-1 py-0.5" : "rounded-lg px-2 py-1.5";
  return (
    <span aria-hidden className={["flex h-full flex-col leading-[1.35]", compact ? "gap-1" : "gap-1.5", text].join(" ")}>
      <span className="flex flex-wrap items-center gap-[3px] text-slate-500 dark:text-zinc-400">
        {!compact && <span>Principle</span>}
        {PRINCIPLES.map((p, i) => (
          <span
            key={p}
            className={[
              "rounded-full border border-slate-300 bg-white text-slate-700 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200",
              compact ? "px-1 text-[6.5px]" : "px-1.5 py-px text-[8.5px]",
              i === 0 ? "dsn-pick font-medium" : "",
            ].join(" ")}
          >
            {p}
          </span>
        ))}
      </span>
      <span
        className={[
          "max-w-[94%] self-start rounded-bl-sm border border-black/5 bg-white text-slate-700 shadow-[0_1px_1px_rgba(15,23,42,0.04)] dark:border-white/5 dark:bg-zinc-900 dark:text-zinc-200",
          bubble,
        ].join(" ")}
      >
        <span className="block font-medium text-slate-800 dark:text-zinc-100">UDL checklist</span>
        <span className="flex"><Box done />Engagement</span>
        <span className="flex font-medium text-slate-900 dark:text-zinc-50"><TickingBox />Representation</span>
        {!compact && <span className="flex text-slate-500 dark:text-zinc-400"><Box />Action and expression</span>}
      </span>
      <span
        className={[
          "block rounded-md border border-slate-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900",
          compact ? "px-1.5 py-1" : "px-2 py-1.5",
        ].join(" ")}
      >
        <span className={["block font-semibold text-slate-800 dark:text-zinc-100", compact ? "text-[6.5px]" : "text-[8.5px]"].join(" ")}>
          Your syllabus · Week 3
        </span>
        <span className="dsn-mark -mx-0.5 mt-0.5 block w-fit rounded-sm px-0.5 text-slate-800 dark:text-zinc-100">
          Lecture slides on for-loops
        </span>
        <span className="mt-1 block h-1 w-3/4 rounded-full bg-slate-200 dark:bg-zinc-700" />
      </span>
    </span>
  );
}

/** Larger version for the template preview: the chat beside the instructor's syllabus. */
export function DesignChecklistDemo() {
  return (
    <div aria-hidden className="grid gap-3 sm:grid-cols-[1.1fr_0.9fr]">
      <div className="flex flex-col gap-2 text-sm leading-6">
        <div className="max-w-[95%] self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
          Which principle should we use?
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {["UDL", "KLI", "Backward design", "Bloom's taxonomy"].map((p, i) => (
              <span
                key={p}
                className={[
                  "rounded-full border border-slate-300 bg-white px-2 text-xs text-slate-700 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-200",
                  i === 0 ? "dsn-pick font-medium" : "",
                ].join(" ")}
              >
                {p}
              </span>
            ))}
          </span>
        </div>
        <div className="max-w-[90%] self-end rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-slate-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-zinc-100">
          UDL. My syllabus is attached.
        </div>
        <div className="max-w-[95%] self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
          <span className="block font-medium text-slate-800 dark:text-zinc-100">UDL checklist</span>
          <span className="flex"><Box done />Engagement</span>
          <span className="flex font-medium text-slate-900 dark:text-zinc-50"><TickingBox />Representation</span>
          <span className="flex text-slate-500 dark:text-zinc-400"><Box />Action and expression</span>
          <span className="mt-1.5 block">Week 3 has only slides. Add a traced example or a short video?</span>
          <span className="mt-1.5 flex w-fit items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M4 1.5h5.5L13 5v9.5H4z" strokeLinejoin="round" />
              <path d="M9.5 1.5V5H13" strokeLinejoin="round" />
            </svg>
            “Week 3: lecture slides on for-loops”
          </span>
        </div>
      </div>
      <div>
        <div className="rounded-lg border border-slate-200 bg-slate-100 p-2 dark:border-zinc-700 dark:bg-zinc-950">
          <div className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-medium text-slate-600 dark:text-zinc-300">
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M4 1.5h5.5L13 5v9.5H4z" strokeLinejoin="round" />
              <path d="M9.5 1.5V5H13" strokeLinejoin="round" />
            </svg>
            Your syllabus.pdf
          </div>
          <div className="rounded bg-white px-3 py-2.5 text-[11px] leading-5 text-slate-700 shadow-sm ring-1 ring-black/5 dark:bg-zinc-900 dark:text-zinc-200">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-50">CSC108 · Weekly plan</div>
            <div className="mt-1.5">Week 2: variables and expressions; lab 1</div>
            <div className="dsn-mark -mx-0.5 w-fit rounded-sm px-0.5">Week 3: lecture slides on for-loops</div>
            <div>Week 4: lists; quiz 1</div>
            <div className="mt-2 h-1 w-4/5 rounded-full bg-slate-200 dark:bg-zinc-700" />
            <div className="mt-1 h-1 w-3/5 rounded-full bg-slate-200 dark:bg-zinc-700" />
          </div>
        </div>
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-zinc-400">
          Attach your syllabus or course plan. For each checklist item, the bot quotes the part it means, and that part is
          highlighted beside the chat.
        </p>
      </div>
    </div>
  );
}
