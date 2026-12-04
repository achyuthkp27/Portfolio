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

import { LazyMotion, domAnimation } from "framer-motion";
// Injected by the component, as before, rather than bundled into the site's global stylesheet
import BLOCK_CSS from "./elias.css?raw";
import { AuthorSection } from "./AuthorSection";
import { DEFAULT_MOTION, EliasContext, type EliasContextValue } from "./shared";
import type { EliasProps } from "./types";

export type { EliasEssay, EliasMotion, EliasProps, EliasQuestions, EliasShape, EliasSocialLink } from "./types";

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
