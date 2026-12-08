import type { ChessType, GameId, Side } from '@xiangqi/shared';

/** A chess piece's picture. The red seat plays White. */
export const chessArt = (side: Side, type: ChessType) => `/art/chess/${side === 'red' ? 'white' : 'black'}-${type}.svg`;
/** The piece that stands for a player: the general in Chinese chess, the king in chess. */
export const faceOf = (game: GameId, side: Side) => (game === 'chess' ? chessArt(side, 'king') : `/art/pieces/${side}-general.svg`);
/** Each game's name in the corner of its pages, in Chinese in both languages. */
export const BRAND: Record<GameId, string> = { xiangqi: '象棋', chess: '西洋棋' };
