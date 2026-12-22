export type Where = [field: string, op: '==' | 'array-contains', value: unknown];
export interface Row<T> { id: string; data: T }

/**
 * The small slice of a document database the engine needs. As in Firestore, a
 * transaction must do all of its reads before its first write.
 */
export interface Tx {
  get<T>(path: string): Promise<T | undefined>;
  find<T>(collection: string, where: Where[]): Promise<Row<T>[]>;
  set(path: string, data: object): void;
  del(path: string): void;
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** In-memory store used by demo mode and the tests. */
export class MemoryDb {
  private docs: Map<string, object>;
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<() => void>();
  onCommit?: () => void;

  constructor(initial: Record<string, object> = {}) {
    this.docs = new Map(Object.entries(initial));
  }

  dump(): Record<string, object> {
    return Object.fromEntries(this.docs);
  }

  get<T>(path: string): T | undefined {
    return clone(this.docs.get(path) as T | undefined);
  }

  find<T>(collection: string, where: Where[]): Row<T>[] {
    const depth = collection.split('/').length + 1;
    const rows: Row<T>[] = [];
    for (const [path, doc] of this.docs) {
      if (!path.startsWith(collection + '/') || path.split('/').length !== depth) continue;
      const hit = where.every(([field, op, value]) => {
        const actual = (doc as Record<string, unknown>)[field];
        return op === '==' ? actual === value : Array.isArray(actual) && actual.includes(value);
      });
      if (hit) rows.push({ id: path.slice(collection.length + 1), data: clone(doc as T) });
    }
    return rows;
  }

  /** Transactions run one at a time, and a failed one changes nothing. */
  run<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    const job = this.queue.then(async () => {
      const writes: [string, object | null][] = [];
      const guard = () => {
        if (writes.length) throw new Error('Transaction read after write');
      };
      const result = await fn({
        get: async (p) => (guard(), this.get(p)),
        find: async (c, w) => (guard(), this.find(c, w)),
        set: (p, d) => void writes.push([p, clone(d)]),
        del: (p) => void writes.push([p, null]),
      });
      for (const [p, d] of writes) d ? this.docs.set(p, d) : this.docs.delete(p);
      if (writes.length) {
        this.onCommit?.();
        this.listeners.forEach((l) => l());
      }
      return result;
    });
    this.queue = job.catch(() => {});
    return job;
  }

  watch(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }
}
