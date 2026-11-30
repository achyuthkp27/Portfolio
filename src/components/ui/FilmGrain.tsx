/**
 * Film grain over the whole page, after patrickjane.framer.website: one even layer over every section and panel.
 * Never cut holes in it. It sits above everything, so a hole's edge shows as a line across whatever is under it.
 */
export const FilmGrain = () => (
  <div
    aria-hidden="true"
    className="film-grain"
    style={{ backgroundImage: `url(${import.meta.env.BASE_URL}images/noise.webp)` }}
  />
);
