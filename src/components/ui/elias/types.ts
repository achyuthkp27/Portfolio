/** The Elias hero's public props. */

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

export type Overrides<T> = { [K in keyof T]?: T[K] extends object ? Partial<T[K]> : T[K] };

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
