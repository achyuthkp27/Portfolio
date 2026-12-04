/** The project page's GitHub visuals: the language ring and the recent-commit timeline. */

import { motion } from "framer-motion";
import { GitCommitHorizontal } from "lucide-react";
import { ExternalLink } from "@/components/ui/ExternalLink";
import type { RepoExtras } from "@/lib/github";
import { monthDay } from "@/lib/format";

/** Language mix as a big ring, the primary language in the middle */
export const LanguageRing = ({ languages }: { languages: RepoExtras["languages"] }) => {
  const r = 84;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const tones = ["hsl(var(--accent-400))", "hsl(0 0% 100% / 0.75)", "hsl(0 0% 100% / 0.4)", "hsl(0 0% 100% / 0.2)"];
  return (
    <div className="flex flex-col md:flex-row items-center justify-center gap-10">
      <svg viewBox="0 0 220 220" className="w-[220px] h-[220px] md:w-[280px] md:h-[280px] -rotate-90">
        <circle cx="110" cy="110" r={r} fill="none" stroke="hsl(0 0% 100% / 0.08)" strokeWidth="18" />
        {languages.slice(0, 4).map((l, i) => {
          const len = l.share * c;
          const el = (
            <motion.circle
              key={l.name}
              cx="110"
              cy="110"
              r={r}
              fill="none"
              stroke={tones[i] ?? tones[3]}
              strokeWidth="18"
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-acc}
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.15 * i }}
            />
          );
          acc += len;
          return el;
        })}
      </svg>
      <ul className="space-y-3 min-w-[180px]">
        {languages.slice(0, 5).map((l, i) => (
          <li key={l.name} className="flex items-center justify-between gap-6">
            <span className="flex items-center gap-3 t-heading text-2xl">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: tones[i] ?? tones[3] }}
                aria-hidden="true"
              />
              {l.name}
            </span>
            <span className="t-figure text-[13px] md:text-sm text-muted">{(l.share * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Commits as a vertical timeline */
export const CommitTimeline = ({ commits }: { commits: RepoExtras["commits"] }) => (
  <ol className="relative max-w-lg mx-auto pl-8">
    <span className="absolute left-[9px] top-2 bottom-2 w-px bg-line" aria-hidden="true" />
    {commits.map((c, i) => (
      <motion.li
        key={c.sha}
        initial={{ opacity: 0, x: -10 }}
        whileInView={{ opacity: 1, x: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, delay: 0.08 * i }}
        className="relative py-3.5"
      >
        <span
          className={`absolute -left-8 top-[1.1rem] h-[19px] w-[19px] rounded-full border-2 ${i === 0 ? "border-emerald-400 bg-night" : "border-line bg-tile"}`}
          aria-hidden="true"
        >
          <GitCommitHorizontal className="w-3 h-3 m-[1.5px] text-muted" />
        </span>
        <ExternalLink href={c.url} className="group block">
          <span className="flex items-baseline justify-between gap-4">
            <span className="t-figure text-[13px] text-emerald-300/90">{c.sha}</span>
            <span className="t-figure text-[13px] text-muted">{monthDay(c.date)}</span>
          </span>
          <span className="block t-body text-snow/85 mt-1 break-words">{c.message}</span>
        </ExternalLink>
      </motion.li>
    ))}
  </ol>
);
