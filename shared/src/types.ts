export type Side = 'red' | 'black';
export type PieceType = 'general' | 'advisor' | 'elephant' | 'chariot' | 'horse' | 'cannon' | 'soldier';
export interface Piece { id: string; side: Side; type: PieceType }

/** 90 points, row by row. Index = row * 9 + column. Row 0 is Black's back row, row 9 is Red's. */
export type Board = readonly (Piece | null)[];

export const other = (side: Side): Side => (side === 'red' ? 'black' : 'red');
export const colOf = (i: number) => i % 9;
export const rowOf = (i: number) => Math.floor(i / 9);
