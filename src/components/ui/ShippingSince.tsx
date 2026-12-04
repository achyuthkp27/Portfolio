/** Shipping since 2021: the career clock in a tunnel of light that folds up the page. */

import { useEffect, useRef } from "react";
import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import ExperienceTimer from "./ExperienceTimer";
import { PROFILE } from "@/data/profile";
import { clamp01 } from "@/lib/format";
import { phase } from "@/lib/phase";
import { isTouchFirst, onLayoutResize } from "@/lib/viewport";

/** Where the sun sits above the crease, in viewport heights: every line of the tunnel runs to it */
const SUN_ABOVE = 0.85;
/** How far above the sun the ceiling folds back into the wall over it, in viewport heights */
const CEILING_ABOVE = 0.45;
/** The words shrink toward the sun, so they never rise past it */
const TEXT_VANISH = SUN_ABOVE;
/** Height of a wall cell, in viewport heights; across, a cell is a twelfth of the width (a sixth on phones) */
const ROW = 0.108;
/** The floor is drawn in rows this many px tall; thinner reads smoother */
const FLOOR_STEP = 2;
/** Phones draw the floor in coarser rows: a third fewer draws per frame, still smooth at their density */
const FLOOR_STEP_TOUCH = 3;
/** The floor runs up until the words would be down to a sixteenth of their size */
const FLOOR_END = 0.94;
/** Enough lines for the floor, both walls and the ceiling on any screen */
const RAY_SLOTS = 64;
/** Where the crease sits over the scene, in viewport heights from the top: below the screen, then past the top */
const CREASE_FROM = 1.45;
const CREASE_TO = -0.2;
/** How far up the floor from the crease the words' foot starts, in viewport heights: the crease
 * then overtakes them, a little faster than they come, until they stand flat on the wall */
const WORDS_START = 0.3;
/** Share of the scene the crease takes to sweep past; the rest holds the flat wall */
const SWEEP = 0.8;
/** The arrival, as shares of the way in: the sun is up by SUN_IN */
const SUN_IN = 0.3;
/** The first line starts running out of the sun at LINES_FROM, the last LINES_STAGGER later; each takes LINES_RUN */
const LINES_FROM = 0.22;
const LINES_STAGGER = 0.2;
const LINES_RUN = 0.28;
/** The words come in from WORDS_FROM, once the lines are down, sliding WORDS_TRAVEL viewport heights down the floor */
const WORDS_FROM = 0.68;
const WORDS_TRAVEL = 0.35;

/** Writes a style only when it changes, so a scroll frame that leaves an element as it was costs nothing */
const written = new WeakMap<Element, Record<string, string>>();
const put = (el: HTMLElement | SVGElement, prop: string, value: string) => {
  const seen = written.get(el) ?? {};
  if (seen[prop] === value) return;
  seen[prop] = value;
  written.set(el, seen);
  el.style.setProperty(
    prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
    value,
  );
};

const wallGrid =
  "[background-image:linear-gradient(to_right,hsl(0_0%_100%/0.16)_1px,transparent_1px),linear-gradient(to_bottom,hsl(0_0%_100%/0.16)_1px,transparent_1px)]";

/** The words, one copy per slice of the floor and one on the wall */
const ShippingWords = ({ refFn }: { refFn: (el: HTMLDivElement | null) => void }) => (
  <div
    ref={refFn}
    className="absolute inset-x-0 top-0 flex flex-col items-center gap-[3vh] font-display uppercase leading-[0.9] tracking-[-0.01em]"
    style={{ fontWeight: 700 }}
  >
    <span className="block text-snow text-[min(25vw,25vh)] md:text-[min(17.6vw,25vh)]">Shipping</span>
    <span className="block text-snow text-[min(41vw,41vh)] md:text-[min(29vw,41vh)]">since</span>
    <span className="block text-emerald-400 text-[min(49vw,62vh)] md:text-[min(34.3vw,62vh)]">2021</span>
  </div>
);

