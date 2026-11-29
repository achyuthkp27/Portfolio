/**
 * Elias: an editorial author hero. A giant name, a cut-out portrait, a hardcover book carousel and a letter to
 * tomorrow that writes itself.
 *
 * Adapted from the Elias block for this site:
 * - It is a section in the page, not a page: no splash, navbar or custom cursor (the site has its own splash,
 *   navigation and cursor, and a fixed splash would cover the screen whenever the section mounted), no second
 *   <main> and no <h1>. The entrance plays once the section scrolls into view.
 * - Text never animates through a mask, clip-path or filter (see CLAUDE.md: they crop glyphs): letters and lines
 *   rise with opacity and transform on themselves. The ink spotlight, which drew text through an SVG filter, is gone.
 * - Themed with the site's tokens (night, snow, graphite, pale, emerald) and fonts (Inter 900 for the name, Inter,
 *   JetBrains Mono, Antonio on the book covers).
 * - Motion comes from framer-motion, which the site already ships; the API is the same as motion/react.
 *
 * Content lives in props (see EliasProps). Nothing here is site content: the caller passes the facts.
 */

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { PointerEvent as ReactPointerEvent, SVGProps } from "react";
import {
  animate,
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import type { MotionStyle, Transition } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

// Joins the truthy class names
const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");

/* ------------------------------ Props ------------------------------ */

export interface EliasBook {
  /** Small label under the book, e.g. "May 2020" */
  label: string;
  /** Title, used for the accessible name */
  title: string;
  /** Short title printed on the spine; defaults to the title */
  spine?: string;
  /** The cover title, broken by hand into lines */
  coverLines: string[];
  /** Topics listed next to the label */
  topics: string[];
  /** Which built-in cover illustration to draw */
  art: "sunrise" | "lamp" | "path" | "days";
  /** Cover paper, cover type and spine colours (any CSS colour, site tokens included) */
  colors: { cover: string; type: string; spine: string };
  /** Eyebrow of the first page */
  chapter: string;
  /** Title on the inside of the cover */
  chapterTitle: string;
  /** Text shown on the first page when the book is open */
  text: string;
  /** Where the arrow under this book goes; defaults to bookCard.href */
  href?: string;
}

export interface EliasLetter {
  /** Small heading on the sheet and accessible name of the letter */
  eyebrow: string;
  /** Greeting line, e.g. "Dear tomorrow," */
  greeting: string;
  /** Label of the stamp that presses when a letter is finished */
  stamp: string;
  /** Word printed in the postmark, above the date */
  postmark: string;
  /** The monogram pressed into the wax seal */
  seal: string;
  /** Caption shown with the sealed envelope */
  sealing: string;
  /** The lines typed out one after another */
  messages: string[];
  /** Word before the letter counter, e.g. "Note" (renders "Note 01 / 03") */
  counter: string;
}

export interface EliasSocialLink {
  label: string;
  /** Opens in a new tab */
  href: string;
}

export interface EliasMotion {
  /** When each part starts revealing, in seconds after the section comes into view */
  delays: { first: number; last: number; portrait: number; book: number; pad: number; intro: number; socials: number };
  /** Gap between one letter of the name rising and the next, in seconds */
  letterStagger: number;
  /** How far each layer drifts as the cursor crosses the section, in px */
  depth: { portrait: number; first: number; last: number };
  /** The self-writing letter, in seconds */
  letter: { perCharacter: number; pauseAfterPunctuation: number; beforeSeal: number; press: number; sealHold: number };
  /** How far the book turns toward the cursor, in degrees */
  bookTilt: number;
  /** How far the cover swings open on hover, in degrees */
  bookOpen: number;
  /** How long each book rests before the next slides in, in seconds */
  bookCycle: number;
  /** The spotlight: radius in px and the delay before it opens, in seconds */
  spotlight: { radius: number; readyAfter: number };
}

type Overrides<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] };

export interface EliasProps {
  /** The section's id, for links to it */
  id?: string;
  /** The two giant name lines: the first in the accent colour, the second in the page's type colour */
  name: { first: string; last: string };
  /** Roles, the hand-broken headline lines and the description under them */
  intro: { roles: string[]; headline: string[]; description: string };
  /** A transparent cut-out portrait, cropped at the bottom; omit to render without one */
  portrait?: { src: string; alt: string; width: number; height: number };
  /** Books shown one at a time in the book card; omit to hide the card */
  books?: EliasBook[];
  /** Link and labels shared by the book card */
  bookCard?: { href: string; open: string; close: string; folio: string };
  /** The self-writing letter; omit to hide it */
  letter?: EliasLetter;
  /** Links at the bottom */
  socialLinks?: EliasSocialLink[];
  /** Overrides for the motion dials */
  motion?: Overrides<EliasMotion>;
  /** Forces reduced motion on or off; by default the visitor's setting is used */
  reducedMotion?: boolean;
  /** Extra classes for the section */
  className?: string;
}

/* ----------------------------- Defaults ----------------------------- */

// One long, soft ease-out shared by every reveal, so the pieces feel like one sequence
const EASE = [0.16, 1, 0.3, 1] as const;

const DEFAULT_MOTION: EliasMotion = {
  delays: { first: 0, last: 0.15, portrait: 0.3, book: 0.5, pad: 0.6, intro: 0.7, socials: 1.05 },
  letterStagger: 0.055,
  depth: { portrait: 14, first: 6, last: 9 },
  letter: { perCharacter: 0.045, pauseAfterPunctuation: 0.36, beforeSeal: 1.4, press: 0.8, sealHold: 4.8 },
  bookTilt: 14,
  bookOpen: 34,
  bookCycle: 3,
  spotlight: { radius: 145, readyAfter: 2.1 },
};

// The name is set in Inter at its heaviest weight; it is measured once loaded so a long name never runs off the edge
const NAME_FONT = "900 100px Inter";

// The cursor's depth effect runs with a mouse or trackpad only
const FINE_POINTER = "(hover: hover) and (pointer: fine)";
// The wide composition, where the layers line up exactly and the spotlight runs
const COMPOSITION = "(min-width: 1024px) and (min-aspect-ratio: 5/4)";

interface EliasContextValue {
  NAME: { first: string; last: string };
  INTRO: { roles: string[]; headline: string[]; description: string };
  PORTRAIT: EliasProps["portrait"];
  BOOKS: EliasBook[];
  BOOK_CARD: { href: string; open: string; close: string; folio: string };
  LETTER: EliasLetter | undefined;
  SOCIAL_LINKS: EliasSocialLink[];
  MOTION: EliasMotion;
  REDUCED: boolean | undefined;
}

const EliasContext = createContext<EliasContextValue | null>(null);

const useElias = () => {
  const value = useContext(EliasContext);
  if (!value) throw new Error("Elias parts must render inside <Elias>");
  return value;
};

// The visitor's reduced-motion setting, unless the reducedMotion prop forces it
const useReduce = () => {
  const { REDUCED } = useElias();
  const system = useReducedMotion();
  return REDUCED ?? system ?? false;
};

/* ----------------------------- Parts ----------------------------- */

// Whether the entrance may play: false until the section first comes into view
const IntroContext = createContext(true);
const useIntroStarted = () => useContext(IntroContext);

// Whether the section is on screen in a visible tab; the self-running loops (letter, books) hold while it isn't
const OnScreenContext = createContext(true);
const useOnScreen = () => useContext(OnScreenContext);

// Whether a media query matches, kept in sync as the window or device changes; false on the server
const useMediaQuery = (query: string) => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
};

/** One reveal's timing: the shared ease from its delay, or instant under reduced motion */
const reveal = (reduceMotion: boolean, delay: number, duration = 1): Transition =>
  reduceMotion ? { duration: 0 } : { delay, duration, ease: EASE };

// Resolves once the name's font is ready, or straight away where the Font Loading API is missing
const nameFontReady = () =>
  typeof document !== "undefined" && document.fonts
    ? document.fonts
        .load(NAME_FONT)
        .catch(() => undefined)
        .then(() => document.fonts.ready)
    : Promise.resolve();

/* --------------------------- Cover art --------------------------- */

// The covers' pastel illustrations, as the Elias block draws them

// A calendar of small days in sky blue, one day marked in coral
const CoverDays = (props: SVGProps<SVGSVGElement>) => {
  const days = Array.from({ length: 20 }, (_, index) => ({
    x: 20 + (index % 5) * 15,
    y: 84 + Math.floor(index / 5) * 11,
    marked: index === 12,
  }));
  return (
    <svg viewBox="0 0 100 139" preserveAspectRatio="xMidYMid slice" aria-hidden {...props}>
      <rect width="100" height="139" fill="#d3e6f1" />
      {days.map((day) => (
        <circle
          key={`${day.x}-${day.y}`}
          cx={day.x}
          cy={day.y}
          r={day.marked ? 5 : 3.4}
          fill={day.marked ? "#ff9f80" : "#a3c8de"}
        />
      ))}
    </svg>
  );
};

