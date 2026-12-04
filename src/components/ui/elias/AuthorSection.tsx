import { useEffect, useId, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { animate, m, useMotionTemplate, useMotionValue, useSpring, useTransform } from "framer-motion";
import type { MotionStyle } from "framer-motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { FINE_POINTER } from "@/lib/viewport";
import { AuthorIntro } from "./AuthorIntro";
import { FeaturedEssay } from "./FeaturedEssay";
import { Questions } from "./Questions";
import { RisingWord } from "./RisingWord";
import { SocialLinks } from "./SocialLinks";
import {
  cn,
  EASE,
  IntroContext,
  NAME_FONT,
  nameFontReady,
  OnScreenContext,
  reveal,
  useElias,
  useReduce,
} from "./shared";

// The wide composition, where the layers line up exactly and the spotlight runs
const COMPOSITION = "(min-width: 1024px) and (min-aspect-ratio: 5/4)";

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
export const AuthorSection = ({ id, className }: { id?: string; className?: string }) => {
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
  // The cursor's depth effect runs with a mouse or trackpad only (FINE_POINTER, from lib/viewport)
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
