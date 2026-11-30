import Elias, { type EliasBook } from "@/components/ui/elias-author-hero";
import { PROFILE } from "@/data/profile";
import { posts } from "@/data/writing";
import { monthYear } from "@/lib/format";

/**
 * An editorial page about me before "Let's talk", built on the Elias author block: my name, the hero's headline
 * and tagline, my early essays as a shelf of books, and the principles from "How I think" typed out as a letter
 * to tomorrow. Every fact comes from the site's data; only the labels are written here.
 */

// Each essay's cover: one of the block's pastel illustrations, with its paper, type and spine
const COVERS: Pick<EliasBook, "art" | "colors">[] = [
  { art: "path", colors: { cover: "#e2daf0", type: "#171412", spine: "#b4a6d8" } },
  { art: "days", colors: { cover: "#d3e6f1", type: "#171412", spine: "#a3c8de" } },
  { art: "sunrise", colors: { cover: "#f8dccb", type: "#171412", spine: "#ff9f80" } },
];

const books: EliasBook[] = [...posts]
  .sort((a, b) => b.published.localeCompare(a.published))
  .map((post, index) => ({
    ...COVERS[index % COVERS.length],
    label: monthYear(`${post.published}T00:00:00Z`),
    title: post.title,
    spine: post.cover.join(" "),
    coverLines: post.cover,
    topics: ["Essay", "Medium"],
    chapter: "The takeaway",
    chapterTitle: "In short",
    text: post.takeaway,
    href: post.url,
  }));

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
    books={books}
    bookCard={{ href: PROFILE.links.medium, open: "Open", close: "Close and show the next essay", folio: "1" }}
    letter={{
      eyebrow: "How I think",
      greeting: "Dear tomorrow,",
      stamp: "Signed",
      postmark: PROFILE.city.split(",")[0],
      seal: PROFILE.first.charAt(0),
      sealing: "Sealed for tomorrow",
      messages: PROFILE.principles.map((principle) => principle.note),
      counter: "Note",
    }}
    socialLinks={[
      { label: "LinkedIn", href: PROFILE.links.linkedin },
      { label: "GitHub", href: PROFILE.links.github },
      { label: "Medium", href: PROFILE.links.medium },
      { label: "Instagram", href: PROFILE.links.instagram },
    ]}
  />
);

export default NotesSection;