// A stack of books under the warm round glow of a desk lamp, in sage
const CoverLamp = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 100 139" preserveAspectRatio="xMidYMid slice" aria-hidden {...props}>
    <rect width="100" height="139" fill="#d3e3d2" />
    <circle cx="70" cy="86" r="30" fill="#e6efdf" />
    <circle cx="70" cy="86" r="14" fill="#f6efd9" />
    <rect x="12" y="112" width="56" height="10" rx="1.5" fill="#8fb59a" />
    <rect x="18" y="102" width="46" height="10" rx="1.5" fill="#a9c8b1" />
    <rect x="14" y="92" width="40" height="10" rx="1.5" fill="#f2e9d6" />
    <rect x="0" y="122" width="100" height="17" fill="#bcd4bd" />
  </svg>
);

// A winding walking path with footsteps along it and a pale moon, in lavender
const CoverPath = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 100 139" preserveAspectRatio="xMidYMid slice" aria-hidden {...props}>
    <rect width="100" height="139" fill="#e2daf0" />
    <circle cx="84" cy="30" r="7" fill="#f6f1fb" />
    <path
      d="M92 139c-10-14-34-14-30-28s24-12 14-26-46-6-50-18"
      fill="none"
      stroke="#b4a6d8"
      strokeWidth="8"
      strokeLinecap="round"
    />
    <g fill="#f6f1fb">
      <circle cx="79" cy="128" r="1.6" />
      <circle cx="65" cy="116" r="1.6" />
      <circle cx="73" cy="100" r="1.6" />
      <circle cx="60" cy="88" r="1.6" />
      <circle cx="42" cy="82" r="1.6" />
    </g>
  </svg>
);

// A soft peach sun rising over a ruled horizon
const CoverSunrise = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 100 139" preserveAspectRatio="xMidYMid slice" aria-hidden {...props}>
    <rect width="100" height="139" fill="#f8dccb" />
    <circle cx="50" cy="96" r="38" fill="#fbe7da" />
    <path d="M20 96a30 30 0 0 1 60 0Z" fill="#ff9f80" />
    <rect y="96" width="100" height="43" fill="#f3c7ae" />
    <rect x="14" y="104" width="72" height="2.4" rx="1.2" fill="#eab295" />
    <rect x="24" y="112" width="52" height="2.4" rx="1.2" fill="#eab295" />
    <rect x="34" y="120" width="32" height="2.4" rx="1.2" fill="#eab295" />
  </svg>
);

const COVER_ART = { sunrise: CoverSunrise, lamp: CoverLamp, path: CoverPath, days: CoverDays };

