/** What every part of the Elias hero shares: its context, the reveal timing and the name's font. */

import { createContext, useContext } from "react";
import { useReducedMotion } from "framer-motion";
import type { Transition } from "framer-motion";
import { useMotionOff } from "@/lib/motionPreference";
import type { EliasEssay, EliasMotion, EliasProps, EliasQuestions, EliasSocialLink } from "./types";

// Joins the truthy class names
export const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");

// One long, soft ease-out shared by every reveal, so the pieces feel like one sequence
export const EASE = [0.16, 1, 0.3, 1] as const;

export const DEFAULT_MOTION: EliasMotion = {
  delays: { first: 0, last: 0.15, portrait: 0.3, essay: 0.5, pad: 0.6, intro: 0.7, socials: 1.05 },
  letterStagger: 0.055,
  depth: { portrait: 14, first: 6, last: 9 },
  essayCycle: 6.5,
  questions: { hold: 6.5, perWord: 0.15 },
  spotlight: { radius: 145, readyAfter: 2.1 },
};

// The name is set in Inter at its heaviest weight; it is measured once loaded so a long name never runs off the edge
export const NAME_FONT = "900 100px Inter";

export interface EliasContextValue {
  NAME: { first: string; last: string };
  INTRO: { roles: string[]; headline: string[]; description: string };
  PORTRAIT: EliasProps["portrait"];
  ESSAYS: EliasEssay[];
  QUESTIONS: EliasQuestions | undefined;
  SOCIAL_LINKS: EliasSocialLink[];
  MOTION: EliasMotion;
  REDUCED: boolean | undefined;
}

export const EliasContext = createContext<EliasContextValue | null>(null);

export const useElias = () => {
  const value = useContext(EliasContext);
  if (!value) throw new Error("Elias parts must render inside <Elias>");
  return value;
};

// The visitor's reduced-motion setting or the footer's "Animations off" switch, unless the reducedMotion prop forces it
export const useReduce = () => {
  const { REDUCED } = useElias();
  const system = useReducedMotion();
  const off = useMotionOff();
  return REDUCED ?? (system || off);
};

// Whether the entrance may play: false until the section first comes into view
export const IntroContext = createContext(true);
export const useIntroStarted = () => useContext(IntroContext);

// Whether the section is on screen in a visible tab; the self-running loops (sculpture, questions) hold while it isn't
export const OnScreenContext = createContext(true);
export const useOnScreen = () => useContext(OnScreenContext);

/** One reveal's timing: the shared ease from its delay, or instant under reduced motion */
export const reveal = (reduceMotion: boolean, delay: number, duration = 1): Transition =>
  reduceMotion ? { duration: 0 } : { delay, duration, ease: EASE };

// Resolves once the name's font is ready, or straight away where the Font Loading API is missing
export const nameFontReady = () =>
  typeof document !== "undefined" && document.fonts
    ? document.fonts
        .load(NAME_FONT)
        .catch(() => undefined)
        .then(() => document.fonts.ready)
    : Promise.resolve();
