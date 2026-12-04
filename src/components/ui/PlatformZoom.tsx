/** The zoom out: one service, the estate, the channels, the platform, then the employers. */

import { useRef, type ReactNode } from "react";
import { motion, useScroll, useTransform, type MotionStyle, type MotionValue } from "framer-motion";
import { Award } from "lucide-react";
import { clamp01, pad2 } from "@/lib/format";
import { phase } from "@/lib/phase";

const base = import.meta.env.BASE_URL;

/** Each level is this many times the size of the one inside it */
const RATIO = 3;
/** The views the camera holds on, from the one service out to the employers */
const VIEWS = 5;

/**
 * Where the camera is, in levels (0 = framing Card on File, 4 = the whole picture), by scene
 * progress: a hold on each level so its caption can be read, and a pull-back between them.
 */
const cameraAt = (v: number) => {
  const stops = [
    [0.06, 0.18],
    [0.26, 0.38],
    [0.46, 0.58],
    [0.65, 0.77],
  ];
  let z = 0;
  for (const [a, b] of stops) z += phase(v, a, b);
  return z;
};

/** The year on the final level: 2021 → 2026 as the last stretch plays */
const yearAt = (v: number) => 2021 + 5 * phase(v, 0.82, 0.96);

/** On a level's words: they follow the level's --label fade (see Level) */
const LABEL = "[opacity:var(--label)]";
/** On a level's smaller words (labels, chips, body copy under 2rem on phones): they go sooner */
const LABEL_SMALL = "[opacity:var(--label-small)]";

/** One level of the zoom: a full-screen layer, sized by how far the camera has pulled back */
const Level = ({ index, camera, children }: { index: number; camera: MotionValue<number>; children: ReactNode }) => {
  const scale = useTransform(camera, (z) => Math.pow(RATIO, index - z));
  // Gone once it is too small to read inside the level two out, or still far outside the screen
  const opacity = useTransform(camera, (z) => {
    const d = z - index;
    if (d < -1) return 0;
    return 1 - clamp01((d - 1.6) / 0.6);
  });
  const visibility = useTransform(opacity, (o) => (o < 0.01 ? "hidden" : "visible"));
  // A level's words fade out as the camera pulls back past it, before they shrink to a few pixels
  // tall; its frames stay, so the level still reads as a shape inside the next. Words opt in with
  // LABEL. Small words opt in with LABEL_SMALL and are gone by about three quarters size, so a
  // 14px label never draws much under 11px; large words hold until about two fifths
  const label = useTransform(camera, (z) => 1 - clamp01((z - index - 0.45) / 0.35));
  const labelSmall = useTransform(camera, (z) => 1 - clamp01((z - index - 0.1) / 0.2));
  return (
    <motion.div
      style={{ scale, opacity, visibility, "--label": label, "--label-small": labelSmall } as MotionStyle}
      className="absolute inset-0 will-change-transform"
    >
      {children}
    </motion.div>
  );
};

/** Which view this is, out of all of them: "02 / 05" */
const Step = ({ index }: { index: number }) => (
  <p className="t-figure text-[13px] tracking-[0.16em] text-emerald-300">
    {pad2(index + 1)} / {pad2(VIEWS)}
  </p>
);

/**
 * What the view on screen shows, set large at the foot of the screen on a dark plate so it
 * reads over the tiles and frames behind it; it drifts up a touch as it comes and goes.
 */
const Caption = ({ index, camera, children }: { index: number; camera: MotionValue<number>; children: ReactNode }) => {
  const opacity = useTransform(camera, (z) => clamp01(1 - Math.abs(z - index) * 2.2));
  const y = useTransform(camera, (z) => (index - z) * 24);
  return (
    <motion.div
      style={{ opacity, y }}
      className="absolute left-4 right-4 md:right-auto md:left-10 lg:left-12 bottom-6 md:bottom-10 md:max-w-[min(36rem,60vw)] rounded-xl border border-line bg-night/85 px-4 py-3 md:px-6 md:py-5"
    >
      <Step index={index} />
      <p className="mt-2 t-heading text-[clamp(1.3rem,3.2vw,3rem)] leading-[1.02] text-snow">{children}</p>
    </motion.div>
  );
};

/**
 * The services grid around the hole the level inside sits in: nine by five on wide screens,
 * five by nine on phones, the middle and the four corners left out. 32 tiles, with Card on
 * File in the hole: "30+".
 */
