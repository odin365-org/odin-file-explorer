import {
  transfers as api,
  type ConflictPolicy,
  type Location,
  type TransferInfo,
} from '#lib/api/index.ts';
import { parentOf } from '#lib/utils/paths.ts';

export type { ConflictPolicy, TransferInfo };

const isActive = (t: TransferInfo) => t.state.status === 'queued' || t.state.status === 'running';
const isConflict = (t: TransferInfo) => t.state.status === 'conflict';
const isFinished = (t: TransferInfo) => !isActive(t) && !isConflict(t);

type FinishedListener = (info: TransferInfo) => void;

/** Ignore samples closer than this; progress events can arrive in bursts. */
const RATE_SAMPLE_MS = 250;
/** Weight of the newest sample in the smoothed speed. */
const RATE_SMOOTHING = 0.3;

/** Mirror of the backend transfer queue, kept current by backend events. */
class Transfers {
  #items = $state.raw(new Map<string, TransferInfo>());
  #listening = false;
  #listeners = new Set<FinishedListener>();
  #openWhenDone = new Set<string>();
  /** Smoothed bytes per second of running transfers. */
  #rates = $state.raw(new Map<string, number>());
  #samples = new Map<string, { at: number; bytes: number }>();

  /** Newest first. */
  list = $derived([...this.#items.values()].reverse());
  active = $derived(this.list.filter(isActive));
  conflicts = $derived(this.list.filter(isConflict).reverse());
  hasFinished = $derived(this.list.some(isFinished));
  failed = $derived(this.list.filter((t) => t.state.status === 'failed'));

  /** Overall progress of active transfers with a known size, 0..1. */
  progress = $derived.by(() => {
    let total = 0;
    let done = 0;
    for (const t of this.active) {
      if (t.total === null) continue;
      total += t.total;
      done += t.transferred;
    }
    return total > 0 ? done / total : 0;
  });

  async init(): Promise<void> {
    if (this.#listening) return;
    this.#listening = true;
    await api.onTransferUpdate((info) => this.#upsert(info));
    for (const info of await api.listTransfers()) this.#upsert(info);
  }

  /** Called once for every transfer that reaches done, skipped, cancelled or failed. */
  onFinished(listener: FinishedListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Remember to open the downloaded file with its default app once it is done. */
  openWhenDone(id: string): void {
    this.#openWhenDone.add(id);
  }

  /** Was this transfer marked to be opened? Consumes the mark. */
  takeOpenRequest(id: string): boolean {
    return this.#openWhenDone.delete(id);
  }

  /** Bytes per second of a running transfer, once there is enough to tell. */
  rate(id: string): number | null {
    return this.#rates.get(id) ?? null;
  }

  #upsert(info: TransferInfo): void {
    const previous = this.#items.get(info.id);
    const next = new Map(this.#items);
    next.set(info.id, info);
    this.#items = next;
    this.#trackRate(info);
    if (isFinished(info) && (!previous || !isFinished(previous))) {
      for (const listener of this.#listeners) listener(info);
      if (info.state.status !== 'done') this.#openWhenDone.delete(info.id);
    }
  }

  #trackRate(info: TransferInfo, now = performance.now()): void {
    if (info.state.status !== 'running') {
      this.#samples.delete(info.id);
      if (this.#rates.has(info.id)) {
        const rates = new Map(this.#rates);
        rates.delete(info.id);
        this.#rates = rates;
      }
      return;
    }
    const last = this.#samples.get(info.id);
    if (!last) {
      this.#samples.set(info.id, { at: now, bytes: info.transferred });
      return;
    }
    if (now - last.at < RATE_SAMPLE_MS) return;
    this.#samples.set(info.id, { at: now, bytes: info.transferred });
    const sample = Math.max(0, info.transferred - last.bytes) / ((now - last.at) / 1000);
    const previous = this.#rates.get(info.id);
    const rate = previous === undefined ? sample : previous + RATE_SMOOTHING * (sample - previous);
    this.#rates = new Map(this.#rates).set(info.id, rate);
  }

  /** Queue one transfer per source file into `targetDir`. Returns the started transfers. */
  async start(
    sources: Location[],
    targetDir: Location,
    onError: (e: unknown) => void,
  ): Promise<TransferInfo[]> {
    const started: TransferInfo[] = [];
    for (const source of sources) {
      try {
        const info = await api.enqueueTransfer({ source, targetDir, policy: 'ask' });
        this.#upsert(info);
        started.push(info);
      } catch (e) {
        onError(e);
      }
    }
    return started;
  }

  /** Start a failed or cancelled transfer again, into the same folder. */
  async retry(info: TransferInfo, onError: (e: unknown) => void): Promise<void> {
    const targetDir = parentOf(info.target);
    if (!targetDir) return;
    const started = await this.start([info.source], targetDir, onError);
    if (started.length > 0) this.remove(info.id);
  }

  /** Drop one finished transfer from the list. */
  remove(id: string): void {
    const next = new Map(this.#items);
    next.delete(id);
    this.#items = next;
  }

  cancel(id: string): Promise<void> {
    return api.cancelTransfer(id);
  }

  resolve(id: string, policy: ConflictPolicy): Promise<void> {
    return api.resolveTransfer(id, policy);
  }

  /** Answer every waiting conflict the same way. */
  async resolveAll(policy: ConflictPolicy): Promise<void> {
    await Promise.all(this.conflicts.map((t) => api.resolveTransfer(t.id, policy)));
  }

  async clearFinished(): Promise<void> {
    await api.clearFinishedTransfers();
    const next = new Map([...this.#items].filter(([, t]) => !isFinished(t)));
    this.#items = next;
  }
}

export const transfers = new Transfers();