/* ------------------------------ Name ------------------------------ */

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
const RisingWord = ({ text, delay, from, reverse = false }: RisingWordProps) => {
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

/* ------------------------------ Intro ------------------------------ */

// Each line rises a little as it fades in, like a line being written onto the page
const WRITTEN = {
  hidden: { opacity: 0, transform: "translateY(0.45em)" },
  shown: { opacity: 1, transform: "translateY(0em)" },
};

const AuthorIntro = () => {
  const { INTRO, MOTION } = useElias();
  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const start = MOTION.delays.intro;

  return (
    <div className="ea-intro">
      <m.p
        className="ea-intro-roles text-ea-ink font-medium uppercase"
        initial={WRITTEN.hidden}
        animate={started ? WRITTEN.shown : undefined}
        transition={reveal(reduceMotion, start, 0.9)}
      >
        {INTRO.roles.map((role, index) => (
          <Fragment key={role}>
            {index > 0 && (
              <span aria-hidden className="text-ea-accent">
                /
              </span>
            )}
            <span>{role}</span>
          </Fragment>
        ))}
      </m.p>

      <p className="ea-intro-headline text-ea-ink font-medium">
        {INTRO.headline.map((line, index) => (
          <m.span
            key={line}
            className="block"
            initial={WRITTEN.hidden}
            animate={started ? WRITTEN.shown : undefined}
            transition={reveal(reduceMotion, start + 0.1 + index * 0.09, 1)}
          >
            {line}
          </m.span>
        ))}
      </p>

      {/* The rule is drawn left to right once the heading has landed */}
      <m.hr
        className="ea-intro-rule bg-ea-accent origin-left border-0"
        initial={{ transform: "scaleX(0)" }}
        animate={started ? { transform: "scaleX(1)" } : undefined}
        transition={reveal(reduceMotion, start + 0.45, 0.9)}
      />

      <m.p
        className="ea-intro-description text-ea-muted font-light"
        initial={{ opacity: 0, transform: "translateY(10px)" }}
        animate={started ? { opacity: 1, transform: "translateY(0px)" } : undefined}
        transition={reveal(reduceMotion, start + 0.55, 0.9)}
      >
        {INTRO.description}
      </m.p>
    </div>
  );
};

/* ------------------------------ Links ------------------------------ */

const SocialLinks = () => {
  const { MOTION, SOCIAL_LINKS } = useElias();
  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const enter = (step: number) => reveal(reduceMotion, MOTION.delays.socials + step * 0.07, 0.8);

  if (SOCIAL_LINKS.length === 0) return null;

  return (
    <ul
      aria-label="Elsewhere"
      className="ea-socials text-ea-ink flex flex-wrap items-center gap-2.5 text-[14px] lg:gap-2 lg:text-[13px]"
    >
      {SOCIAL_LINKS.map((link, index) => (
        <Fragment key={link.label}>
          {index > 0 && (
            <m.li
              aria-hidden
              className="text-ea-accent"
              initial={{ opacity: 0 }}
              animate={started ? { opacity: 1 } : undefined}
              transition={enter(index * 2 - 1)}
            >
              /
            </m.li>
          )}
          <m.li
            initial={{ opacity: 0, transform: "translateY(8px)" }}
            animate={started ? { opacity: 1, transform: "translateY(0px)" } : undefined}
            transition={enter(index * 2)}
          >
            <a href={link.href} target="_blank" rel="noreferrer" className="ea-link inline-flex min-h-11 items-center">
              {link.label}
            </a>
          </m.li>
        </Fragment>
      ))}
    </ul>
  );
};

/* ------------------------------ Letter ------------------------------ */

type Stage = "typing" | "pressing" | "sealing";

// Tomorrow's date as the postmark shows it, read when the envelope is drawn
const tomorrowLabel = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The envelope from the back, built in code, and the sealing in four beats: the letter slides down into the
 * pocket, the flap swings shut over it, the wax seal is pressed, and the postmark is stamped on the bottom fold
 */
const Envelope = ({ date }: { date: string }) => {
  const { LETTER } = useElias();
  const reduceMotion = useReduce();
  const timing = (delay: number, duration: number) =>
    reduceMotion ? { duration: 0 } : { delay, duration, ease: EASE };

  return (
    <span aria-hidden className="ea-envelope">
      <m.span
        className="ea-envelope-letter"
        initial={{ transform: "translateY(-78%)" }}
        animate={{ transform: "translateY(6%)" }}
        transition={timing(0.2, 1.05)}
      />
      <span className="ea-envelope-side ea-envelope-left" />
      <span className="ea-envelope-side ea-envelope-right" />
      <span className="ea-envelope-bottom" />
      <m.span
        className="ea-envelope-flap"
        initial={{ transform: "rotateX(180deg)", opacity: 0 }}
        animate={{ transform: "rotateX(0deg)", opacity: 1 }}
        transition={timing(1.2, 0.95)}
      >
        <span className="ea-envelope-flap-shape" />
      </m.span>
      <m.span
        className="ea-wax-seal font-ea-display"
        initial={{ transform: "scale(2.2)", opacity: 0 }}
        animate={{ transform: "scale(1)", opacity: 1 }}
        transition={timing(2.25, 0.55)}
      >
        {LETTER?.seal}
      </m.span>
      <m.span
        className="ea-postmark"
        initial={{ transform: "scale(1.7) rotate(-34deg)", opacity: 0 }}
        animate={{ transform: "scale(1) rotate(-12deg)", opacity: 1 }}
        transition={timing(2.75, 0.55)}
      >
        <span>{LETTER?.postmark}</span>
        <span className="ea-postmark-date">{date}</span>
      </m.span>
    </span>
  );
};

/**
 * A letter to tomorrow that writes itself: each line is typed onto the sheet, the stamp presses once it is
 * finished, and the letter is sealed into an envelope and postmarked; then a fresh sheet arrives with the next
 * line. Under reduced motion the first letter simply rests, written.
 */
const TomorrowLetter = ({ letter }: { letter: EliasLetter }) => {
  const { MOTION } = useElias();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(0);
  const [stage, setStage] = useState<Stage>("typing");
  const waitedRef = useRef({ step: "", ms: 0 });
  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const onScreen = useOnScreen();

  const timing = MOTION.letter;
  const message = letter.messages[index];
  const shown = reduceMotion ? message : message.slice(0, typed);
  const finished = shown.length === message.length;
  const swap = reduceMotion ? { duration: 0 } : { duration: 0.75, ease: EASE };

  /**
   * One step of the loop at a time: the next character, the press, the sealing, then the next letter. Off screen
   * or in a hidden tab it holds, and waitedRef keeps how long the step had waited so it picks up with the rest
   */
  useEffect(() => {
    if (!started || reduceMotion || !onScreen) return;

    let delay: number;
    let step: () => void;

    if (stage === "typing" && typed < message.length) {
      const previous = message[typed - 1] ?? "";
      delay = timing.perCharacter + (/[,.]/.test(previous) ? timing.pauseAfterPunctuation : 0);
      step = () => setTyped((count) => count + 1);
    } else if (stage === "typing") {
      delay = timing.beforeSeal;
      step = () => setStage("pressing");
    } else if (stage === "pressing") {
      delay = timing.press;
      step = () => setStage("sealing");
    } else {
      delay = timing.sealHold;
      step = () => {
        setIndex((current) => (current + 1) % letter.messages.length);
        setTyped(0);
        setStage("typing");
      };
    }

    const key = `${index}:${stage}:${typed}`;
    const waited = waitedRef.current.step === key ? waitedRef.current.ms : 0;
    const begun = performance.now() - waited;
    const timer = window.setTimeout(step, Math.max(0, delay * 1000 - waited));

    return () => {
      waitedRef.current = { step: key, ms: performance.now() - begun };
      window.clearTimeout(timer);
    };
  }, [started, reduceMotion, onScreen, index, stage, typed, message, timing, letter.messages.length]);

  return (
    <m.section
      aria-label={letter.eyebrow}
      className="ea-pad"
      initial={{ opacity: 0, transform: "translateY(24px)" }}
      animate={started ? { opacity: 1, transform: "translateY(0px)" } : undefined}
      transition={reveal(reduceMotion, MOTION.delays.pad, 1.1)}
    >
      {/* Screen readers get every line once, as text, instead of every typed character */}
      <div className="sr-only">
        <p>{letter.greeting}</p>
        {letter.messages.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>

      <div aria-hidden className="ea-pad-inner">
        <AnimatePresence mode="wait" initial={false}>
          {stage !== "sealing" ? (
            <m.div
              key={`sheet-${index}`}
              className="ea-letter-sheet"
              initial={{ opacity: 0, transform: "translateY(28px) rotate(-1.4deg)" }}
              animate={{ opacity: 1, transform: "translateY(0px) rotate(-1.4deg)" }}
              exit={{ opacity: 0, transform: "translateY(40px) scale(0.94) rotate(-1.4deg)" }}
              transition={swap}
            >
              <p className="ea-letter-eyebrow">{letter.eyebrow}</p>
              <span className={cn("ea-letter-stamp", finished && "is-ready", stage === "pressing" && "is-pressed")}>
                {letter.stamp}
              </span>
              <p className="ea-letter-greeting">{letter.greeting}</p>
              <p className="ea-letter-field ea-letter-read">
                {shown}
                {stage === "typing" && !reduceMotion && <span className="ea-letter-caret" />}
              </p>
              <p className="ea-letter-meta">
                {letter.counter} {pad(index + 1)} / {pad(letter.messages.length)}
              </p>
            </m.div>
          ) : (
            <m.div
              key={`envelope-${index}`}
              className="ea-letter-envelope-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, x: "70%", rotate: 8 }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.9, ease: [0.6, 0, 0.35, 1] }}
            >
              <p className="ea-letter-eyebrow">
                {letter.sealing} · {tomorrowLabel()}
              </p>
              <Envelope date={tomorrowLabel()} />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </m.section>
  );
};

/* ------------------------------ Books ------------------------------ */

const TURN_SPRING = { stiffness: 160, damping: 20, mass: 0.7 };
// Opening is slower and heavier than the hover turn, like a real cover swinging over
const OPEN_SPRING = { stiffness: 90, damping: 17, mass: 0.9 };
// How the book rests: turned a little so its spine shows, tipped back slightly as if standing on a shelf
const REST = { rotateY: -24, rotateX: 6 };

/**
 * The books, one at a time, each built in code as a hardcover: cover, spine, page edges and back. It turns
 * toward a mouse and its cover lifts on hover. A click opens it where it stands: it faces the reader, the cover
 * swings over and the first page shows its opening. A second click closes it, and the next book slides in.
 */
const FeaturedBook = () => {
  const { BOOK_CARD, BOOKS, MOTION, NAME } = useElias();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  // Set once the first swap happens: from then on a book arrives by sliding in, without the entrance
  const [cycled, setCycled] = useState(false);
  // While the pointer is over the card the slideshow holds on the current book
  const [hovered, setHovered] = useState(false);
  const swapRef = useRef<number | null>(null);
  const shownRef = useRef<{ index: number; ms: number } | null>(null);

  const reduceMotion = useReduce();
  const started = useIntroStarted();
  const onScreen = useOnScreen();
  const finePointer = useMediaQuery(FINE_POINTER);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const peek = useMotionValue(0);
  const openness = useMotionValue(0);
  const springX = useSpring(pointerX, TURN_SPRING);
  const springY = useSpring(pointerY, TURN_SPRING);
  const springPeek = useSpring(peek, TURN_SPRING);
  const springOpen = useSpring(openness, OPEN_SPRING);

  // Closed, the book rests at an angle and follows the cursor; open, it faces forward with only a slight sway
  const rotateY = useTransform(
    [springX, springOpen],
    ([x, o]: number[]) => (REST.rotateY + x * MOTION.bookTilt) * (1 - o) + x * 3 * o,
  );
  const rotateX = useTransform(
    [springY, springOpen],
    ([y, o]: number[]) => (REST.rotateX - y * MOTION.bookTilt * 0.5) * (1 - o) - y * 2 * o,
  );
  // Slides over by half its width as it opens, so the two-page spread sits centred in the card
  const shiftX = useTransform(springOpen, (value) => `${value * 50}%`);
  const scale = useTransform(springOpen, (value) => 1 + value * 0.2);
  const shadowScale = useTransform(springOpen, (value) => 1 + value * 1.1);
  const coverRotate = useTransform(
    [springPeek, springOpen],
    ([p, o]: number[]) => -Math.max(p * MOTION.bookOpen, o * 178),
  );

  const turnActive = finePointer && !reduceMotion;
  const { delays } = MOTION;
  const book = BOOKS[index];
  const CoverArt = COVER_ART[book.art];
  const href = book.href ?? BOOK_CARD.href;
  const external = /^https?:/.test(href);

  // The cover's colours, handed to the book's CSS so one set of styles draws every cover
  const coverStyle = {
    rotateY,
    rotateX,
    x: shiftX,
    scale,
    "--ea-cover": book.colors.cover,
    "--ea-cover-type": book.colors.type,
    "--ea-spine": book.colors.spine,
  } as MotionStyle;

  const closeBook = useCallback(() => {
    setOpen(false);
    openness.set(0);
  }, [openness]);

  // Escape closes the open book without moving on
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeBook();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, closeBook]);

  // The pending swap is cancelled if the card goes away
  useEffect(
    () => () => {
      if (swapRef.current) window.clearTimeout(swapRef.current);
    },
    [],
  );

  // Closed: opens the book. Open: closes it, and once the cover has shut the next book takes its place
  const handleClick = () => {
    peek.set(0);
    if (!open) {
      setOpen(true);
      if (reduceMotion) springOpen.jump(1);
      openness.set(1);
      return;
    }
    closeBook();
    if (reduceMotion) springOpen.jump(0);
    swapRef.current = window.setTimeout(
      () => {
        setCycled(true);
        setIndex((current) => (current + 1) % BOOKS.length);
      },
      reduceMotion ? 0 : 650,
    );
  };

  /**
   * The books slide on by themselves, one every few seconds, unless the card is hovered or a book is open. Off
   * screen or in a hidden tab the wait holds, and shownRef keeps how long the book had been shown
   */
  useEffect(() => {
    if (!started || hovered || open || reduceMotion || !onScreen || BOOKS.length < 2) return;
    const shown = shownRef.current?.index === index ? shownRef.current.ms : 0;
    const begun = performance.now() - shown;
    const timer = window.setTimeout(
      () => {
        setCycled(true);
        setIndex((current) => (current + 1) % BOOKS.length);
      },
      Math.max(0, MOTION.bookCycle * 1000 - shown),
    );
    return () => {
      shownRef.current = { index, ms: performance.now() - begun };
      window.clearTimeout(timer);
    };
  }, [started, hovered, open, reduceMotion, onScreen, index, BOOKS.length, MOTION.bookCycle]);

  // A hover or an open book starts the next wait from the beginning
  useEffect(() => {
    shownRef.current = null;
  }, [hovered, open]);

  const handlePointerEnter = () => {
    setHovered(true);
    if (turnActive && !open) peek.set(1);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!turnActive) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - rect.left) / rect.width) * 2 - 1);
    pointerY.set(((event.clientY - rect.top) / rect.height) * 2 - 1);
  };

  const handlePointerLeave = () => {
    setHovered(false);
    pointerX.set(0);
    pointerY.set(0);
    peek.set(0);
  };

  return (
    <figure className="ea-book">
      <m.button
        type="button"
        aria-expanded={open}
        aria-label={`${open ? BOOK_CARD.close : BOOK_CARD.open}: ${book.title}`}
        className="ea-book-frame block w-full overflow-hidden"
        initial={{ opacity: 0, transform: "translateY(18px)" }}
        animate={started ? { opacity: 1, transform: "translateY(0px)" } : undefined}
        transition={reveal(reduceMotion, delays.book, 1.05)}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        <span aria-hidden className="ea-book-stage">
          <m.span className="ea-book-shadow" style={{ scaleX: shadowScale }} />
          {/* A carousel: the book glides out to the left while the next glides in from the right */}
          <AnimatePresence initial={false}>
            <m.span
              key={index}
              className="ea-book-slot"
              initial={{ transform: "translateX(100%)" }}
              animate={{ transform: "translateX(0%)" }}
              exit={{ transform: "translateX(-100%)" }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.9, ease: [0.65, 0, 0.35, 1] }}
            >
              <m.span
                className="ea-book-3d"
                style={coverStyle}
                initial={cycled ? false : { y: "18%", opacity: 0 }}
                animate={started ? { y: "0%", opacity: 1 } : undefined}
                transition={reveal(reduceMotion, delays.book + 0.35, 1.1)}
              >
                <span className="ea-book-back" />
                <span className="ea-book-edge" />
                <span className="ea-book-spine">
                  <span>{book.spine ?? book.title}</span>
                </span>
                <span className="ea-book-page">
                  <span className="ea-book-page-text">{book.text}</span>
                  <span className="ea-book-folio">{BOOK_CARD.folio}</span>
                </span>
                {/* The hinge holds the cover at the book's front face; the cover inside it swings over */}
                <span className="ea-book-hinge">
                  <m.span className="ea-book-cover" style={{ rotateY: coverRotate }}>
                    <span className="ea-book-cover-front">
                      <CoverArt className="ea-book-art" />
                      <span className="ea-book-title">
                        {book.coverLines.map((line) => (
                          <span key={line} className="block">
                            {line}
                          </span>
                        ))}
                      </span>
                      <span className="ea-book-byline">
                        <span>{`${NAME.first} ${NAME.last}`.trim()}</span>
                      </span>
                    </span>
                    {/* The inside of the cover, facing the reader once it has swung over */}
                    <span className="ea-book-cover-inside">
                      <span className="ea-book-page-chapter">{book.chapter}</span>
                      <span className="ea-book-inside-title">{book.chapterTitle}</span>
                    </span>
                  </m.span>
                </span>
              </m.span>
            </m.span>
          </AnimatePresence>
        </span>
      </m.button>
      <p className="sr-only" aria-live="polite">
        {open ? `${book.title}. ${book.chapter}: ${book.chapterTitle}. ${book.text}` : ""}
      </p>

      <figcaption className="ea-book-caption flex items-center gap-3">
        <m.span
          className="ea-book-label text-ea-ink mr-auto text-[15px] font-medium whitespace-nowrap"
          initial={{ opacity: 0, transform: "translateX(-12px)" }}
          animate={started ? { opacity: 1, transform: "translateX(0px)" } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.45, 0.8)}
        >
          <m.span
            key={index}
            className="block"
            initial={{ opacity: 0, transform: "translateY(6px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
          >
            {book.label}
          </m.span>
        </m.span>
        <m.span
          className="ea-book-topics text-ea-muted text-[13px] whitespace-nowrap"
          initial={{ opacity: 0 }}
          animate={started ? { opacity: 1 } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.6, 0.8)}
        >
          <m.span
            key={index}
            className="block"
            initial={{ opacity: 0, transform: "translateY(6px)" }}
            animate={{ opacity: 1, transform: "translateY(0px)" }}
          >
            {book.topics.map((topic, position) => (
              <Fragment key={topic}>
                {position > 0 && (
                  <span aria-hidden className="text-ea-accent">
                    {" / "}
                  </span>
                )}
                {topic}
              </Fragment>
            ))}
          </m.span>
        </m.span>
        <m.a
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noreferrer" : undefined}
          aria-label={`Read ${book.title}`}
          className="ea-book-arrow relative shrink-0 rounded-full after:absolute after:-inset-2"
          initial={{ transform: "scale(0) rotate(-90deg)" }}
          animate={started ? { transform: "scale(1) rotate(0deg)" } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.7, 0.7)}
        >
          {/* An arrow disc that swaps its arrow for a fresh one when the book is hovered */}
          <span className="ea-cta-mark ea-cta-diagonal">
            <ArrowUpRight aria-hidden className="ea-cta-arrow ea-cta-arrow-out" strokeWidth={2} />
            <ArrowUpRight aria-hidden className="ea-cta-arrow ea-cta-arrow-in" strokeWidth={2} />
          </span>
        </m.a>
      </figcaption>
    </figure>
  );
};

