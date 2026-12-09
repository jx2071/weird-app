import { CHAT_KEEP, type ChatMessage } from '@xiangqi/shared';

/** A room's recent messages, oldest first, up to `CHAT_KEEP`. */
export class ChatLog {
  private list: ChatMessage[] = [];
  private next = 1;

  add(key: number, name: string, text: string): ChatMessage {
    const message = { id: this.next++, key, name, text, at: Date.now() };
    this.list.push(message);
    if (this.list.length > CHAT_KEEP) this.list.shift();
    return message;
  }

  all(): ChatMessage[] { return [...this.list]; }
}

/** Something people can talk in: a room or a table. `say` returns the message and the sockets to send it to. */
export interface ChatPlace {
  readonly chat: ChatLog;
  say(id: string, text: string): { message: ChatMessage; to: string[] };
}
