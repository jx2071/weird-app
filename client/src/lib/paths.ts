import type { GameId } from '@xiangqi/shared';

/** Every game on the site: the two-player board games, and poker, which is played at a table. */
export type SiteGame = GameId | 'holdem';

/** Each game's lobby. Its rooms live under it. */
export const GAME_PATH: Record<SiteGame, string> = { xiangqi: '/game/chinesechess', chess: '/game/chess', holdem: '/game/holdem' };
export const roomPath = (game: SiteGame, code: string) => `${GAME_PATH[game]}/room/${code}`;

/** The site's name, on the main page and in its tab. Each game keeps its own name on its pages. */
export const SITE = '奇怪的APP';
