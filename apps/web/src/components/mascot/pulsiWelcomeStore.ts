// Cosmetic, in-memory event only. No credentials, user IDs or browser storage.
let version = 0;
const listeners = new Set<() => void>();
export function announcePulsiLogin() {
  version += 1;
  for (const listener of listeners) listener();
}
export const getPulsiWelcomeVersion = () => version;
export function subscribePulsiWelcome(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
