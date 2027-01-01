import { setAppMode, type AppMode } from './mode';

/**
 * Which half of the app a saved title belongs to. Films and series use TMDB ids
 * ("tv-1399"), anime uses AniList ids, and the two overlap: 21 is One Piece on
 * one side and another title on the other. So a title is always side + id.
 */
export const sideOf = (m: { side?: AppMode; slug?: string }): AppMode => m.side ?? (/^(movie|tv)[_-]\d+$/i.test(m.slug ?? '') ? 'movies' : 'anime');

/** Detail and player pages read from the side that is on; switch to the title's own side before opening it. */
export const enterSide = (m: { side?: AppMode; slug?: string }) => setAppMode(sideOf(m));