const serviceTiles = (cols: number, rows: number, hole: [number, number, number, number]) => {
  const [c0, c1, r0, r1] = hole;
  const tiles: { c: number; r: number }[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const inHole = c >= c0 && c <= c1 && r >= r0 && r <= r1;
      const corner = (c === 0 || c === cols - 1) && (r === 0 || r === rows - 1);
      if (!inHole && !corner) tiles.push({ c, r });
    }
  return tiles.map(({ c, r }) => ({
    key: `${c}-${r}`,
    left: `${(c * 100) / cols + 1.2}%`,
    top: `${(r * 100) / rows + 1.2}%`,
    width: `${100 / cols - 2.4}%`,
    height: `${100 / rows - 2.4}%`,
  }));
};
const TILES_WIDE = serviceTiles(9, 5, [3, 5, 1, 3]);
const TILES_PHONE = serviceTiles(5, 9, [1, 3, 3, 5]);

/** Rolls one digit to the next with no clipping window: the old one lifts away as the new one rises in */
const RollingYear = ({ progress }: { progress: MotionValue<number> }) => {
  const year = useTransform(progress, yearAt);
  const whole = useTransform(year, (y) => Math.min(2026, Math.floor(y)));
  const frac = useTransform(year, (y) => (y >= 2026 ? 0 : y - Math.floor(y)));
  const current = useTransform(whole, (w) => String(w % 10));
  const next = useTransform(whole, (w) => String(Math.min(9, (w % 10) + 1)));
  const outY = useTransform(frac, (f) => `${-f * 0.45}em`);
  const outO = useTransform(frac, (f) => Math.pow(1 - f, 2));
  const inY = useTransform(frac, (f) => `${(1 - f) * 0.45}em`);
  const inO = useTransform(frac, (f) => f * f);
  return (
    <p className="t-wordmark leading-none text-[clamp(3.5rem,9vw,8rem)] tabular-nums">
      <span className="sr-only">2021 to today</span>
      <span aria-hidden="true">202</span>
      <span aria-hidden="true" className="relative inline-block">
        <motion.span style={{ y: outY, opacity: outO }} className="inline-block text-emerald-400">
          {current}
        </motion.span>
        <motion.span style={{ y: inY, opacity: inO }} className="absolute left-0 top-0 text-emerald-400">
          {next}
        </motion.span>
      </span>
    </p>
  );
};

/**
 * "Five years, one platform", shown as a pull-back after noth.in's zoom-out: it opens on one
 * service I own filling the screen, then the camera pulls back level by level, each level
 * three times the last: it is one of 30+ services; they sit behind three banking channels; that
 * is one platform across two countries; and that platform stayed put while the employer around
 * it changed, the year rolling from 2021 to today. Real figures only. At the end a line drops
 * out of the employers' column and carries on as the rail of the roles below.
 */
