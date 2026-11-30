import Elias, { type EliasEssay, type EliasShape } from "@/components/ui/elias-author-hero";
import { PROFILE } from "@/data/profile";
import { posts } from "@/data/writing";
import { openChat } from "@/lib/chat";
import { monthYear } from "@/lib/format";

/**
 * An editorial page about me before "Let's talk", built on the Elias author block: my name, the hero's headline
 * and tagline, my early essays as sculptures of points, and questions that open Ask AI and get answered there. Every fact comes from the site's data; only the labels are written here.
 */

// What each essay's points gather into, by address: a private tunnel, three nested spaces, and fields inside fields
const SHAPES: [address: string, shape: EliasShape][] = [
  ["vpn", "tunnel"],
  ["reality", "rooms"],
  ["artificial-intelligence", "layers"],
];

const essays: EliasEssay[] = [...posts]
  .sort((a, b) => b.published.localeCompare(a.published))
  .map((post) => ({
    label: post.cover.join(" "),
    title: post.title,
    details: [monthYear(`${post.published}T00:00:00Z`), "Medium"],
    shape: SHAPES.find(([address]) => post.url.includes(address))?.[1] ?? "layers",
    href: post.url,
  }));

// Not answered in Notes itself, and different from the chat's own suggestions; the assistant knows all three
const QUESTIONS = [
  "How does Achyuth keep banking AI safe?",
  "How did Achyuth stop duplicate alerts?",
  "How does Kairo work with no network?",
];

const NotesSection = () => (
  <Elias
    id="notes"
    name={{ first: PROFILE.first, last: PROFILE.surname }}
    intro={{ roles: [PROFILE.title, "Backend & AI"], headline: [...PROFILE.headline], description: PROFILE.tagline }}
    portrait={{
      src: `${import.meta.env.BASE_URL}images/notes-portrait-2.webp`,
      // The figure sits right of centre, with clear space on its left, so the introduction beside it never runs
      // onto the coat
      width: 1205,
      height: 1512,
      alt: `${PROFILE.first} ${PROFILE.surname}`,
    }}
    essays={essays}
    questions={{ eyebrow: "Ask my AI", items: QUESTIONS, action: "Get the answer", onAsk: openChat }}
    socialLinks={[
      { label: "LinkedIn", href: PROFILE.links.linkedin },
      { label: "GitHub", href: PROFILE.links.github },
      { label: "Medium", href: PROFILE.links.medium },
      { label: "Instagram", href: PROFILE.links.instagram },
    ]}
  />
);

export default NotesSection;