/* ------------------------------ Section ------------------------------ */

// Slow and heavy, so the layers ease after the cursor instead of tracking it
const DEPTH_SPRING = { stiffness: 50, damping: 18, mass: 0.9 };

// Quick but soft, so the spotlight glides with the cursor rather than snapping to it
const SPOT_SPRING = { stiffness: 380, damping: 36, mass: 0.6 };

/**
 * The spotlight's filters, applied in CSS by id. ea-ink-duotone maps the portrait's brightness from ink through a
 * warm dark grey (so the coat keeps its texture) and the accent to the page colour. ea-ink-outline keeps only a
 * 2px band inside each letter's silhouette; built from the silhouette rather than a stroke, so the overlapping
 * shapes inside a letter of a variable font never draw extra lines.
 */
const InkFilters = () => (
  <svg width="0" height="0" aria-hidden focusable="false" className="absolute">
    <filter id="ea-ink-duotone" colorInterpolationFilters="sRGB">
      <feColorMatrix
        type="matrix"
        values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"
      />
      {/* Ink, a warm dark grey, the site's emerald (accent-500), then the page */}
      <feComponentTransfer>
        <feFuncR type="table" tableValues="0.090 0.25 0.062 0.965" />
        <feFuncG type="table" tableValues="0.078 0.215 0.718 0.957" />
        <feFuncB type="table" tableValues="0.071 0.195 0.498 0.941" />
      </feComponentTransfer>
    </filter>
    <filter id="ea-ink-outline">
      <feMorphology in="SourceAlpha" operator="erode" radius="2" result="inside" />
      <feComposite in="SourceGraphic" in2="inside" operator="out" />
    </filter>
  </svg>
);

/**
 * Painted back to front: the giant name, the book and the letter, then the portrait. With a mouse, the portrait
 * and the name drift apart a little for depth, and a spotlight follows the cursor: inside it the name turns to
 * outlined type and the portrait to an ink-and-emerald duotone, like a light passed over a printer's proof.
 */
