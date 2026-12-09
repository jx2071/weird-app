import {
  applyMove, chessApply, gomokuOutcome, gomokuPlay, gomokuStart, type GomokuPosition, chessInCheck, chessIsLegal, chessOutcome, chessStart, hasLegalMove, isInCheck, legalMoves, other, startingBoard,
  type Board, type ChessPosition, type EndReason, type GameId, type Move, type RoomView, type Side,
} from '@xiangqi/shared';

export type Outcome = { winner: Side | null; reason: EndReason };

/** What a room needs to know about the game it hosts. Positions are kept whole, so undo just steps back. */
export interface Engine<P> {
  /** How many squares or points a move can name. */
  squares: number;
  start(): P;
  turn(pos: P): Side;
  /** The next position, or null when the move is not allowed. */
  play(pos: P, move: Move): P | null;
  inCheck(pos: P): boolean;
  /** How the game ended on reaching `pos`, given the positions before it. Null while it goes on. */
  outcome(pos: P, earlier: readonly P[]): Outcome | null;
  /** The game's own part of what people are told. */
  view(pos: P): Pick<RoomView, 'game' | 'board'> & Partial<Pick<Extract<RoomView, { game: 'chess' }>, 'castling' | 'ep'>>;
}

interface XiangqiPosition { board: Board; turn: Side }

const xiangqi: Engine<XiangqiPosition> = {
  squares: 90,
  start: () => ({ board: startingBoard(), turn: 'red' }),
  turn: pos => pos.turn,
  play: ({ board, turn }, { from, to, promote }) => {
    if (promote !== undefined || board[from]?.side !== turn || !legalMoves(board, from).includes(to)) return null;
    return { board: applyMove(board, { from, to }), turn: other(turn) };
  },
  inCheck: pos => isInCheck(pos.board, pos.turn),
  // A side with no legal move loses, whether or not it is in check.
  outcome: pos => (hasLegalMove(pos.board, pos.turn) ? null
    : { winner: other(pos.turn), reason: isInCheck(pos.board, pos.turn) ? 'checkmate' : 'stalemate' }),
  view: pos => ({ game: 'xiangqi', board: pos.board }),
};

const chess: Engine<ChessPosition> = {
  squares: 64,
  start: chessStart,
  turn: pos => pos.turn,
  play: (pos, move) => (chessIsLegal(pos, move) ? chessApply(pos, move) : null),
  inCheck: chessInCheck,
  outcome: chessOutcome,
  view: pos => ({ game: 'chess', board: pos.board, castling: pos.castling, ep: pos.ep }),
};

// 五子棋: a move places a stone on its `to` point, and `from` names the same point.
const gomoku: Engine<GomokuPosition> = {
  squares: 225,
  start: gomokuStart,
  turn: pos => pos.turn,
  play: (pos, { from, to, promote }) => (promote !== undefined || from !== to ? null : gomokuPlay(pos, to)),
  inCheck: () => false,
  outcome: gomokuOutcome,
  view: pos => ({ game: 'gomoku', board: pos.board }),
};

// Each room only ever passes an engine its own positions.
export const ENGINES: Record<GameId, Engine<unknown>> = { xiangqi: xiangqi as Engine<unknown>, chess: chess as Engine<unknown>, gomoku: gomoku as Engine<unknown> };
