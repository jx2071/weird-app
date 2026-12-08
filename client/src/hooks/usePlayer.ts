import { useState } from 'react';
import { DEFAULT_NAME, MAX_NAME, type Identity } from '@xiangqi/shared';

const NAME = 'xiangqi.name';
const ID = 'xiangqi.playerId';

/** One per browser, so closing the tab keeps your seat. To play yourself, use an incognito window. */
function playerId(): string {
  let id = localStorage.getItem(ID);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(ID, id);
  }
  return id;
}
const savedName = () => localStorage.getItem(NAME) || DEFAULT_NAME;

export const identity = (): Identity => ({ playerId: playerId(), name: savedName() });

export function usePlayerName() {
  const [name, setName] = useState(savedName);
  const save = (value: string) => {
    const clean = value.trim().slice(0, MAX_NAME) || DEFAULT_NAME;
    localStorage.setItem(NAME, clean);
    setName(clean);
    return clean;
  };
  return { name, save };
}
