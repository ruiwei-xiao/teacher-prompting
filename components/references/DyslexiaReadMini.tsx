/**
 * Small looping illustration of the dyslexia-friendly template: the bot turns
 * a long paragraph into one short chunk in a reading-friendly layout (cream
 * background, wide spacing, bold keyword, part counter) and ends with a
 * paraphrase check, as the template asks. Used on the template card, in the
 * template preview and in the landing preview.
 */

const WORDS: { text: string; key?: boolean }[] = [
  { text: "Plants" },
  { text: "need" },
  { text: "light", key: true },
  { text: "to" },
  { text: "make" },
  { text: "food." },
];

const READING_FONT = { fontFamily: 'Verdana, Tahoma, "Segoe UI", sans-serif' } as const;

function ReadingCard({ size }: { size: "compact" | "card" | "demo" }) {
  const s = {
    compact: { pad: "px-1.5 py-1", head: "text-[6.5px]", body: "text-[8.5px]", q: "text-[6.5px] mt-0.5", dot: "h-1 w-1" },
    card: { pad: "px-2.5 py-2", head: "text-[8px]", body: "text-[11.5px]", q: "text-[8.5px] mt-1", dot: "h-1.5 w-1.5" },
    demo: { pad: "px-4 py-3", head: "text-xs", body: "text-lg", q: "text-sm mt-2", dot: "h-2 w-2" },
  }[size];
  return (
    <span
      className={[
        "dys-card block rounded-lg border border-amber-200/80 bg-[#fbf5e6] text-[#2b2b2b] shadow-[0_1px_1px_rgba(15,23,42,0.04)] dark:border-amber-900/60 dark:bg-[#2a2416] dark:text-[#f3ecda]",
        s.pad,
      ].join(" ")}
    >
      <span className={["flex items-center gap-1 font-medium text-amber-900/80 dark:text-amber-200/80", s.head].join(" ")}>
        <span className="flex items-center gap-1 whitespace-nowrap">
          Part 1 of 3
          <span className="flex items-center gap-[2px]">
            <span className={["rounded-full bg-amber-600 dark:bg-amber-400", s.dot].join(" ")} />
            <span className={["rounded-full bg-amber-600/25 dark:bg-amber-400/30", s.dot].join(" ")} />
            <span className={["rounded-full bg-amber-600/25 dark:bg-amber-400/30", s.dot].join(" ")} />
          </span>
        </span>
      </span>
      <span
        className={["mt-1 block leading-[1.75] tracking-[0.03em] [word-spacing:0.18em]", s.body].join(" ")}
        style={READING_FONT}
      >
        {WORDS.map((w, i) => (
          <span key={i}>
            <span
              className={w.key ? "dys-key rounded-[3px] px-[1px] font-bold" : undefined}
            >
              {w.text}
            </span>{" "}
          </span>
        ))}
      </span>
      <span className={["block leading-[1.5] text-[#4a4a4a] dark:text-[#d9d1bd]", s.q].join(" ")} style={READING_FONT}>
        In your own words: why do plants need light?
      </span>
    </span>
  );
}

export default function DyslexiaReadMini({ compact = false }: { compact?: boolean }) {
  const bubble = compact ? "rounded-md px-1 py-0.5 text-[7.5px]" : "rounded-lg px-2 py-1.5 text-[9.5px]";
  return (
    <span aria-hidden className={["flex h-full flex-col leading-[1.35]", compact ? "gap-1" : "gap-1.5"].join(" ")}>
      <span
        className={[
          "max-w-[88%] self-end rounded-br-sm border border-sky-200 bg-sky-50 text-slate-800 dark:border-sky-900 dark:bg-sky-950/60 dark:text-zinc-100",
          bubble,
        ].join(" ")}
      >
        This paragraph is too long for me.
      </span>
      <span className="max-w-[96%] self-start">
        <ReadingCard size={compact ? "compact" : "card"} />
      </span>
    </span>
  );
}

/** Larger version for the template preview: the dense original beside the chunked version. */
export function DyslexiaReadDemo() {
  return (
    <div aria-hidden className="grid items-start gap-3 sm:grid-cols-[0.85fr_1.15fr]">
      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">Original text</p>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] leading-[1.35] text-slate-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          Photosynthesis is the process by which green plants use sunlight, water and carbon dioxide to produce glucose
          and oxygen; the light energy is captured by chlorophyll in the chloroplasts and converted into chemical energy
          stored in the bonds of the glucose molecule, which the plant then uses for growth.
        </div>
        <div className="mt-2 flex flex-col gap-2 text-sm leading-6">
          <div className="max-w-[95%] self-end rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-slate-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-zinc-100">
            This paragraph is too long for me.
          </div>
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400">What the student gets</p>
        <ReadingCard size="demo" />
        <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-zinc-400">
          One short chunk at a time, with wide spacing, a bold keyword and a quick check in the student&apos;s own words.
        </p>
      </div>
    </div>
  );
}
