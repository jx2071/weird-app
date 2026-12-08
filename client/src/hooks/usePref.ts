import { useState } from 'react';

/** A choice saved in this browser, such as piece hints or sound. */
export function usePref<T extends string>(key: string, choices: readonly T[], fallback: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = localStorage.getItem(key);
    return choices.includes(saved as T) ? (saved as T) : fallback;
  });
  const save = (next: T) => { localStorage.setItem(key, next); setValue(next); };
  return [value, save] as const;
}