export const PlatformZoom = () => {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const camera = useTransform(p, cameraAt);
  const fis = useTransform(p, (v) => 1 - phase(yearAt(v), 2025.6, 2026));
  const cognizant = useTransform(fis, (o) => 1 - o);
  const award = useTransform(p, (v) => phase(yearAt(v), 2023.6, 2024) * (1 - phase(yearAt(v), 2025.6, 2026)));
  const finale = useTransform(camera, (z) => clamp01((z - 3.4) / 0.5));
  // In the last stretch a line drops out of the employers' column to the foot of the screen; the
  // roles' rail starts where it leaves off, so the scene runs straight on into the roles
  const handoff = useTransform(p, (v) => phase(v, 0.88, 1));

  return (
    <div ref={ref} data-reveal-skip data-glass-off className="relative h-[560vh]">
      {/* Clipped to the screen, like the site's other pinned scenes: the outer levels are far larger than it */}
      <div className="sticky top-0 h-screen overflow-hidden">
        {/* Level 4: the employers round the platform, and the year */}
        <Level index={4} camera={camera}>
          {/* The platform, held in the middle while everything round it changes */}
          <motion.div
            style={{ opacity: finale }}
            className="absolute left-[33.3%] right-[33.3%] top-[33.3%] bottom-[33.3%] rounded-2xl border border-emerald-400/50 shadow-[0_0_80px_hsl(var(--accent-500)/0.18)]"
          >
            <p className="absolute left-1/2 -translate-x-1/2 top-full mt-4 t-figure text-[13px] uppercase tracking-[0.16em] text-emerald-300 whitespace-nowrap">
              Same platform · 2021 → today
            </p>
          </motion.div>
        </Level>

        {/* Level 3: the platform, across two countries */}
        <Level index={3} camera={camera}>
          <div className="absolute left-[22%] right-[22%] top-[20%] bottom-[20%] rounded-[2rem] border border-emerald-400/55 bg-[radial-gradient(60%_60%_at_50%_45%,hsl(var(--accent-500)/0.08),transparent_70%)]" />
          <p
            className={`absolute left-1/2 -translate-x-1/2 top-[22.5%] t-heading text-[clamp(1rem,2.4vw,2.25rem)] text-snow whitespace-nowrap ${LABEL_SMALL}`}
          >
            First Citizens Bank platform
          </p>
          <span
            className={`absolute left-1/2 -translate-x-1/2 top-[9%] md:left-auto md:translate-x-0 md:right-[79%] md:top-1/2 md:-translate-y-1/2 md:mr-4 rounded-pill border border-snow/30 bg-night px-4 py-2 text-[clamp(0.875rem,1.3vw,1.15rem)] text-snow whitespace-nowrap ${LABEL_SMALL}`}
          >
            Trinidad and Tobago
          </span>
          <span
            className={`absolute left-1/2 -translate-x-1/2 top-[84%] md:translate-x-0 md:left-[79%] md:top-1/2 md:-translate-y-1/2 md:ml-4 rounded-pill border border-snow/30 bg-night px-4 py-2 text-[clamp(0.875rem,1.3vw,1.15rem)] text-snow whitespace-nowrap ${LABEL_SMALL}`}
          >
            Barbados
          </span>
        </Level>

        {/* Level 2: the three channels the estate serves */}
        <Level index={2} camera={camera}>
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            {[
              [33.3, 50, 16, 50, "hidden md:inline"],
              [66.7, 50, 84, 50, "hidden md:inline"],
              [50, 66.7, 50, 80, "hidden md:inline"],
              [50, 33.3, 50, 18, "md:hidden"],
              [50, 66.7, 50, 69, "md:hidden"],
            ].map(([x1, y1, x2, y2, show]) => (
              <line
                key={`${x1}-${y1}-${x2}-${y2}`}
                className={String(show)}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="hsl(158 64% 52%)"
                strokeOpacity={0.5}
                strokeDasharray="1.2 1.2"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          <div className="absolute left-[33.3%] right-[33.3%] top-[33.3%] bottom-[33.3%] rounded-2xl border border-dashed border-snow/35" />
          {[
            [
              "Retail Internet Banking",
              "left-1/2 -translate-x-1/2 top-[7%] w-[70%] md:translate-x-0 md:left-[2%] md:top-1/2 md:-translate-y-1/2 md:w-[14%]",
            ],
            [
              "Corporate Internet Banking",
              "left-1/2 -translate-x-1/2 top-[69%] w-[70%] md:translate-x-0 md:left-auto md:right-[2%] md:top-1/2 md:-translate-y-1/2 md:w-[14%]",
            ],
            ["Mobile Banking", "left-1/2 -translate-x-1/2 top-[77%] md:top-[80%] w-[50%] md:w-[20%]"],
          ].map(([label, pos]) => (
            <p
              key={label}
              className={`absolute ${pos} rounded-xl border border-emerald-400/60 bg-night px-3 py-3 text-center t-heading text-[clamp(0.95rem,1.6vw,1.5rem)] text-snow shadow-[0_0_40px_hsl(var(--accent-500)/0.12)]`}
            >
              <span className={LABEL_SMALL}>{label}</span>
            </p>
          ))}
        </Level>

        {/* Level 1: one of 30+ services */}
        <Level index={1} camera={camera}>
          {[
            [TILES_WIDE, "hidden md:block"],
            [TILES_PHONE, "md:hidden"],
          ].map(([tiles, show]) =>
            (tiles as typeof TILES_WIDE).map(({ key, ...box }) => (
              <span
                key={`${show}-${key}`}
                aria-hidden="true"
                className={`absolute rounded-lg border border-snow/[0.22] bg-night ${show}`}
                style={box}
              >
                {/* A sketch of a service: a status light and two lines of readout */}
                <span className="absolute left-[10%] top-[12%] w-1.5 h-1.5 rounded-full bg-emerald-400/80" />
                <span className="absolute left-[10%] bottom-[24%] w-[55%] h-[3px] rounded-full bg-snow/20" />
                <span className="absolute left-[10%] bottom-[14%] w-[35%] h-[3px] rounded-full bg-snow/[0.12]" />
              </span>
            )),
          )}
        </Level>

        {/* Level 0: the service the camera starts on */}
        <Level index={0} camera={camera}>
          <div className="absolute left-[7%] right-[7%] top-[12%] bottom-[26%] md:bottom-[25%] rounded-[2rem] border border-emerald-400/60 bg-[radial-gradient(70%_70%_at_50%_40%,hsl(var(--accent-500)/0.22),hsl(var(--night))_70%)] flex flex-col items-center justify-center text-center px-[6%]">
            <p className={`t-label ${LABEL_SMALL}`}>One service I own</p>
            <p className={`mt-6 t-statement text-[clamp(3rem,10vw,10rem)] leading-[0.9] ${LABEL}`}>Card on File</p>
            <p className={`mt-6 t-body text-snow/70 text-[clamp(0.9rem,1.5vw,1.25rem)] max-w-2xl ${LABEL_SMALL}`}>
              Visa and Mastercard network tokenization, issuer side. Primary owner, taken to production in 3 months.
            </p>
          </div>
        </Level>

        {/* The year and employers, and the closing words: drawn over the zoom at their own size, so
            they never show enlarged and cut off at the screen's edges while the camera pulls back */}
        <motion.div style={{ opacity: finale }} className="absolute inset-0">
          {/* Phones and tablets stack this above the platform and the closing words below it; side by
              side, a tablet's width leaves them running into the platform. On wide screens this column
              lines up with the roles below, so its line meets their rail */}
          <div className="absolute inset-x-6 md:inset-x-10 lg:inset-x-auto lg:left-[calc(max((100%_-_1400px)_/_2,0px)_+_3rem)] lg:w-[27%] top-[9%] md:top-[7%] lg:top-[18%]">
            <RollingYear progress={p} />
            <div className="relative mt-4 h-10 md:h-12">
              <motion.img
                style={{ opacity: fis }}
                src={`${base}images/fis-logo-white.png`}
                alt="FIS Global"
                width={422}
                height={178}
                className="absolute left-0 top-0 h-full w-auto"
              />
              <motion.img
                style={{ opacity: cognizant }}
                src={`${base}images/cognizant-logo-white.png`}
                alt="Cognizant"
                width={416}
                height={84}
                className="absolute left-0 top-1/2 -translate-y-1/2 h-[70%] w-auto"
              />
            </div>
            <div className="relative mt-3 min-h-[3.5em] t-body text-[15px] md:text-[17px] text-snow/75">
              <motion.p style={{ opacity: fis }} className="absolute inset-0">
                Software Engineer → Senior Software Engineer
              </motion.p>
              <motion.p style={{ opacity: cognizant }} className="absolute inset-0">
                Software Engineer, same platform, same team
              </motion.p>
            </div>
            <motion.p
              style={{ opacity: award }}
              className="mt-3 inline-flex items-center gap-2 rounded-pill border border-emerald-400/40 bg-emerald-400/10 px-3.5 py-1.5 text-[13px] text-emerald-300"
            >
              <Award className="w-3.5 h-3.5" aria-hidden="true" /> Above and Beyond Award · Q1 2024
            </motion.p>
            <motion.span
              aria-hidden="true"
              style={{ scaleY: handoff }}
              className="hidden lg:block absolute left-[10px] top-full mt-8 w-px h-screen bg-emerald-400 origin-top"
            />
          </div>
          <div className="absolute inset-x-6 md:inset-x-10 md:max-w-2xl lg:max-w-none lg:inset-x-auto lg:right-[5%] lg:w-[27%] bottom-[4%] lg:bottom-auto lg:top-[18%]">
            {/* On phones and tablets the platform's own label sits right above this; the count would crowd it */}
            <div className="hidden lg:block mb-3">
              <Step index={VIEWS - 1} />
            </div>
            <h2 className="t-statement text-4xl md:text-5xl lg:text-6xl">
              Five years,
              <br />
              one platform.
            </h2>
            <p className="mt-4 md:mt-5 t-body text-[14px] md:text-[17px] text-snow/75">
              Hired at FIS Global, recognised with an individual award, promoted to Senior Software Engineer, then{" "}
              <span className="text-snow">moved with the same platform and team to Cognizant</span>.
            </p>
          </div>
        </motion.div>

        <Caption index={0} camera={camera}>
          Card on File · one service I own
        </Caption>
        <Caption index={1} camera={camera}>
          One of 30+ Spring Boot microservices
        </Caption>
        <Caption index={2} camera={camera}>
          Behind three banking channels
        </Caption>
        <Caption index={3} camera={camera}>
          One platform, two countries
        </Caption>
      </div>
    </div>
  );
};
