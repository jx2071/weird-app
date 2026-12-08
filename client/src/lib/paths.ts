import type { GameId } from '@xiangqi/shared';

/** Each game's lobby. Its rooms live under it. */
export const GAME_PATH: Record<GameId, string> = { xiangqi: '/game/chinesechess', chess: '/game/chess' };
export const roomPath = (game: GameId, code: string) => `${GAME_PATH[game]}/room/${code}`;

/** The site's name, on the main page and in its tab. Each game keeps its own name on its pages. */
export const SITE = '奇怪的APP';
