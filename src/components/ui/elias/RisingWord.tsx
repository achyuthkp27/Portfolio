import { useEffect, useRef, useState } from "react";
import { m } from "framer-motion";
import { nameFontReady, reveal, useElias, useIntroStarted, useReduce } from "./shared";

/**
 * Splitting a word into letters drops the font's kerning between them, so each pair's kerning is measured once
 * the font has loaded and given back as a margin; the settled word then matches the unsplit one
 */
const measureKerning = (element: HTMLElement, text: string) => {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return [];
  const style = getComputedStyle(element);
  const shown = style.textTransform === "uppercase" ? text.toUpperCase() : text;
  context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
  const width = (value: string) => context.measureText(value).width;
  return [...shown].map((letter, index) => {
    const next = shown[index + 1];
    return next ? (width(letter + next) - width(letter) - width(next)) / 100 : 0;
  });
};

type RisingWordProps = { text: string; delay: number; from: "below" | "above"; reverse?: boolean };

/** A word set letter by letter: each letter rises (or drops) into place and fades in, with no mask around it */
export const RisingWord = ({ text, delay, from, reverse = false }: RisingWordProps) => {
  const { MOTION } = useElias();
  const [kerning, setKerning] = useState<number[]>([]);
  const wordRef = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const letters = [...text];
  const offset = from === "below" ? "0.32em" : "-0.32em";

  useEffect(() => {
    let active = true;
    nameFontReady().then(() => {
      if (active && wordRef.current) setKerning(measureKerning(wordRef.current, text));
    });
    return () => {
      active = false;
    };
  }, [text]);

  return (
    <span ref={wordRef} aria-hidden className="inline-block whitespace-nowrap">
      {letters.map((letter, index) => {
        const order = reverse ? letters.length - 1 - index : index;
        return (
          <m.span
            key={`${letter}-${index}`}
            className="inline-block"
            style={kerning[index] ? { marginRight: `${kerning[index]}em` } : undefined}
            initial={{ opacity: 0, transform: `translateY(${offset})` }}
            animate={started ? { opacity: 1, transform: "translateY(0em)" } : undefined}
            transition={reveal(reduceMotion, delay + order * MOTION.letterStagger, 1.05)}
          >
            {letter}
          </m.span>
        );
      })}
    </span>
  );
};