const AuthorSection = ({ id, className }: { id?: string; className?: string }) => {
  const { BOOKS, LETTER, MOTION, NAME, PORTRAIT } = useElias();
  const [inView, setInView] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [spotReady, setSpotReady] = useState(false);
  // How wide each name line is per pixel of font size, so a longer name is set smaller instead of running off
  const [nameEm, setNameEm] = useState<{ first: number; last: number } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const spotOpenRef = useRef(false);
  const headingId = useId();

  const reduceMotion = useReduce();
  const finePointer = useMediaQuery(FINE_POINTER);
  const composition = useMediaQuery(COMPOSITION);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const depthX = useSpring(pointerX, DEPTH_SPRING);
  const depthY = useSpring(pointerY, DEPTH_SPRING);
  const firstX = useTransform(depthX, (value) => value * -MOTION.depth.first);
  const firstY = useTransform(depthY, (value) => value * -MOTION.depth.first * 0.4);
  const lastX = useTransform(depthX, (value) => value * -MOTION.depth.last);
  const lastY = useTransform(depthY, (value) => value * -MOTION.depth.last * 0.3);
  // The portrait moves sideways only, so its cut-off bottom edge never lifts off the section's bottom edge
  const portraitX = useTransform(depthX, (value) => value * MOTION.depth.portrait);

  // The spotlight's centre and radius, in px within the composition, handed to the CSS masks as variables
  const spotX = useMotionValue(0);
  const spotY = useMotionValue(0);
  const spotRadius = useMotionValue(0);
  const spotCentreX = useSpring(spotX, SPOT_SPRING);
  const spotCentreY = useSpring(spotY, SPOT_SPRING);
  const spotXVar = useMotionTemplate`${spotCentreX}px`;
  const spotYVar = useMotionTemplate`${spotCentreY}px`;
  const spotRadiusVar = useMotionTemplate`${spotRadius}px`;

  const { delays, spotlight } = MOTION;
  const depthActive = finePointer && !reduceMotion;
  // The entrance plays once the section is in view, or at once under reduced motion
  const started = inView || reduceMotion;
  const spotActive = depthActive && composition && spotReady;

  // In view once a fifth of it shows; on screen whenever any of it shows in a visible tab
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    let visible = true;
    const update = () => setOnScreen(visible && !document.hidden);
    const entrance = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          entrance.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    const presence = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    entrance.observe(section);
    presence.observe(section);
    document.addEventListener("visibilitychange", update);
    return () => {
      entrance.disconnect();
      presence.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // The spotlight waits until the entrance has mostly played
  useEffect(() => {
    if (!started) return;
    const timer = window.setTimeout(() => setSpotReady(true), spotlight.readyAfter * 1000);
    return () => window.clearTimeout(timer);
  }, [started, spotlight.readyAfter]);

  useEffect(() => {
    let active = true;
    nameFontReady().then(() => {
      const context = document.createElement("canvas").getContext("2d");
      if (!active || !context) return;
      context.font = NAME_FONT;
      // Uppercase, with the lines' 0.02em letter-spacing (2px at 100px)
      const em = (text: string) => {
        const upper = text.toUpperCase();
        return (context.measureText(upper).width + upper.length * 2) / 100;
      };
      setNameEm({ first: em(NAME.first), last: em(NAME.last) });
    });
    return () => {
      active = false;
    };
  }, [NAME.first, NAME.last]);

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!depthActive) return;
    pointerX.set((event.clientX / window.innerWidth) * 2 - 1);
    pointerY.set((event.clientY / window.innerHeight) * 2 - 1);

    if (!spotActive || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (!spotOpenRef.current) {
      spotOpenRef.current = true;
      // Fully closed, it is placed under the cursor first so it opens there instead of gliding over
      if (spotRadius.get() < 1) {
        spotCentreX.jump(x);
        spotCentreY.jump(y);
      }
      animate(spotRadius, spotlight.radius, { duration: 0.6, ease: EASE });
    }
    spotX.set(x);
    spotY.set(y);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
    spotOpenRef.current = false;
    animate(spotRadius, 0, { duration: 0.45, ease: EASE });
  };

  // Read by the composition's CSS: the spotlight, the name's measured widths, the portrait's proportion and
  // whether a book sits beside the name
  const canvasStyle = {
    "--ea-spot-x": spotXVar,
    "--ea-spot-y": spotYVar,
    "--ea-spot-r": spotRadiusVar,
    ...(nameEm && { "--ea-first-em": nameEm.first, "--ea-last-em": nameEm.last }),
    ...(PORTRAIT && { "--ea-coat": PORTRAIT.width / PORTRAIT.height }),
    "--ea-has-book": BOOKS.length > 0 ? 1 : 0,
  } as MotionStyle;

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-labelledby={headingId}
      data-slot="elias"
      data-reveal-skip
      // Its links and the letter sit on the bottom edge, so the site's bottom glass steps aside here
      data-glass-off
      className={cn("ea-hero bg-ea-page text-ea-ink font-ea-sans relative", className)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <InkFilters />
      <IntroContext.Provider value={started}>
        <div className="ea-wrap ea-stage">
          <m.div ref={canvasRef} className={cn("ea-canvas", spotActive && "ea-spot-on")} style={canvasStyle}>
            <div className="ea-figure">
              <div className="ea-layer ea-layer-name ea-layer-base">
                <h2 id={headingId} className="ea-name font-ea-display font-black uppercase">
                  <span className="sr-only">{`${NAME.first} ${NAME.last}`}</span>
                  {/* The first line rises letter by letter; the second drops in, right to left */}
                  <m.span className="ea-name-first text-ea-accent" style={{ x: firstX, y: firstY }}>
                    <RisingWord text={NAME.first} delay={delays.first} from="below" />
                  </m.span>
                  <m.span className="ea-name-last text-ea-ink" style={{ x: lastX, y: lastY }}>
                    <RisingWord text={NAME.last} delay={delays.last} from="above" reverse />
                  </m.span>
                </h2>
              </div>

              {/* The spotlight's outlined twin of the name, on exactly the same pixels */}
              {spotActive && (
                <div aria-hidden className="ea-layer ea-layer-name ea-layer-ink">
                  <div className="ea-name font-ea-display font-black uppercase">
                    <m.span className="ea-name-first ea-ink-first" style={{ x: firstX, y: firstY }}>
                      {NAME.first}
                    </m.span>
                    <m.span className="ea-name-last ea-ink-last" style={{ x: lastX, y: lastY }}>
                      {NAME.last}
                    </m.span>
                  </div>
                </div>
              )}

              <div className="ea-layer ea-layer-portrait ea-layer-base">
                {/* An image, not text: it may be revealed from its bottom edge upward */}
                {PORTRAIT && (
                  <m.img
                    src={PORTRAIT.src}
                    alt={PORTRAIT.alt}
                    width={PORTRAIT.width}
                    height={PORTRAIT.height}
                    loading="lazy"
                    decoding="async"
                    className="ea-portrait origin-bottom"
                    style={{ x: portraitX }}
                    initial={{ clipPath: "inset(100% 0% 0% 0%)", scale: 1.06 }}
                    animate={started ? { clipPath: "inset(0% 0% 0% 0%)", scale: 1 } : undefined}
                    transition={reveal(reduceMotion, delays.portrait, 1.3)}
                  />
                )}
              </div>

              {/* The spotlight's duotone twin of the portrait */}
              {spotActive && PORTRAIT && (
                <div aria-hidden className="ea-layer ea-layer-portrait ea-layer-ink">
                  <m.img
                    src={PORTRAIT.src}
                    alt=""
                    width={PORTRAIT.width}
                    height={PORTRAIT.height}
                    decoding="async"
                    className="ea-portrait ea-ink-portrait"
                    style={{ x: portraitX }}
                  />
                </div>
              )}
            </div>

            <AuthorIntro />
            <OnScreenContext.Provider value={onScreen}>
              {LETTER && LETTER.messages.length > 0 && <TomorrowLetter letter={LETTER} />}
              {BOOKS.length > 0 && <FeaturedBook />}
            </OnScreenContext.Provider>
            <SocialLinks />
          </m.div>
        </div>
      </IntroContext.Provider>
    </section>
  );
};

/* ----------------------------- Styles ----------------------------- */

