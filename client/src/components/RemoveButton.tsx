import { useText } from '../lib/i18n.ts';
import { socket } from '../lib/socket.ts';

type RemoveEvent = 'room:remove' | 'table:remove' | 'gems:remove' | 'mj:remove' | 'fly:remove';

/**
 * The host's remove. In the waiting room (`anytime`) it is on everyone else; during a game only on someone
 * away for two minutes or more, and it counts as them leaving. They can still come back with the code.
 */
export function RemoveButton({ person, host, event, anytime = false }: {
  person: { key: number; name: string; connected: boolean }; host: boolean; event: RemoveEvent; anytime?: boolean;
}) {
  const t = useText();
  if (!host || (person.connected && !anytime)) return null;
  const send = socket.emit as unknown as (e: RemoveEvent, key: number) => void;
  return (
    <button type="button" className="kick" aria-label={t.removeWho(person.name)} onClick={() => send.call(socket, event, person.key)}>{t.remove}</button>
  );
}
