/** Room chat: what anyone in a room says. Each message also crosses the screen as a 弹幕. */
export interface ChatMessage {
  id: number;
  /** The speaker's key in the room, so your own lines can be told apart. */
  key: number;
  name: string;
  text: string;
  /** Milliseconds since 1970, from the server. */
  at: number;
}

/** The longest message, in characters. */
export const MAX_CHAT = 120;
/** How many messages a room keeps for its history. */
export const CHAT_KEEP = 100;