const BLOCK_CSS = `
/* The block's tokens: the Elias palette and faces, with the site's emerald (accent-500) as the accent */
[data-slot='elias'] {
  --color-ea-page: #f6f4f0;
  --color-ea-accent: hsl(var(--accent-500));
  --color-ea-ink: #171412;
  --color-ea-muted: #77716e;
  --color-ea-paper: #efe9df;
  /* The letter and the books' pages */
  --color-ea-sheet: #fbf9f5;
  --color-ea-sheet-ink: #171412;
  --color-ea-sheet-muted: #77716e;
  --color-ea-sheet-accent: hsl(var(--accent-500));

  --font-ea-display: 'Inter', var(--font-body);
  --font-ea-sans: 'Figtree', var(--font-body);
  --font-ea-mono: 'IBM Plex Mono', var(--font-mono);
}

.bg-ea-page { background-color: var(--color-ea-page); }
.bg-ea-accent { background-color: var(--color-ea-accent); }
.text-ea-ink { color: var(--color-ea-ink); }
.text-ea-accent { color: var(--color-ea-accent); }
.text-ea-muted { color: var(--color-ea-muted); }
.font-ea-display { font-family: var(--font-ea-display); }
.font-ea-sans { font-family: var(--font-ea-sans); }

/**
 * The composition shares one centred container with a 16, 24 then 40px gutter; the section is the size container
 * it measures from. On the wide composition the container fills the width up to 1440px and the design scales
 * with it.
 */
.ea-hero {
  --ea-gutter: 16px;
  --ea-w: min(100cqw - 2 * var(--ea-gutter), 1440px);
  container-type: inline-size;
  min-height: 100svh;
  overflow: clip;
}

@media (min-width: 640px) {
  .ea-hero { --ea-gutter: 24px; }
}

@media (min-width: 1024px) {
  .ea-hero { --ea-gutter: 40px; }
}

.ea-wrap {
  width: var(--ea-w);
  margin-inline: auto;
}

/**
 * Phones and tablets: the name and portrait form one framed figure, the portrait standing on a sheet of paper;
 * the introduction, the book, the letter and the links follow it. The top clears the site's floating nav.
 */
.ea-stage {
  padding-block: 112px 64px;
}

.ea-canvas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas:
    'figure'
    'intro'
    'pad'
    'book'
    'socials';
  row-gap: 40px;
}

.ea-figure {
  grid-area: figure;
  position: relative;
  container-type: inline-size;
}

/* The name and portrait layers only matter on the wide composition; on smaller screens they leave no box */
.ea-layer {
  display: contents;
}

.ea-name {
  position: relative;
  display: flex;
  flex-direction: column;
  line-height: 0.8;
  margin: 0;
}

/* Set on each line, not the heading, so the em resolves against the giant size rather than 16px */
.ea-name-first,
.ea-name-last {
  letter-spacing: 0.02em;
}

/* Each line spans the figure at most: a long name is set smaller instead of running off the edge */
.ea-name-first {
  font-size: min(27.4cqw, 99cqw / var(--ea-first-em, 3));
  margin-left: -0.039em;
}

.ea-name-last {
  align-self: flex-end;
  font-size: min(22.3cqw, 99cqw / var(--ea-last-em, 3));
  margin-right: -0.05em;
}

/* The paper the portrait stands on */
.ea-figure::after {
  content: '';
  display: block;
  width: 64cqw;
  height: 60cqw;
  margin: 3cqw 0 0 auto;
  border-radius: 10px 10px 0 0;
  background: var(--color-ea-paper);
}

.ea-portrait {
  position: absolute;
  z-index: 1;
  top: 9cqw;
  left: -3cqw;
  height: calc(100% - 9cqw);
  width: auto;
  max-width: none;
}

.ea-intro {
  grid-area: intro;
}

.ea-intro-roles {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75em;
  font-size: 12px;
  letter-spacing: 0.2em;
  margin-bottom: 14px;
}

.ea-intro-headline {
  font-size: 24px;
  line-height: 1.14;
  letter-spacing: -0.01em;
  margin-bottom: 22px;
}

.ea-intro-rule {
  width: 52px;
  height: 2px;
  margin-bottom: 22px;
}

.ea-intro-description {
  max-width: 34ch;
  font-size: 15px;
  line-height: 1.55;
}

.ea-book {
  grid-area: book;
  margin: 0;
}

.ea-book-frame {
  position: relative;
  aspect-ratio: 324 / 207;
  border-radius: 10px;
  background: var(--color-ea-paper);
  container-type: size;
}

.ea-book-caption {
  margin-top: 12px;
}

.ea-socials {
  grid-area: socials;
}

@media (min-width: 640px) {
  .ea-canvas {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas:
      'figure figure'
      'intro book'
      'pad pad'
      'socials socials';
    column-gap: 32px;
  }

  .ea-figure::after {
    height: 48cqw;
  }
}

/**
 * The letter to tomorrow. The area holds one view at a time: the letter sheet or the sealed envelope. The sheet
 * is paper, tipped slightly as if just set down.
 */
.ea-pad {
  grid-area: pad;
  position: relative;
}

.ea-pad-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 380px;
}

.ea-letter-sheet,
.ea-letter-envelope-view {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
}

.ea-letter-sheet {
  padding: 24px 22px 18px;
  border-radius: 4px;
  background: var(--color-ea-sheet);
  color: var(--color-ea-sheet-ink);
  box-shadow: 0 18px 40px -18px rgb(23 20 18 / 0.45);
}

.ea-letter-eyebrow {
  padding-right: 64px;
  color: var(--color-ea-sheet-muted);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.24em;
  text-transform: uppercase;
}

.ea-letter-envelope-view .ea-letter-eyebrow {
  padding-right: 0;
  color: var(--color-ea-muted);
}

.ea-letter-stamp {
  position: absolute;
  top: 14px;
  right: 14px;
  display: grid;
  place-items: center;
  width: 76px;
  height: 76px;
  padding: 0 0 0 0.16em;
  border: 2px solid var(--color-ea-sheet-accent);
  border-radius: 50%;
  color: var(--color-ea-sheet-accent);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  transform: rotate(12deg);
  opacity: 0.35;
  transition:
    transform 0.45s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.3s,
    color 0.3s,
    opacity 0.4s;
}

/* Dim while the letter is being typed, full once it is finished, and pressed flat as it seals */
.ea-letter-stamp.is-ready {
  opacity: 1;
}

.ea-letter-stamp.is-pressed {
  background: var(--color-ea-sheet-accent);
  color: var(--color-ea-sheet);
  transform: rotate(0deg) scale(0.86);
}

.ea-letter-greeting {
  display: block;
  margin-top: 20px;
  font-family: var(--font-ea-mono);
  font-size: 17px;
}

.ea-letter-field {
  flex: 1;
  width: 100%;
  min-height: 84px;
  margin-top: 4px;
  font-family: var(--font-ea-mono);
  font-size: 17px;
  line-height: 1.65;
}

.ea-letter-read {
  white-space: pre-wrap;
}

/* The typewriter's caret: a block that blinks after the last typed character */
.ea-letter-caret {
  display: inline-block;
  width: 0.55em;
  height: 1.1em;
  margin-left: 2px;
  background: var(--color-ea-sheet-accent);
  vertical-align: -0.2em;
  animation: ea-caret 1s steps(2, jump-none) infinite;
}

@keyframes ea-caret {
  50% {
    opacity: 0;
  }
}

.ea-letter-meta {
  margin-top: auto;
  color: var(--color-ea-sheet-muted);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.ea-letter-envelope-view {
  align-items: center;
  justify-content: center;
  gap: 18px;
  text-align: center;
}

/**
 * The envelope from the back: paper body, two side folds and a bottom fold meeting under a top flap hinged at
 * the top edge. Sized in its own width (cqw) so the seal and postmark keep their proportions.
 */
.ea-envelope {
  position: relative;
  display: block;
  width: min(100%, 320px);
  aspect-ratio: 1.62;
  border-radius: 6px;
  background: #e6dccb;
  box-shadow:
    0 22px 40px -22px rgb(23 20 18 / 0.55),
    0 2px 6px -2px rgb(23 20 18 / 0.18);
  container-type: inline-size;
  perspective: 900px;
}

.ea-envelope > span {
  position: absolute;
}

/* The letter being packed: a folded sheet with a few typed lines */
.ea-envelope-letter {
  inset: 6% 7% auto;
  height: 86%;
  border-radius: 3px;
  background:
    repeating-linear-gradient(to bottom, transparent 0 9cqw, rgb(23 20 18 / 0.22) 9cqw 9.6cqw) 12% 22% / 62% 40% no-repeat,
    var(--color-ea-sheet);
  box-shadow: 0 2px 6px rgb(23 20 18 / 0.15);
}

.ea-envelope-side {
  inset: 0;
  border-radius: 6px;
  background: #ece3d4;
}

.ea-envelope-left {
  clip-path: polygon(0 0, 52% 56%, 0 100%);
}

.ea-envelope-right {
  clip-path: polygon(100% 0, 48% 56%, 100% 100%);
}

.ea-envelope-bottom {
  inset: 0;
  border-radius: 6px;
  background: #f4eee4;
  clip-path: polygon(0 100%, 50% 47%, 100% 100%);
}

/* The flap's soft shadow comes from a filter on its wrapper, since a clip-path would cut a box-shadow off */
.ea-envelope-flap {
  inset: 0 0 auto;
  height: 60%;
  filter: drop-shadow(0 3px 3px rgb(23 20 18 / 0.18));
  transform-origin: top center;
}

.ea-envelope-flap-shape {
  position: absolute;
  inset: 0;
  border-radius: 6px 6px 0 0;
  background: linear-gradient(to bottom, #ddd0bb, #e3d7c4);
  clip-path: polygon(0 0, 100% 0, 50% 100%);
}

/* The wax seal, pressed where the flap's tip meets the folds */
.ea-wax-seal {
  top: 60%;
  left: 50%;
  display: grid;
  place-items: center;
  width: 17cqw;
  aspect-ratio: 1;
  margin: -8.5cqw 0 0 -8.5cqw;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, hsl(var(--accent-300)), hsl(var(--accent-500)) 55%, hsl(var(--accent-900)));
  box-shadow:
    0 3px 6px rgb(23 20 18 / 0.3),
    inset 0 0 0 0.9cqw rgb(255 255 255 / 0.16);
  color: rgb(246 244 240 / 0.9);
  font-size: 7.5cqw;
  font-weight: 900;
  line-height: 1;
}

/* A round postmark on the bottom fold, with cancellation bars running off to its left */
.ea-postmark {
  right: 7%;
  bottom: 9%;
  display: grid;
  place-items: center;
  align-content: center;
  width: 23cqw;
  aspect-ratio: 1;
  border: 0.5cqw solid var(--color-ea-sheet-accent);
  border-radius: 50%;
  color: var(--color-ea-sheet-accent);
  font-size: 2.6cqw;
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  opacity: 0.88;
}

.ea-postmark::before {
  content: '';
  position: absolute;
  inset: 7%;
  border: 0.25cqw solid currentColor;
  border-radius: 50%;
}

.ea-postmark::after {
  content: '';
  position: absolute;
  top: 30%;
  right: 100%;
  width: 26cqw;
  height: 40%;
  background: repeating-linear-gradient(to bottom, currentColor 0 0.4cqw, transparent 0.4cqw 2.2cqw);
  opacity: 0.7;
}

.ea-postmark-date {
  font-family: var(--font-ea-mono);
  font-weight: 400;
  letter-spacing: 0.04em;
}

/**
 * Landscape screens from 1024px: the design's composition, measured on a 1280px grid in units of --ea-u, so it
 * scales with the container (1.0625px at 1440, never more). The canvas fills the section below the site's nav.
 */
@media (min-width: 1024px) and (min-aspect-ratio: 5/4) {
  .ea-hero {
    display: grid;
    grid-template-rows: 1fr;
    padding-top: 96px;
  }

  /* Never shorter than the name, the introduction and the links need at their smallest scale */
  .ea-stage {
    position: relative;
    min-height: calc(var(--ea-w) * 621 / 1600 + 40px);
    padding: 0;
  }

  /**
   * --ea-u follows the width, but on a wide, short window it follows the height instead, never under 80% of the
   * width's unit. --ea-slack is the height beyond the composition's minimum: a small share opens above the name
   * and the rest lengthens the portrait and the letter, which both run to the bottom edge. The portrait stops at
   * 738 units; past that the name moves down so the head stays over the first line.
   *
   * The name lines take the design's sizes (302 and 225 units), or smaller when a longer name would run under
   * the book or off the edge; the second line is never set larger than the first.
   */
  .ea-canvas {
    --ea-u: max(min(100cqw / 1280, (100cqh - 40px) / 621), 100cqw / 1600);
    --ea-slack: max(0px, 100cqh - 685 * var(--ea-u));
    --ea-head: calc(55 * var(--ea-u));
    --ea-portrait-max: max(738 * var(--ea-u), 640px);
    --ea-portrait-left: max(100cqw - 1070 * var(--ea-u), 221px);
    --ea-top: max(10 * var(--ea-u) + var(--ea-slack) * 0.15, 100cqh - var(--ea-portrait-max) - var(--ea-head));
    --ea-portrait-h: min(100cqh - var(--ea-top) - var(--ea-head), var(--ea-portrait-max));
    --ea-book-room: calc(368 * var(--ea-u) * var(--ea-has-book, 1));
    --ea-first-size: min(302 * var(--ea-u), (100cqw - var(--ea-book-room)) / var(--ea-first-em, 3));
    --ea-last-size: min(225 * var(--ea-u), var(--ea-first-size), 99cqw / var(--ea-last-em, 3));
    /* The name's two lines: the first line's cap top, the second's, then the second's baseline. The second line
       never starts higher than the design's, so it stays clear of the book and its caption */
    --ea-last-top: calc(
      var(--ea-top) + max(var(--ea-first-size) * 0.801, 242 * var(--ea-u) * var(--ea-has-book, 1))
    );
    --ea-last-base: calc(var(--ea-last-top) + var(--ea-last-size) * 0.729);
    position: absolute;
    inset: 0;
    display: block;
    container-type: size;
  }

  .ea-figure {
    display: contents;
  }

  /* Each layer covers the composition exactly */
  .ea-layer {
    position: absolute;
    inset: 0;
    display: block;
    pointer-events: none;
  }

  .ea-layer-name {
    z-index: 0;
  }

  .ea-layer-portrait {
    z-index: 2;
  }

  /**
   * The spotlight. While it is on, the originals are masked to everything outside it and the twins to the
   * inside; the twins reach 1px past the originals' soft edge, so no seam of page shows between them. The
   * originals carry no mask at all otherwise. The outline filter sits on the twin's full-bleed layer, never on
   * the text itself, so no glyph is cropped to its own box (see CLAUDE.md).
   */
  .ea-spot-on .ea-layer-base {
    --ea-spot: radial-gradient(
      circle var(--ea-spot-r, 0px) at var(--ea-spot-x, 0px) var(--ea-spot-y, 0px),
      transparent calc(var(--ea-spot-r, 0px) - 1px),
      #000 calc(var(--ea-spot-r, 0px) + 1px)
    );
    mask-image: var(--ea-spot);
    -webkit-mask-image: var(--ea-spot);
  }

  .ea-layer-ink {
    --ea-spot: radial-gradient(
      circle var(--ea-spot-r, 0px) at var(--ea-spot-x, 0px) var(--ea-spot-y, 0px),
      #000 calc(var(--ea-spot-r, 0px) + 1px),
      transparent calc(var(--ea-spot-r, 0px) + 2px)
    );
    mask-image: var(--ea-spot);
    -webkit-mask-image: var(--ea-spot);
  }

  .ea-layer-ink.ea-layer-name {
    filter: url(#ea-ink-outline);
  }

  .ea-ink-first {
    color: var(--color-ea-accent);
  }

  .ea-ink-last {
    color: var(--color-ea-ink);
  }

  .ea-ink-portrait {
    filter: url(#ea-ink-duotone);
  }

  .ea-name {
    position: static;
    display: block;
    line-height: 1;
  }

  /* Placed by their cap tops (0.136em is the gap Inter leaves above a capital at a line height of 1) */
  .ea-name-first,
  .ea-name-last {
    position: absolute;
    white-space: nowrap;
  }

  .ea-name-first {
    top: calc(var(--ea-top) - 0.136em);
    left: -0.039em;
    margin: 0;
    font-size: var(--ea-first-size);
  }

  .ea-name-last {
    top: calc(var(--ea-last-top) - 0.136em);
    right: -0.05em;
    margin: 0;
    font-size: var(--ea-last-size);
  }

  .ea-figure::after {
    display: none;
  }

  /* Fills the space under the second line, sharing the book's right edge; the letter runs off the bottom edge */
  .ea-pad {
    position: absolute;
    z-index: 1;
    top: calc(var(--ea-last-base) + 16 * var(--ea-u));
    left: calc(620 * var(--ea-u));
    width: calc(100% - 620 * var(--ea-u));
    height: calc(100% - var(--ea-last-base) - 16 * var(--ea-u));
  }

  /* The letter starts clear of the portrait, which drifts up to 14px with the cursor */
  .ea-pad-inner {
    min-height: 0;
    padding: calc(14 * var(--ea-u)) calc(18 * var(--ea-u)) 0
      max(
        120 * var(--ea-u),
        var(--ea-portrait-left) + var(--ea-portrait-h) * var(--ea-coat, 0.8) - 620 * var(--ea-u) + 14px + 24 * var(--ea-u)
      );
  }

  .ea-letter-sheet {
    padding: calc(24 * var(--ea-u)) calc(26 * var(--ea-u)) calc(18 * var(--ea-u));
    border-radius: 4px 4px 0 0;
  }

  .ea-letter-eyebrow,
  .ea-letter-meta {
    font-size: max(12px, 11 * var(--ea-u));
  }

  .ea-letter-stamp {
    top: calc(16 * var(--ea-u));
    right: calc(18 * var(--ea-u));
    width: max(64px, 78 * var(--ea-u));
    height: max(64px, 78 * var(--ea-u));
    font-size: max(9px, 10.5 * var(--ea-u));
  }

  .ea-letter-greeting {
    margin-top: calc(22 * var(--ea-u));
    font-size: max(14px, 18 * var(--ea-u));
  }

  .ea-letter-field {
    min-height: 0;
    font-size: max(14px, 18 * var(--ea-u));
  }

  .ea-envelope {
    width: min(100%, 330 * var(--ea-u));
  }

  /* Stands on the bottom edge with the top of its head under the top of the first line */
  .ea-portrait {
    z-index: 2;
    top: calc(100% - var(--ea-portrait-h));
    left: var(--ea-portrait-left);
    height: var(--ea-portrait-h);
  }

  .ea-intro {
    position: absolute;
    z-index: 3;
    top: calc(var(--ea-last-top) + 44 * var(--ea-u));
    left: 0;
    width: calc(250 * var(--ea-u));
  }

  .ea-intro-roles {
    gap: 0.4em 0.55em;
    font-size: max(12px, 11 * var(--ea-u));
    letter-spacing: 0.15em;
    margin-bottom: calc(18 * var(--ea-u));
  }

  .ea-intro-headline {
    font-size: max(19px, 26 * var(--ea-u));
    line-height: 1.12;
    margin-bottom: calc(26 * var(--ea-u));
  }

  .ea-intro-rule {
    width: calc(52 * var(--ea-u));
    margin-bottom: calc(26 * var(--ea-u));
  }

  .ea-intro-description {
    max-width: calc(240 * var(--ea-u));
    font-size: max(14px, 15.5 * var(--ea-u));
    line-height: 1.6;
    text-wrap: pretty;
  }

  /* Beside the first line, its caption ending just above the second */
  .ea-book {
    position: absolute;
    z-index: 1;
    top: var(--ea-top);
    right: 0;
    width: calc(344 * var(--ea-u));
  }

  .ea-book-frame {
    border-radius: calc(12 * var(--ea-u));
    height: calc(200 * var(--ea-u));
    aspect-ratio: auto;
  }

  .ea-book-caption {
    gap: calc(10 * var(--ea-u));
    margin-top: calc(8 * var(--ea-u));
  }

  .ea-book-label {
    font-size: max(13px, 14 * var(--ea-u));
  }

  .ea-book-topics {
    font-size: max(12px, 12.5 * var(--ea-u));
  }

  .ea-socials {
    position: absolute;
    z-index: 3;
    font-size: max(13px, 13 * var(--ea-u));
    /* Near the bottom edge, or just under the introduction when the screen is too short for that */
    top: max(var(--ea-last-top) + 44 * var(--ea-u) + max(305 * var(--ea-u), 280px), 100% - 78 * var(--ea-u) - 40px);
    left: 0;
  }
}

/* Links: a hairline drawn in from the left on hover, where the device can hover */
.ea-link {
  position: relative;
}

@media (hover: hover) {
  .ea-link::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    bottom: calc(50% - 0.95em);
    height: 1px;
    background: currentColor;
    transform: scaleX(0);
    transform-origin: right;
    transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .ea-link:hover::after {
    transform: scaleX(1);
    transform-origin: left;
  }

  .ea-book:hover .ea-book-arrow .ea-cta-arrow-out {
    transform: translate(160%, -160%);
  }

  .ea-book:hover .ea-book-arrow .ea-cta-arrow-in {
    transform: translate(0, 0);
  }
}

/* The book's arrow: an accent disc whose arrow leaves as a fresh one slides in */
.ea-cta-mark {
  --ea-cta-mark: clamp(28px, 28 * var(--ea-u, 1px), 32px);
  position: relative;
  display: grid;
  place-items: center;
  width: var(--ea-cta-mark);
  height: var(--ea-cta-mark);
  overflow: hidden;
  border-radius: 50%;
  background: var(--color-ea-accent);
  color: var(--color-ea-page);
}

.ea-cta-arrow {
  position: absolute;
  width: 44%;
  height: 44%;
  transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
}

.ea-cta-diagonal .ea-cta-arrow-in {
  transform: translate(-160%, 160%);
}

.ea-book-arrow:focus-visible {
  outline: 2px solid var(--color-ea-accent);
  outline-offset: 3px;
}

/**
 * The code-built hardcover, sized from its frame (cqh) so it keeps its proportion at every width: back, page
 * edges, spine, the first page, and a cover hinged on its left edge so it can swing open
 */
.ea-book-slot {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  transform-style: preserve-3d;
}

.ea-book-stage {
  position: absolute;
  inset: 0;
  text-align: left;
  display: grid;
  place-items: center;
  perspective: 900px;
}

.ea-book-shadow {
  position: absolute;
  bottom: 9cqh;
  width: 46cqh;
  height: 7cqh;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgb(23 20 18 / 0.35), transparent);
  filter: blur(4px);
}

.ea-book-3d {
  --ea-book-depth: 9cqh;
  position: relative;
  display: block;
  height: 74cqh;
  aspect-ratio: 0.72;
  transform-style: preserve-3d;
}

.ea-book-3d > span {
  position: absolute;
}

.ea-book-back {
  display: block;
  inset: 0;
  border-radius: 2px 5px 5px 2px;
  background: color-mix(in srgb, var(--ea-cover, #171412) 78%, black);
  transform: translateZ(calc(var(--ea-book-depth) / -2));
}

/* The page block's fore-edge, finely ruled like stacked leaves */
.ea-book-edge {
  display: block;
  top: 2%;
  right: 0;
  width: var(--ea-book-depth);
  height: 96%;
  background: repeating-linear-gradient(to right, #f3eee6 0 1.5px, #ddd5c8 1.5px 2.5px);
  transform: translateX(50%) rotateY(90deg);
}

.ea-book-spine {
  top: 0;
  left: 0;
  width: var(--ea-book-depth);
  height: 100%;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: var(--ea-spine);
  transform: translateX(-50%) rotateY(-90deg);
}

.ea-book-spine > span {
  color: var(--ea-cover-type);
  font-size: 3.4cqh;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  transform: rotate(90deg);
}

.ea-book-page {
  inset: 2% 3% 2% 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2.5cqh;
  padding: 0 10% 0 14%;
  background: linear-gradient(to right, rgb(23 20 18 / 0.12), transparent 14%), var(--color-ea-sheet);
  transform: translateZ(calc(var(--ea-book-depth) / 2 - 2px));
}

.ea-book-page-chapter {
  color: var(--color-ea-sheet-accent);
  font-size: 3cqh;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.ea-book-page-text {
  color: #2a2522;
  font-size: 3.8cqh;
  line-height: 1.5;
}

.ea-book-folio {
  position: absolute;
  bottom: 6%;
  left: 0;
  right: 0;
  color: var(--color-ea-sheet-muted);
  font-size: 3cqh;
  text-align: center;
}

/* Motion writes the cover's whole transform as it swings, so the front-face depth lives on this wrapper */
.ea-book-hinge {
  inset: 0;
  transform: translateZ(calc(var(--ea-book-depth) / 2));
  transform-style: preserve-3d;
}

.ea-book-cover {
  position: absolute;
  inset: 0;
  transform-origin: left center;
  transform-style: preserve-3d;
}

/* The cover's two faces: the front, and the inside that faces the reader once the cover has swung over */
.ea-book-cover-front,
.ea-book-cover-inside {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  backface-visibility: hidden;
}

.ea-book-cover-front {
  justify-content: space-between;
  padding: 11% 10% 9%;
  border-radius: 2px 5px 5px 2px;
  overflow: hidden;
  background: var(--ea-cover);
  color: var(--ea-cover-type);
  box-shadow: inset 3px 0 0 rgb(255 255 255 / 0.25);
}

.ea-book-cover-inside {
  justify-content: center;
  gap: 2.5cqh;
  padding: 0 12%;
  border-radius: 5px 2px 2px 5px;
  background: linear-gradient(to left, rgb(23 20 18 / 0.12), transparent 14%), var(--color-ea-sheet);
  transform: rotateY(180deg);
}

.ea-book-inside-title {
  color: var(--color-ea-sheet-ink);
  font-family: var(--font-ea-display);
  font-size: 8cqh;
  font-weight: 900;
  line-height: 0.95;
  letter-spacing: -0.02em;
  text-transform: uppercase;
}

.ea-book-title {
  font-family: var(--font-ea-display);
  font-size: 9.6cqh;
  font-weight: 900;
  line-height: 0.92;
  letter-spacing: -0.02em;
  text-transform: uppercase;
}

.ea-book-byline {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  font-size: 2.8cqh;
  font-weight: 600;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}

/* The cover's illustration fills the board behind the title and byline */
.ea-book-art {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
}

.ea-book-title,
.ea-book-byline {
  position: relative;
}


@media (prefers-reduced-motion: reduce) {
  .ea-letter-caret {
    animation: none;
  }
}
`;