/**
 * Experience opens after wodniack.dev's "Coding my way since 1987". You look down a tunnel at
 * an emerald sun: a wall of cells above folds back into the ceiling, and the floor runs out of
 * the distance to a crease, where it turns down into a flat wall of cells facing you. Every
 * line of the tunnel runs straight to the sun. "Shipping since 2021" lies on the floor, leaning
 * toward the sun and shrinking into the distance, and comes toward you as you scroll, over the
 * crease, until it stands flat on the wall. The scene builds as you arrive: the sun rises, the
 * lines run out of it, then the words come down the floor.
 *
 * The floor is drawn on a canvas, row by row from one picture of the words, each row narrowed
 * toward the sun by its distance up the floor: the words narrow along straight edges while
 * keeping their height, which a single tilted plane can't do. (It was a stack of matrix3d
 * slices, which Safari tears apart.)
 */
export const ShippingSince = () => {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  const floorCanvas = useRef<HTMLCanvasElement>(null);
  // The words drawn once, at the screen's width, for the floor to sample
  const picture = useRef<HTMLCanvasElement | null>(null);
  const touch = useRef(isTouchFirst());
  const wallWords = useRef<HTMLDivElement | null>(null);
  const topWall = useRef<HTMLDivElement>(null);
  const bottomWall = useRef<HTMLDivElement>(null);
  const rays_ = useRef<SVGSVGElement>(null);
  const rays = useRef<(SVGPolylineElement | null)[]>([]);
  const sun = useRef<HTMLDivElement>(null);
  // Sizes that only change with the screen: set by `layout`, read by every `draw`
  const geo = useRef({ W: 0, H: 0, dpr: 1, block: 0, year: 0, stagger: [] as number[] });
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  // From when the scene's top is still well down the screen, so the sun is already rising as it
  // comes into view and there is no empty frame after the section above, to a little after it pins
  const { scrollYProgress: enter } = useScroll({ target: ref, offset: ["start 0.6", "start -0.3"] });
  const counter = useTransform(p, (v) => phase(v, SWEEP, SWEEP + 0.08));

  const layout = () => {
    const el = stage.current;
    if (!el) return;
    const W = el.clientWidth;
    const H = el.clientHeight;
    const cx = W / 2;
    const cell = W >= 768 ? W / 12 : W / 6;
    const row = ROW * H;

    [topWall.current, bottomWall.current].forEach((wall, i) => {
      if (!wall) return;
      wall.style.backgroundSize = `${cell}px ${row}px`;
      wall.style.backgroundPosition = `${cx % cell}px ${i === 0 ? "100%" : "0"}`;
    });

    // The tunnel's lines, measured from the crease: the floor's columns, the side walls' rows,
    // and the ceiling's columns, each from the sun out to where it meets the near edge
    const sunY = -SUN_ABOVE * H;
    const ceiling = -(SUN_ABOVE + CEILING_ABOVE) * H;
    // The lines sit between the ceiling and the crease; the drawing is sized to that band and
    // moved as one layer (see draw), so a scroll frame never redraws it
    if (rays_.current) {
      rays_.current.setAttribute("viewBox", `0 ${ceiling - 2} ${W} ${-ceiling + 4}`);
      rays_.current.style.height = `${-ceiling + 4}px`;
    }
    const columns: number[] = [];
    for (let i = -Math.floor(cx / cell + 1e-6); cx + i * cell <= W + 1e-6; i++) columns.push(cx + i * cell);
    const ends: [number, number][] = [];
    columns.forEach((x) => ends.push([x, 0], [x, ceiling]));
    for (let y = -row; y > ceiling; y -= row) ends.push([0, y], [W, y]);
    const stagger: number[] = [];
    rays.current.forEach((line, i) => {
      if (!line) return;
      const end = ends[i];
      if (!end) {
        line.setAttribute("points", "");
        return;
      }
      line.setAttribute("points", `${cx},${sunY} ${end[0]},${end[1]}`);
      // Straight down first, then round to straight up
      stagger[i] = Math.atan2(Math.abs(end[0] - cx), end[1] - sunY) / Math.PI;
    });

    // The picture of the words the floor is drawn from: each line set where the wall copy sets it
    const words = wallWords.current;
    const block = words?.offsetHeight ?? 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fc = floorCanvas.current;
    if (fc) {
      fc.width = Math.round(W * dpr);
      fc.height = Math.round(H * dpr);
    }
    if (words && block) {
      const pic = picture.current ?? document.createElement("canvas");
      picture.current = pic;
      pic.width = Math.round(W * dpr);
      pic.height = Math.round(block * dpr);
      const ctx = pic.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, block);
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        [...words.children].forEach((child) => {
          const line = child as HTMLElement;
          const cs = getComputedStyle(line);
          const size = parseFloat(cs.fontSize);
          const lineHeight = parseFloat(cs.lineHeight) || size * 0.9;
          ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
          ctx.fillStyle = cs.color;
          if ("letterSpacing" in ctx) ctx.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
          const text = (line.textContent ?? "").toUpperCase();
          const m = ctx.measureText(text);
          const ascent = m.fontBoundingBoxAscent || size * 0.8;
          const descent = m.fontBoundingBoxDescent || size * 0.2;
          // The browser centres the font's ascent and descent in the line box
          const baseline = line.offsetTop + (lineHeight - (ascent + descent)) / 2 + ascent;
          ctx.fillText(text, line.offsetLeft + line.offsetWidth / 2, baseline);
        });
      }
    }
    geo.current = {
      W,
      H,
      dpr,
      block,
      year: (words?.lastElementChild as HTMLElement | null)?.offsetHeight ?? 0,
      stagger,
    };
  };

  // The floor: each row of screen above the crease, at height g, shows the page at distance
  // u = -D ln(1 - g / D) up the floor, narrowed about the middle by 1 - g / D. The words' top is
  // `top` up the page, so a row samples the picture at top - u.
  const drawFloor = (crease: number, top: number, come: number) => {
    const fc = floorCanvas.current;
    const ctx = fc?.getContext("2d");
    if (!fc || !ctx) return;
    const { W, H, dpr, block } = geo.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, fc.width, fc.height);
    put(fc, "opacity", come.toFixed(3));
    const pic = picture.current;
    if (!pic || !come || !block) return;
    const D = TEXT_VANISH * H;
    const cx = W / 2;
    const u = (g: number) => -D * Math.log(1 - g / D);
    const step = touch.current ? FLOOR_STEP_TOUCH : FLOOR_STEP;
    for (let g = 0; g < FLOOR_END * D; g += step) {
      const yBottom = crease - g;
      const yTop = yBottom - step;
      if (yBottom < 0) break;
      if (yTop > H) continue;
      // Picture rows for this screen row: the far edge (higher up) is nearer the words' top
      const from = top - u(g + step);
      const to = top - u(g);
      const a = Math.max(0, from);
      const b = Math.min(block, to);
      if (b <= a) continue;
      const s = 1 - (g + step / 2) / D;
      const y0 = yTop + ((a - from) / (to - from)) * step;
      const y1 = yTop + ((b - from) / (to - from)) * step;
      ctx.drawImage(
        pic,
        0,
        a * dpr,
        pic.width,
        (b - a) * dpr,
        (cx - (W * s) / 2) * dpr,
        y0 * dpr,
        W * s * dpr,
        (y1 - y0) * dpr + 0.5,
      );
    }
  };

  const draw = (v: number) => {
    const { W, H, block, year, stagger } = geo.current;
    if (!W) return;
    const t = clamp01(v / SWEEP);
    const crease = (CREASE_FROM + (CREASE_TO - CREASE_FROM) * t) * H;
    const e = enter.get();
    const rise = phase(e, 0, SUN_IN);
    const come = phase(e, WORDS_FROM, 1);

    // How far up the page from the crease the words' top is: just up the floor at first, and at
    // the end flat on the wall with the year in the middle of the screen. Until they have come
    // in they sit further up, and slide down the floor to you.
    const far = WORDS_START * H + block;
    const flat = CREASE_TO * H - (H / 2 + year / 2) + block;
    const top = far + (flat - far) * t + (1 - come) * WORDS_TRAVEL * H;

    if (floor.current) {
      floor.current.style.transform = `translateY(${crease}px)`;
      floor.current.style.opacity = String(come);
    }
    if (wallWords.current) wallWords.current.style.transform = `translateY(${-top}px)`;
    drawFloor(crease, top, come);
    if (topWall.current)
      put(
        topWall.current,
        "transform",
        `translate3d(0, ${(crease - (SUN_ABOVE + CEILING_ABOVE + 2) * H).toFixed(1)}px, 0)`,
      );
    if (bottomWall.current) put(bottomWall.current, "transform", `translate3d(0, ${crease.toFixed(1)}px, 0)`);
    if (rays_.current)
      put(
        rays_.current,
        "transform",
        `translate3d(0, ${(crease - (SUN_ABOVE + CEILING_ABOVE) * H - 2).toFixed(1)}px, 0)`,
      );
    rays.current.forEach((line, i) => {
      if (!line || stagger[i] === undefined) return;
      const from = LINES_FROM + stagger[i] * LINES_STAGGER;
      put(line, "strokeDashoffset", (1 - phase(e, from, from + LINES_RUN)).toFixed(4));
    });
    if (sun.current) {
      put(
        sun.current,
        "transform",
        `translate(-50%, -50%) translate3d(${W / 2}px, ${(crease - SUN_ABOVE * H).toFixed(1)}px, 0) scale(${(0.4 + 0.6 * rise).toFixed(4)})`,
      );
      put(sun.current, "opacity", rise.toFixed(3));
    }
  };

  useMotionValueEvent(p, "change", draw);
  useMotionValueEvent(enter, "change", () => draw(p.get()));
  useEffect(() => {
    const redo = () => {
      layout();
      draw(p.get());
    };
    redo();
    // The words' height depends on the display font, which may still be loading
    document.fonts?.ready.then(redo);
    const offResize = onLayoutResize(redo);
    return () => offResize();
    // Draws from refs; p is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={ref} data-reveal-skip data-glass-off className="relative h-[300vh]">
      <p className="sr-only">Shipping since 2021</p>
      <div ref={stage} aria-hidden="true" className="sticky top-0 h-screen overflow-hidden bg-night">
        {/* The tunnel's lines, all running to the sun */}
        <svg ref={rays_} className="absolute left-0 top-0 w-full will-change-transform">
          <g>
            {Array.from({ length: RAY_SLOTS }, (_, i) => (
              <polyline
                key={i}
                ref={(el) => {
                  rays.current[i] = el;
                }}
                fill="none"
                stroke="white"
                strokeOpacity={0.22}
                strokeWidth={1}
                pathLength={1}
                strokeDasharray="1 1"
                strokeDashoffset={1}
              />
            ))}
          </g>
        </svg>
        {/* The wall over the ceiling, ending in the fold, and the wall under the crease */}
        <div
          ref={topWall}
          className={`will-change-transform absolute inset-x-0 top-0 h-[200vh] bg-night border-b border-white/20 ${wallGrid}`}
        />
        <div
          ref={bottomWall}
          className={`will-change-transform absolute inset-x-0 top-0 h-[200vh] bg-night border-t border-white/20 ${wallGrid}`}
        />
        <div
          ref={sun}
          className="absolute left-0 top-0 w-[min(10vh,22vw)] aspect-square rounded-full border-2 border-emerald-400 bg-night shadow-[0_0_60px_hsl(var(--accent-500)/0.35)]"
          style={{ opacity: 0 }}
        />

        {/* The words: drawn on the floor, and one flat copy on the wall under the crease */}
        <canvas ref={floorCanvas} className="absolute inset-0 w-full h-full" style={{ opacity: 0 }} />
        <div ref={floor} className="absolute inset-x-0 top-0 h-0" style={{ opacity: 0 }}>
          <div className="absolute inset-x-0 top-0 h-[200vh] overflow-clip">
            <ShippingWords
              refFn={(el) => {
                wallWords.current = el;
              }}
            />
          </div>
        </div>

        <p className="t-label absolute top-24 md:top-28 left-6 md:left-10 lg:left-12">Experience</p>
        <motion.div
          style={{ opacity: counter }}
          className="absolute left-6 md:left-10 lg:left-12 bottom-8 md:bottom-10"
        >
          <ExperienceTimer startDate={PROFILE.careerStart} inline />
        </motion.div>
      </div>
    </div>
  );
};
