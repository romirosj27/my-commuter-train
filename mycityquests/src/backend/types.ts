import type { Row, Where } from '@/core/db';
import type { ActionName } from '@/core/engine';

export interface Backend {
  /** demo: everything stays on this phone and squadmates are simulated. live: Firebase. */
  mode: 'demo' | 'live';
  onUser(cb: (uid: string | null) => void): () => void;
  signUp(email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  signOut(): Promise<void>;
  /** Every change goes through an engine action. Screens never write data directly. */
  call<T = unknown>(action: ActionName, input?: object): Promise<T>;
  watchDoc<T>(path: string, cb: (doc: T | null) => void, onError: (e: Error) => void): () => void;
  watchQuery<T>(collection: string, where: Where[], cb: (rows: Row<T>[]) => void, onError: (e: Error) => void): () => void;
}
