/** Shapes returned by the MewTV server (same as the website's MediaItem / MediaDetail). */

export type ContentType = 'tv' | 'movie';

export interface MediaItem {
  id: string;
  slug?: string;
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  bannerUrl?: string | null;
  logoUrl?: string | null;
  contentType: ContentType;
  releaseYear: number | null;
  rating: number;
  genres: string[];
  anilistId?: number;
  subEpisodes?: number;
  dubEpisodes?: number;
  format?: string;
  status?: string;
  duration?: string;
  quality?: string;
  voteCount?: number;
  releaseDate?: string | null;
}

export interface HeroSlide {
  id: string;
  slug?: string;
  title: string;
  overview: string;
  backdropUrl: string | null;
  posterUrl?: string | null;
  logoUrl?: string | null;
  contentType: ContentType;
  releaseYear?: number;
  rating?: number;
  duration?: string;
  genres?: string[];
  ageRating?: string;
}

export interface HomeRow {
  key: string;
  title: string;
  subtitle: string;
  layout: 'poster' | 'landscape';
  items: MediaItem[];
}

export interface HomeData {
  hero: HeroSlide[];
  trending: MediaItem[];
  discover: { key: string; label: string; items: MediaItem[] }[];
  showcase: { title: string; items: MediaItem[] }[];
  rows: HomeRow[];
}

export interface CastMember {
  id: string | number;
  name: string;
  character: string;
  role?: string | null;
  profileUrl: string | null;
  characterImage?: string | null;
}

export interface EpisodeItem {
  id: string;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  stillUrl: string | null;
  airDate: string | null;
  voteAverage?: number;
  duration?: string;
}

export interface SeasonItem {
  id: string;
  seasonNumber: number;
  name: string;
  overview?: string;
  airDate?: string | null;
  episodeCount: number;
  posterUrl: string | null;
  episodes?: EpisodeItem[];
}

export interface MediaDetail extends MediaItem {
  tagline?: string | null;
  titleRomaji?: string;
  titleNative?: string;
  titleEnglish?: string;
  malId?: number | null;
  runtimeMinutes?: number | null;
  numberOfSeasons?: number;
  trailerKey?: string | null;
  nextAirTime?: string | number | null;
  studios?: string[];
  cast?: CastMember[];
  similar?: MediaItem[];
  seasons?: SeasonItem[];
  numberOfEpisodes?: number;
  nextAirEp?: number | null;
}

export interface DetailResponse {
  media: MediaDetail;
  season: SeasonItem | null;
}

export interface SearchResponse {
  results: MediaItem[];
  page?: number;
  totalPages?: number;
}

export interface AppVersion {
  latest: string;
  minRequired: string;
  message?: string;
  androidUrl?: string;
  iosUrl?: string;
}
