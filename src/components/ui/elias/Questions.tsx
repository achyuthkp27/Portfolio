import { Fragment, useEffect, useState } from "react";
import { m } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { cn, reveal, useElias, useIntroStarted, useOnScreen, useReduce } from "./shared";
import type { EliasQuestions } from "./types";
import { pad2 } from "@/lib/format";

/** Words that light up one after another. Each changes only its own opacity, so nothing masks the text. */
const LitWords = ({ text, from, step }: { text: string; from: number; step: number }) => (
  <>
    {text.split(" ").map((word, index) => (
      <Fragment key={`${word}-${index}`}>
        {index > 0 && " "}
        <span className="ea-lit" style={{ animationDelay: `${from + index * step}s` }}>
          {word}
        </span>
      </Fragment>
    ))}
  </>
);

/**
 * Questions to ask, one at a time in large type, lit word by word, each with a button that asks it. They move on
 * by themselves until the visitor picks one, and wait while hovered, focused or off screen. Under reduced motion
 * the first one rests, and the marks still switch between them.
 */
export const Questions = ({ questions }: { questions: EliasQuestions }) => {
  const { MOTION } = useElias();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const onScreen = useOnScreen();

  const { hold, perWord } = MOTION.questions;
  const { items } = questions;
  const question = items[index];
  const playing = started && onScreen && !reduceMotion && !picked && !hovered && !focused && items.length > 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex((current) => (current + 1) % items.length), hold * 1000);
    return () => window.clearTimeout(timer);
  }, [playing, index, hold, items.length]);

  return (
    <m.section
      aria-label={questions.eyebrow}
      className="ea-pad"
      initial={{ opacity: 0, transform: "translateY(24px)" }}
      animate={started ? { opacity: 1, transform: "translateY(0px)" } : undefined}
      transition={reveal(reduceMotion, MOTION.delays.pad, 1.1)}
      onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <div className="ea-pad-inner">
        <div className="ea-questions-head">
          <p aria-hidden className="ea-questions-eyebrow text-ea-muted">
            {questions.eyebrow}
          </p>
          <div className="ea-questions-marks">
            {items.map((item, position) => (
              <button
                key={item}
                type="button"
                aria-label={`Show question ${position + 1}: ${item}`}
                aria-pressed={position === index}
                className="ea-questions-mark"
                onClick={() => {
                  setPicked(true);
                  setIndex(position);
                }}
              >
                <span aria-hidden>{pad2(position + 1)}</span>
              </button>
            ))}
          </div>
        </div>
        {started && (
          <p key={index} className={cn("ea-question text-ea-ink", !reduceMotion && "ea-question-lit")}>
            <LitWords text={question} from={0.2} step={perWord} />
          </p>
        )}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={`${questions.action}: ${question}`}
          className="ea-ask text-ea-ink"
          onClick={() => {
            setPicked(true);
            questions.onAsk(question);
          }}
        >
          <span aria-hidden className="ea-cta-mark ea-cta-diagonal">
            <ArrowUpRight className="ea-cta-arrow ea-cta-arrow-out" strokeWidth={2} />
            <ArrowUpRight className="ea-cta-arrow ea-cta-arrow-in" strokeWidth={2} />
          </span>
          {questions.action}
        </button>
      </div>
    </m.section>
  );
};
