import type { ChessType, GameId, Side } from '@xiangqi/shared';
import type { SiteGame } from './paths.ts';

/** A chess piece's picture. The red seat plays White. */
export const chessArt = (side: Side, type: ChessType) => `/art/chess/${side === 'red' ? 'white' : 'black'}-${type}.svg`;
/** The piece that stands for a player: the general in Chinese chess, the king in chess. */
export const faceOf = (game: GameId, side: Side) => (game === 'chess' ? chessArt(side, 'king')
  : game === 'gomoku' ? `/art/gomoku/${side === 'red' ? 'black' : 'white'}.svg` : `/art/pieces/${side}-general.svg`);
/** Each game's name in the corner of its pages, in Chinese in both languages. */
export const BRAND: Record<SiteGame, string> = { xiangqi: '象棋', chess: '西洋棋', gomoku: '五子棋', holdem: '德州撲克', gems: '寶石', mahjong: '麻將', flight: '飛行棋' };
/** The pair of aces that stands for poker in its lobby. */
export const POKER_ART = ['/art/poker/ace-spades.svg', '/art/poker/ace-hearts.svg'] as const;
/** A ruby and an emerald that stand for Gems in its lobby. */
export const GEMS_ART = ['/art/gems/ruby.svg', '/art/gems/emerald.svg'] as const;
/** A 中 and a 發 that stand for mahjong in its lobby. */
export const MAHJONG_ART = ['/art/mahjong/zhong.svg', '/art/mahjong/fa.svg'] as const;
/** A red and a blue plane that stand for 飛行棋 in its lobby. */
export const FLIGHT_ART = ['/art/flight/plane-red.svg', '/art/flight/plane-blue.svg'] as const;
