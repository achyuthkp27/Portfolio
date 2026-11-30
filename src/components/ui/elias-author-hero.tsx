/**
 * Elias: an editorial author hero. A giant name, a cut-out portrait, a sculpture of points that takes a new shape
 * for each essay, and questions that light up word by word.
 *
 * Adapted from the Elias block for this site:
 * - It is a section in the page, not a page: no splash, navbar or custom cursor (the site has its own splash,
 *   navigation and cursor, and a fixed splash would cover the screen whenever the section mounted), no second
 *   <main> and no <h1>. The entrance plays once the section scrolls into view.
 * - Text never animates through a mask, clip-path or filter (see CLAUDE.md: they crop glyphs): letters and lines
 *   rise with opacity and transform on themselves. The ink spotlight, which drew text through an SVG filter, is gone.
 * - Themed with the site's black, white and emerald, and set in Inter 900 (the name and questions) and Figtree.
 * - The book carousel and the self-writing letter are replaced by the sculpture and the questions.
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
import type { MutableRefObject, PointerEvent as ReactPointerEvent } from "react";
import {
  animate,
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
import { useMotionOff } from "@/lib/motionPreference";

// Joins the truthy class names
const cn = (...classes: Array<string | false | null | undefined>) => classes.filter(Boolean).join(" ");

/* ------------------------------ Props ------------------------------ */

/** What the points gather into: a tube with a signal running through it, nested rooms, or spheres within spheres */
export type EliasShape = "tunnel" | "rooms" | "layers";

export interface EliasEssay {
  /** Short title shown under the sculpture */
  label: string;
  /** Full title, used for the accessible names */
  title: string;
  /** Details listed next to the label, e.g. the date and where it was published */
  details: string[];
  /** What the points gather into */
  shape: EliasShape;
  /** Opens in a new tab */
  href: string;
}

export interface EliasQuestions {
  /** Small heading, also the accessible name */
  eyebrow: string;
  items: readonly string[];
  /** Label of the button under each question */
  action: string;
  /** Called with the question on show when that button is pressed */
  onAsk: (question: string) => void;
}

export interface EliasSocialLink {
  label: string;
  /** Opens in a new tab */
  href: string;
}

