import { useEffect, useRef, useState } from 'react';
import { MessagesSquare, SendHorizontal } from 'lucide-react';
import { CHAT_KEEP, MAX_CHAT, type ChatMessage } from '@xiangqi/shared';
import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { quietGlass } from '../ui/glass.ts';
import { Dialog } from './Dialog.tsx';

/** How many lines the 弹幕 can run in, and how long one takes to cross the screen. */
const LANES = 5;
const CROSS_MS = 8000;

interface Flying { message: ChatMessage; lane: number }

/** Each new message goes in the lane that has been free the longest, so lines rarely run into each other. */
function useLanes() {
  const last = useRef<number[]>(Array(LANES).fill(0));
  return () => {
    let lane = 0;
    for (let i = 1; i < LANES; i++) if (last.current[i]! < last.current[lane]!) lane = i;
    last.current[lane] = Date.now();
    return lane;
  };
}

/**
 * Room chat, the same in every game: a bar to type in at the bottom corner, a history of the room's recent messages,
 * and each new message crossing the top of the screen as a 弹幕.
 */
export function Chat({ code, yourKey }: { code: string; yourKey: number }) {
  const t = useText();
  const [log, setLog] = useState<ChatMessage[]>([]);
  const [flying, setFlying] = useState<Flying[]>([]);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const lane = useLanes();

  useEffect(() => {
    const load = () => socket.emit('chat:history', list => {
      setLog(list);
      // What was said before you came in is history, not news.
      setSeen(s => Math.max(s, list.at(-1)?.id ?? 0));
    });
    load();
    const heard = (m: ChatMessage) => {
      setLog(l => [...l.filter(x => x.id !== m.id), m].slice(-CHAT_KEEP));
      setFlying(f => [...f, { message: m, lane: lane() }]);
    };
    // Back from a dropped connection: the room has rejoined by now, so catch up on what was missed.
    const back = () => setTimeout(load, 1000);
    socket.on('chat:message', heard);
    socket.on('connect', back);
    return () => { socket.off('chat:message', heard); socket.off('connect', back); };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const newest = log.at(-1)?.id ?? 0;
  useEffect(() => { if (open) setSeen(newest); }, [open, newest]);
  const unread = log.filter(m => m.id > seen && m.key !== yourKey).length;

  const send = () => {
    const said = text.trim();
    if (!said) return;
    socket.emit('chat:send', said);
    setText('');
  };
  const landed = (id: number) => setFlying(f => f.filter(x => x.message.id !== id));

  return (
    <>
      <div className="chatspace" aria-hidden="true" />
      <div className="danmaku" aria-hidden="true">
        {flying.map(({ message: m, lane: n }) => (
          <p key={m.id} className={m.key === yourKey ? 'dm mine' : 'dm'} style={{ top: n * 36, animationDuration: `${CROSS_MS}ms` }}
            onAnimationEnd={() => landed(m.id)}><b>{m.name}</b>{m.text}</p>
        ))}
      </div>
      <form className="chatdock" onSubmit={e => { e.preventDefault(); send(); }}>
        <input type="text" value={text} maxLength={MAX_CHAT} enterKeyHint="send" placeholder={t.chat.say} aria-label={t.chat.say}
          onChange={e => setText(e.target.value)} />
        <button type="submit" className="chatbtn" disabled={!text.trim()} aria-label={t.chat.send}><SendHorizontal size={18} strokeWidth={1.75} /></button>
        <button type="button" className="chatbtn" aria-label={unread ? t.chat.historyNew(unread) : t.chat.history} onClick={() => setOpen(true)}>
          <MessagesSquare size={18} strokeWidth={1.75} />{unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}
        </button>
      </form>
      {open && <ChatHistory log={log} yourKey={yourKey} onClose={() => setOpen(false)} />}
    </>
  );
}

function ChatHistory({ log, yourKey, onClose }: { log: ChatMessage[]; yourKey: number; onClose: () => void }) {
  const t = useText();
  const list = useRef<HTMLOListElement>(null);
  // Open at the newest message, and follow new ones while open.
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [log.length]);
  const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <Dialog title={t.chat.history} onClose={onClose}>
      {log.length === 0
        ? <p className="chatempty">{t.chat.empty}</p>
        : (
          <ol className="chatlog" ref={list}>
            {log.map(m => (
              <li key={m.id} className={m.key === yourKey ? 'mine' : undefined}>
                <div><b>{m.key === yourKey ? t.chat.you : m.name}</b><time dateTime={new Date(m.at).toISOString()}>{time(m.at)}</time></div>
                <p>{m.text}</p>
              </li>
            ))}
          </ol>
        )}
      <GlassButton material="tinted" className={quietGlass} onClick={onClose}>{t.close}</GlassButton>
    </Dialog>
  );
}
