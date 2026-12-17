/**
 * Small looping illustration of the Syllabus Bot: a student asks, the bot
 * answers with a source chip, and the matching line of the syllabus lights
 * up. Used on the template card and in the landing preview.
 */
export default function SyllabusCiteMini({ compact = false }: { compact?: boolean }) {
  const text = compact ? "text-[7.5px]" : "text-[9.5px]";
  const bubble = compact ? "rounded-md px-1 py-0.5" : "rounded-lg px-2 py-1.5";
  return (
    <span aria-hidden className={["flex h-full flex-col", compact ? "gap-1" : "gap-1.5", text, "leading-[1.35]"].join(" ")}>
      <span
        className={[
          "max-w-[88%] self-end rounded-br-sm border border-sky-200 bg-sky-50 text-slate-800 dark:border-sky-900 dark:bg-sky-950/60 dark:text-zinc-100",
          bubble,
        ].join(" ")}
      >
        When is the midterm?
      </span>
      <span
        className={[
          "syl-answer max-w-[92%] self-start rounded-bl-sm border border-black/5 bg-white text-slate-700 shadow-[0_1px_1px_rgba(15,23,42,0.04)] dark:border-white/5 dark:bg-zinc-900 dark:text-zinc-200",
          bubble,
        ].join(" ")}
      >
        Week 7 (Oct 14), worth 25%.
        <span
          className={[
            "syl-chip mt-1 flex w-fit items-center gap-1 rounded border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100",
            compact ? "px-0.5 text-[6.5px]" : "px-1 py-px text-[8.5px]",
          ].join(" ")}
        >
          <svg viewBox="0 0 16 16" className={compact ? "h-2 w-2" : "h-2.5 w-2.5"} fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 1.5h5.5L13 5v9.5H4z" strokeLinejoin="round" />
            <path d="M9.5 1.5V5H13" strokeLinejoin="round" />
          </svg>
          Syllabus.pdf
        </span>
      </span>
      <span
        className={[
          "relative block rounded-md border border-slate-200 bg-white shadow-sm dark:border-zinc-700 dark:bg-zinc-900",
          compact ? "px-1.5 py-1" : "mt-0.5 px-2 py-1.5",
        ].join(" ")}
      >
        <span className={["block font-semibold text-slate-800 dark:text-zinc-100", compact ? "text-[7px]" : "text-[9px]"].join(" ")}>
          Syllabus
        </span>
        {!compact && <span className="mt-1 block h-1 w-4/5 rounded-full bg-slate-200 dark:bg-zinc-700" />}
        <span className={["block text-[0.92em] text-slate-500 dark:text-zinc-400", compact ? "mt-0.5" : "mt-1"].join(" ")}>
          Assessment
        </span>
        <span className="syl-mark mt-0.5 block w-fit rounded-sm px-0.5 -mx-0.5 text-slate-800 dark:text-zinc-100">
          Midterm: Week 7 (Oct 14), 25%
        </span>
        <span className="mt-1 block h-1 w-3/4 rounded-full bg-slate-200 dark:bg-zinc-700" />
        {!compact && <span className="mt-1 block h-1 w-2/3 rounded-full bg-slate-200 dark:bg-zinc-700" />}
      </span>
    </span>
  );
}
