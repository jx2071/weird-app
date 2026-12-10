import type { GameId } from '@xiangqi/shared';

/** Every game on the site: the two-player board games, and poker, gems, mahjong and 飛行棋, which are played at a table. */
export type SiteGame = GameId | 'holdem' | 'gems' | 'mahjong' | 'flight';

/** Each game's lobby. Its rooms live under it. */
export const GAME_PATH: Record<SiteGame, string> = { xiangqi: '/game/chinesechess', chess: '/game/chess', gomoku: '/game/gomoku', holdem: '/game/holdem', gems: '/game/gems', mahjong: '/game/mahjong', flight: '/game/flight' };
/** The status page: every public room open now. */
export const ROOMS_PATH = '/rooms';
export const roomPath = (game: SiteGame, code: string) => `${GAME_PATH[game]}/room/${code}`;

/** The site's name, on the main page and in its tab. Each game keeps its own name on its pages. */
export const SITE = '奇怪的APP';
