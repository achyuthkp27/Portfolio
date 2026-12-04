import { Fragment } from "react";
import { m } from "framer-motion";
import { reveal, useElias, useIntroStarted, useReduce } from "./shared";

export const SocialLinks = () => {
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
