/** Where the user likes to stand on the platform, remembered per trip and company. */
export const STAND = { front: "the front", middle: "the middle", back: "the back" } as const;
export type Stand = keyof typeof STAND;

const key = (from: string, to: string, operator: string) => `stand:${from}-${to}-${operator}`;

export function readStand(from: string, to: string, operator: string): Stand | null {
  const saved = localStorage.getItem(key(from, to, operator));
  return saved && saved in STAND ? (saved as Stand) : null;
}

export function saveStand(from: string, to: string, operator: string, stand: string) {
  if (stand) localStorage.setItem(key(from, to, operator), stand);
  else localStorage.removeItem(key(from, to, operator));
}