export interface EliasMotion {
  /** When each part starts revealing, in seconds after the section comes into view */
  delays: { first: number; last: number; portrait: number; essay: number; pad: number; intro: number; socials: number };
  /** Gap between one letter of the name rising and the next, in seconds */
  letterStagger: number;
  /** How far each layer drifts as the cursor crosses the section, in px */
  depth: { portrait: number; first: number; last: number };
  /** How long each essay's sculpture rests before the next one forms, in seconds */
  essayCycle: number;
  /** How long each question stays, and the gap between one word lighting up and the next, in seconds */
  questions: { hold: number; perWord: number };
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
  /** Essays shown one at a time, each as a sculpture of points; omit to hide them */
  essays?: EliasEssay[];
  /** Questions to ask, one at a time, lighting up word by word; omit to hide them */
  questions?: EliasQuestions;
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
  delays: { first: 0, last: 0.15, portrait: 0.3, essay: 0.5, pad: 0.6, intro: 0.7, socials: 1.05 },
  letterStagger: 0.055,
  depth: { portrait: 14, first: 6, last: 9 },
  essayCycle: 6.5,
  questions: { hold: 6.5, perWord: 0.15 },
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
  ESSAYS: EliasEssay[];
  QUESTIONS: EliasQuestions | undefined;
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

// The visitor's reduced-motion setting or the footer's "Animations off" switch, unless the reducedMotion prop forces it
const useReduce = () => {
  const { REDUCED } = useElias();
  const system = useReducedMotion();
  const off = useMotionOff();
  return REDUCED ?? (system || off);
};

/* ----------------------------- Parts ----------------------------- */

// Whether the entrance may play: false until the section first comes into view
const IntroContext = createContext(true);
const useIntroStarted = () => useContext(IntroContext);

// Whether the section is on screen in a visible tab; the self-running loops (sculpture, questions) hold while it isn't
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

/* ---------------------------- Questions ---------------------------- */

const pad = (value: number) => String(value).padStart(2, "0");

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
const Questions = ({ questions }: { questions: EliasQuestions }) => {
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
                <span aria-hidden>{pad(position + 1)}</span>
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

/* ----------------------------- Sculpture ----------------------------- */

const POINTS = 1700;
// The first points are always the emerald ones: the signal, the innermost room, the core
const SPARKS = 270;
// Half the tunnel's length
const REACH = 1.2;
const MORPH = { duration: 1.2, stagger: 0.6 };

// A repeatable random number from 0 to 1, so every visit draws the same sculpture
const noise = (index: number, seed: number) => {
  const value = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

type Point = [x: number, y: number, z: number];

/** A point spread evenly over a sphere */
const onSphere = (index: number, count: number, radius: number): Point => {
  const y = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(1 - y * y);
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(angle) * ring * radius, y * radius, Math.sin(angle) * ring * radius];
};

/** A point along the twelve edges of a cube */
const onCube = (index: number, count: number, half: number): Point => {
  const edge = index % 12;
  const along = ((Math.floor(index / 12) / Math.max(1, Math.ceil(count / 12) - 1)) * 2 - 1) * half;
  const a = edge & 1 ? half : -half;
  const b = edge & 2 ? half : -half;
  if (edge < 4) return [along, a, b];
  if (edge < 8) return [a, along, b];
  return [a, b, along];
};

const SHAPES: Record<EliasShape, (index: number) => Point> = {
  // Rings flaring toward both ends, with three bursts of signal down the middle
  tunnel: (index) => {
    if (index < SPARKS) {
      const x = (index % 3) * ((REACH * 2) / 3) + noise(index, 1) ** 2 * 0.42 - REACH;
      return [x, (noise(index, 2) - 0.5) * 0.07, (noise(index, 3) - 0.5) * 0.07];
    }
    const rings = 26;
    const place = index - SPARKS;
    const x = ((place % rings) / (rings - 1)) * REACH * 2 - REACH;
    const angle = (Math.floor(place / rings) / Math.ceil((POINTS - SPARKS) / rings)) * Math.PI * 2;
    const radius = 0.24 + 0.36 * (x / REACH) ** 2;
    return [x, Math.cos(angle) * radius, Math.sin(angle) * radius];
  },
  // Three rooms, one inside another
  rooms: (index) => {
    if (index < SPARKS) return onCube(index, SPARKS, 0.15);
    const place = index - SPARKS;
    const inner = Math.round((POINTS - SPARKS) * 0.38);
    return place < inner ? onCube(place, inner, 0.32) : onCube(place - inner, POINTS - SPARKS - inner, 0.54);
  },
  // Deep learning inside machine learning inside AI, with data science as a ring that only overlaps them
  layers: (index) => {
    if (index < SPARKS) return onSphere(index, SPARKS, 0.19);
    const place = index - SPARKS;
    const total = POINTS - SPARKS;
    const middle = Math.round(total * 0.26);
    const ring = Math.round(total * 0.16);
    if (place < middle) return onSphere(place, middle, 0.42);
    if (place < middle + ring) {
      const angle = ((place - middle) / ring) * Math.PI * 2;
      return [0.66 + Math.cos(angle) * 0.46, Math.sin(angle) * 0.46, 0];
    }
    return onSphere(place - middle - ring, total - middle - ring, 0.72);
  },
};

type SculptureProps = {
  shape: EliasShape;
  running: boolean;
  still: boolean;
  /** Where the cursor is over the sculpture, from -1 to 1 on each axis */
  pointer: MutableRefObject<{ x: number; y: number }>;
};

/**
 * The points, drawn on a canvas. Each shape turns slowly and leans toward the cursor; when the shape changes,
 * every point leaves from wherever it is, swings outward and settles into the next one. It only draws while
 * running; under reduced motion each shape is drawn once, at rest.
 */
const Sculpture = ({ shape, running, still, pointer }: SculptureProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({
    time: 0,
    morph: 0,
    lean: { x: 0, y: 0 },
    from: Float32Array.from({ length: POINTS * 3 }, (_, i) => (noise(i, 5) - 0.5) * (i % 3 === 0 ? 3.4 : 2)),
    now: new Float32Array(POINTS * 3),
    target: new Float32Array(POINTS * 3),
    shape,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const state = stateRef.current;
    const { time, morph, from, now, target } = state;
    const { width, height } = canvas;
    const tunnel = state.shape === "tunnel";
    const turn = time * 0.32;
    const [turnCos, turnSin] = [Math.cos(turn), Math.sin(turn)];
    const yaw = -0.5 + Math.sin(time * 0.4) * 0.16 + state.lean.x * 0.4;
    const pitch = 0.34 + state.lean.y * 0.3;
    const [yawCos, yawSin, pitchCos, pitchSin] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const scale = Math.min(height * 0.56, width * 0.36);
    const dot = Math.max(1, height / 190);
    const style = getComputedStyle(canvas);
    const ink = style.getPropertyValue("--color-ea-ink");
    const spark = style.getPropertyValue("--color-ea-spark");

    context.clearRect(0, 0, width, height);
    // The emerald points come first in the list and are drawn last, on top
    for (let index = POINTS - 1; index >= 0; index -= 1) {
      const at = index * 3;
      let x = target[at];
      let y = target[at + 1];
      let z = target[at + 2];
      if (tunnel) {
        // The tube turns around its length, and the signal runs along it
        if (index < SPARKS) x = ((x + REACH + time * 0.3) % (REACH * 2)) - REACH;
        [y, z] = [y * turnCos - z * turnSin, y * turnSin + z * turnCos];
      } else {
        [x, z] = [x * turnCos + z * turnSin, z * turnCos - x * turnSin];
      }

      const progress = Math.min(1, Math.max(0, (morph - noise(index, 4) * MORPH.stagger) / MORPH.duration));
      if (progress < 1) {
        const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
        const swing = 1 + Math.sin(Math.PI * eased) * 0.3;
        x = (from[at] + (x - from[at]) * eased) * swing;
        y = (from[at + 1] + (y - from[at + 1]) * eased) * swing;
        z = (from[at + 2] + (z - from[at + 2]) * eased) * swing;
      }
      now[at] = x;
      now[at + 1] = y;
      now[at + 2] = z;

      const depthX = x * yawCos + z * yawSin;
      const depthZ = z * yawCos - x * yawSin;
      const screenY = y * pitchCos - depthZ * pitchSin;
      const near = y * pitchSin + depthZ * pitchCos;
      const perspective = 3.4 / (3.4 - near);
      const light = Math.min(1, Math.max(0, (near + 1) / 2));
      const isSpark = index < SPARKS;
      const size = dot * perspective * (isSpark ? 1.35 : 0.65 + light * 0.6);
      context.globalAlpha = isSpark ? 0.55 + light * 0.45 : 0.1 + light * light * 0.85;
      context.fillStyle = isSpark ? spark : ink;
      context.fillRect(
        width / 2 + depthX * scale * perspective - size / 2,
        height / 2 + screenY * scale * perspective - size / 2,
        size,
        size,
      );
    }
  }, []);

  // A new shape: every point sets off from where it was last drawn
  useEffect(() => {
    const state = stateRef.current;
    if (state.shape !== shape) state.from.set(state.now);
    state.shape = shape;
    state.morph = still ? MORPH.duration + MORPH.stagger : 0;
    for (let index = 0; index < POINTS; index += 1) state.target.set(SHAPES[shape](index), index * 3);
    if (still) draw();
  }, [shape, still, draw]);

  // Sharp at any size
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      draw();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);

  useEffect(() => {
    if (!running || still) return;
    let frame = 0;
    let last = performance.now();
    const tick = (timestamp: number) => {
      const state = stateRef.current;
      const step = Math.min(0.05, Math.max(0, (timestamp - last) / 1000));
      last = timestamp;
      state.time += step;
      state.morph += step;
      state.lean.x += (pointer.current.x - state.lean.x) * 0.06;
      state.lean.y += (pointer.current.y - state.lean.y) * 0.06;
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, still, draw, pointer]);

  return <canvas ref={canvasRef} aria-hidden className="ea-essay-canvas" />;
};

/**
 * The essays, one at a time, each as its own sculpture. They move on by themselves unless hovered or focused, and
 * a click moves to the next; the arrow opens the essay.
 */
const FeaturedEssay = () => {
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

/* ------------------------------ Section ------------------------------ */

// Slow and heavy, so the layers ease after the cursor instead of tracking it
const DEPTH_SPRING = { stiffness: 50, damping: 18, mass: 0.9 };

// Quick but soft, so the spotlight glides with the cursor rather than snapping to it
const SPOT_SPRING = { stiffness: 380, damping: 36, mass: 0.6 };

/**
 * The spotlight's filters, applied in CSS by id. ea-ink-duotone maps the portrait's brightness from ink through a
 * warm dark grey (so the coat keeps its texture) and the accent to a warm white. ea-ink-outline keeps only a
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
      {/* Ink, a warm dark grey, the site's emerald (accent-500), then a warm white */}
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
 * Painted back to front: the giant name, the essay and the questions, then the portrait. With a mouse, the portrait
 * and the name drift apart a little for depth, and a spotlight follows the cursor: inside it the name turns to
 * outlined type and the portrait to an ink-and-emerald duotone, like a light passed over a printer's proof.
 */
const AuthorSection = ({ id, className }: { id?: string; className?: string }) => {
  const { ESSAYS, MOTION, NAME, PORTRAIT, QUESTIONS } = useElias();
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
  // whether an essay sits beside the name
  const canvasStyle = {
    "--ea-spot-x": spotXVar,
    "--ea-spot-y": spotYVar,
    "--ea-spot-r": spotRadiusVar,
    ...(nameEm && { "--ea-first-em": nameEm.first, "--ea-last-em": nameEm.last }),
    ...(PORTRAIT && { "--ea-coat": PORTRAIT.width / PORTRAIT.height }),
    "--ea-has-essay": ESSAYS.length > 0 ? 1 : 0,
  } as MotionStyle;

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-labelledby={headingId}
      data-slot="elias"
      data-reveal-skip
      // Its links and the questions sit near the bottom edge, so the site's bottom glass steps aside here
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
              {QUESTIONS && QUESTIONS.items.length > 0 && <Questions questions={QUESTIONS} />}
              {ESSAYS.length > 0 && <FeaturedEssay />}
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
/* The block's tokens: the Elias faces on the site's own black, white and emerald (accent-500) */
[data-slot='elias'] {
  --color-ea-page: hsl(var(--night));
  --color-ea-accent: hsl(var(--accent-500));
  --color-ea-ink: hsl(var(--snow));
  --color-ea-muted: hsl(var(--muted));
  /* Points and small marks, a step brighter than the accent so they carry on black */
  --color-ea-spark: hsl(var(--accent-400));

  --font-ea-display: 'Inter', var(--font-body);
  --font-ea-sans: 'Figtree', var(--font-body);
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
 * the introduction, the essay, the questions and the links follow it. The top clears the site's floating nav.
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
    'essay'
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
  /* Lit from above, so the dark coat stands out from it */
  background: linear-gradient(to bottom, hsl(var(--snow) / 0.26), hsl(var(--snow) / 0.1));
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

.ea-essay {
  grid-area: essay;
  margin: 0;
}

.ea-essay-frame {
  position: relative;
  aspect-ratio: 324 / 207;
  border-radius: 10px;
  cursor: pointer;
}

.ea-essay-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.ea-essay-caption {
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
      'intro essay'
      'pad pad'
      'socials socials';
    column-gap: 32px;
  }

  .ea-figure::after {
    height: 48cqw;
  }
}

/**
 * The questions: a heading with numbered marks beside it, then one question in large type and its button. Tall
 * enough for the longest one, so nothing after it moves as they change.
 */
.ea-pad {
  grid-area: pad;
  position: relative;
}

.ea-pad-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 280px;
}

.ea-questions-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid hsl(var(--line));
}

.ea-questions-eyebrow {
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}

.ea-questions-marks {
  display: flex;
  margin-right: -12px;
}

.ea-questions-mark {
  position: relative;
  min-width: 44px;
  min-height: 44px;
  color: var(--color-ea-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.ea-questions-mark[aria-pressed='true'] {
  color: var(--color-ea-ink);
}

/* The current mark's underline sits on the heading's hairline */
.ea-questions-mark::after {
  content: '';
  position: absolute;
  right: 12px;
  bottom: -1px;
  left: 12px;
  height: 2px;
  background: var(--color-ea-spark);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}

.ea-questions-mark[aria-pressed='true']::after {
  transform: scaleX(1);
}

.ea-question {
  margin-top: 28px;
  font-family: var(--font-ea-display);
  font-size: clamp(30px, 8.6vw, 56px);
  font-weight: 800;
  line-height: 1.06;
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.ea-question-lit .ea-lit {
  animation: ea-light 0.9s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.ea-ask {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 12px;
  min-height: 44px;
  margin-top: 20px;
  font-size: 15px;
  font-weight: 500;
}

@keyframes ea-light {
  from {
    opacity: 0.14;
  }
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
   * and the rest lengthens the portrait, which runs to the bottom edge, and gives the questions room. The portrait stops at
   * 738 units; past that the name moves down so the head stays over the first line.
   *
   * The name lines take the design's sizes (302 and 225 units), or smaller when a longer name would run under
   * the essay or off the edge; the second line is never set larger than the first.
   */
  .ea-canvas {
    --ea-u: max(min(100cqw / 1280, (100cqh - 40px) / 621), 100cqw / 1600);
    --ea-slack: max(0px, 100cqh - 685 * var(--ea-u));
    --ea-head: calc(55 * var(--ea-u));
    --ea-portrait-max: max(738 * var(--ea-u), 640px);
    --ea-portrait-left: max(100cqw - 1070 * var(--ea-u), 221px);
    --ea-top: max(10 * var(--ea-u) + var(--ea-slack) * 0.15, 100cqh - var(--ea-portrait-max) - var(--ea-head));
    --ea-portrait-h: min(100cqh - var(--ea-top) - var(--ea-head), var(--ea-portrait-max));
    --ea-essay-room: calc(368 * var(--ea-u) * var(--ea-has-essay, 1));
    --ea-first-size: min(302 * var(--ea-u), (100cqw - var(--ea-essay-room)) / var(--ea-first-em, 3));
    --ea-last-size: min(225 * var(--ea-u), var(--ea-first-size), 99cqw / var(--ea-last-em, 3));
    /* The name's two lines: the first line's cap top, the second's, then the second's baseline. The second line
       never starts higher than the design's, so it stays clear of the essay and its caption */
    --ea-last-top: calc(
      var(--ea-top) + max(var(--ea-first-size) * 0.801, 242 * var(--ea-u) * var(--ea-has-essay, 1))
    );
    --ea-last-base: calc(var(--ea-last-top) + var(--ea-last-size) * 0.729);
    position: absolute;
    inset: 0;
    display: block;
    container-type: size;
  }

  /* A soft neutral light behind the portrait, so the dark hair and coat stand out from the black */
  .ea-canvas::before {
    content: '';
    position: absolute;
    z-index: 0;
    top: calc(100% - var(--ea-portrait-h) * 1.08);
    left: calc(var(--ea-portrait-left) - var(--ea-portrait-h) * 0.135);
    width: calc(var(--ea-portrait-h) * 1.2);
    height: var(--ea-portrait-h);
    background: radial-gradient(closest-side, hsl(var(--snow) / 0.2), transparent);
    pointer-events: none;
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

  /* Fills the space under the second line, sharing the essay's right edge, and ends just above the bottom edge */
  .ea-pad {
    position: absolute;
    z-index: 1;
    top: calc(var(--ea-last-base) + 16 * var(--ea-u));
    left: calc(620 * var(--ea-u));
    width: calc(100% - 620 * var(--ea-u));
    height: calc(100% - var(--ea-last-base) - 56 * var(--ea-u));
  }

  /* The questions start clear of the portrait, which drifts up to 14px with the cursor */
  .ea-pad-inner {
    min-height: 0;
    padding: calc(14 * var(--ea-u)) calc(18 * var(--ea-u)) 0
      max(
        120 * var(--ea-u),
        var(--ea-portrait-left) + var(--ea-portrait-h) * var(--ea-coat, 0.8) - 620 * var(--ea-u) + 14px + 24 * var(--ea-u)
      );
  }

  .ea-questions-eyebrow {
    font-size: max(12px, 11 * var(--ea-u));
  }

  .ea-question {
    margin-top: calc(20 * var(--ea-u));
    font-size: max(26px, 40 * var(--ea-u));
  }

  .ea-ask {
    margin-top: calc(12 * var(--ea-u));
    font-size: max(14px, 15 * var(--ea-u));
  }

  /* Stands on the bottom edge with the top of its head under the top of the first line */
  .ea-portrait {
    z-index: 2;
    top: calc(100% - var(--ea-portrait-h));
    left: var(--ea-portrait-left);
    height: var(--ea-portrait-h);
    /* The next section is black too, so the coat fades out instead of ending in a hard line */
    mask-image: linear-gradient(to top, transparent, #000 calc(120 * var(--ea-u)));
    -webkit-mask-image: linear-gradient(to top, transparent, #000 calc(120 * var(--ea-u)));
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
  .ea-essay {
    position: absolute;
    z-index: 1;
    top: var(--ea-top);
    right: 0;
    width: calc(344 * var(--ea-u));
  }

  .ea-essay-frame {
    border-radius: calc(12 * var(--ea-u));
    /* A little shorter at the smallest scale, where the caption under it stops shrinking */
    height: min(200 * var(--ea-u), 242 * var(--ea-u) - 36px);
    aspect-ratio: auto;
  }

  .ea-essay-caption {
    gap: calc(10 * var(--ea-u));
    margin-top: calc(8 * var(--ea-u));
  }

  .ea-essay-label {
    font-size: max(13px, 14 * var(--ea-u));
  }

  .ea-essay-details {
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

  .ea-ask:hover .ea-cta-arrow-out,
  .ea-essay:hover .ea-essay-arrow .ea-cta-arrow-out {
    transform: translate(160%, -160%);
  }

  .ea-ask:hover .ea-cta-arrow-in,
  .ea-essay:hover .ea-essay-arrow .ea-cta-arrow-in {
    transform: translate(0, 0);
  }
}

/* The essay's arrow: an accent disc whose arrow leaves as a fresh one slides in */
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

.ea-essay-frame:focus-visible,
.ea-questions-mark:focus-visible,
.ea-ask:focus-visible,
.ea-essay-arrow:focus-visible {
  outline: 2px solid var(--color-ea-accent);
  outline-offset: 3px;
}

@media (prefers-reduced-motion: reduce) {
  .ea-question-lit .ea-lit {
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
  essays = [],
  questions,
  socialLinks = [],
  motion,
  reducedMotion,
  className,
}: EliasProps) => {
  const value: EliasContextValue = {
    NAME: name,
    INTRO: intro,
    PORTRAIT: portrait,
    ESSAYS: essays,
    QUESTIONS: questions,
    SOCIAL_LINKS: socialLinks,
    MOTION: {
      ...DEFAULT_MOTION,
      ...motion,
      delays: { ...DEFAULT_MOTION.delays, ...motion?.delays },
      depth: { ...DEFAULT_MOTION.depth, ...motion?.depth },
      questions: { ...DEFAULT_MOTION.questions, ...motion?.questions },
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