/* ------------------------------ Root ------------------------------ */

const Elias = ({
  id,
  name,
  intro,
  portrait,
  books = [],
  bookCard = { href: "#", open: "Open", close: "Close and show the next book", folio: "1" },
  letter,
  socialLinks = [],
  motion,
  reducedMotion,
  className,
}: EliasProps) => {
  const value: EliasContextValue = {
    NAME: name,
    INTRO: intro,
    PORTRAIT: portrait,
    BOOKS: books,
    BOOK_CARD: bookCard,
    LETTER: letter,
    SOCIAL_LINKS: socialLinks,
    MOTION: {
      ...DEFAULT_MOTION,
      ...motion,
      delays: { ...DEFAULT_MOTION.delays, ...motion?.delays },
      depth: { ...DEFAULT_MOTION.depth, ...motion?.depth },
      letter: { ...DEFAULT_MOTION.letter, ...motion?.letter },
      spotlight: { ...DEFAULT_MOTION.spotlight, ...motion?.spotlight },
    },
    REDUCED: reducedMotion,
  };

  return (
    <EliasContext.Provider value={value}>
      <LazyMotion features={domAnimation}>
        <style>{BLOCK_CSS}</style>
        <AuthorSection id={id} className={className} />
      </LazyMotion>
    </EliasContext.Provider>
  );
};

export { Elias };
export default Elias;
