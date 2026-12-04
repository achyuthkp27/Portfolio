import { Fragment, useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { m } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { Sculpture } from "./Sculpture";
import { reveal, useElias, useIntroStarted, useOnScreen, useReduce } from "./shared";

/**
 * The essays, one at a time, each as its own sculpture. They move on by themselves unless hovered or focused, and
 * a click moves to the next; the arrow opens the essay.
 */
export const FeaturedEssay = () => {
  const { ESSAYS, MOTION } = useElias();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const pointer = useRef({ x: 0, y: 0 });
  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const onScreen = useOnScreen();

  const start = MOTION.delays.essay;
  const essay = ESSAYS[index];
  const following = (index + 1) % ESSAYS.length;
  const playing = started && onScreen && !reduceMotion && !picked && !hovered && !focused && ESSAYS.length > 1;

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex(following), MOTION.essayCycle * 1000);
    return () => window.clearTimeout(timer);
  }, [playing, following, MOTION.essayCycle]);

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointer.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.current.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  };

  return (
    <figure
      className="ea-essay"
      onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <m.button
        type="button"
        aria-label={`Show the next essay: ${ESSAYS[following].title}`}
        className="ea-essay-frame block w-full"
        initial={{ opacity: 0 }}
        animate={started ? { opacity: 1 } : undefined}
        transition={reveal(reduceMotion, start, 1.05)}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          pointer.current.x = 0;
          pointer.current.y = 0;
        }}
        onClick={() => {
          setPicked(true);
          setIndex(following);
        }}
      >
        <Sculpture shape={essay.shape} running={started && onScreen} still={reduceMotion} pointer={pointer} />
      </m.button>

      <m.figcaption
        className="ea-essay-caption flex items-center gap-3"
        initial={{ opacity: 0 }}
        animate={started ? { opacity: 1 } : undefined}
        transition={reveal(reduceMotion, start + 0.45, 0.8)}
      >
        <m.span
          key={essay.title}
          className="flex flex-1 items-center justify-between gap-3"
          initial={reduceMotion ? false : { opacity: 0, transform: "translateY(6px)" }}
          animate={{ opacity: 1, transform: "translateY(0px)" }}
          transition={reveal(reduceMotion, 0, 0.8)}
        >
          <span className="ea-essay-label text-ea-ink text-[15px] font-medium whitespace-nowrap">{essay.label}</span>
          <span className="ea-essay-details text-ea-muted text-[13px] whitespace-nowrap">
            {essay.details.map((detail, position) => (
              <Fragment key={detail}>
                {position > 0 && (
                  <span aria-hidden className="text-ea-accent">
                    {" / "}
                  </span>
                )}
                {detail}
              </Fragment>
            ))}
          </span>
        </m.span>
        <a
          href={essay.href}
          target="_blank"
          rel="noreferrer"
          aria-label={`Read ${essay.title}`}
          className="ea-essay-arrow relative shrink-0 rounded-full after:absolute after:-inset-2"
        >
          {/* An arrow disc that swaps its arrow for a fresh one when the essay is hovered */}
          <span className="ea-cta-mark ea-cta-diagonal">
            <ArrowUpRight aria-hidden className="ea-cta-arrow ea-cta-arrow-out" strokeWidth={2} />
            <ArrowUpRight aria-hidden className="ea-cta-arrow ea-cta-arrow-in" strokeWidth={2} />
          </span>
        </a>
      </m.figcaption>
    </figure>
  );
};
