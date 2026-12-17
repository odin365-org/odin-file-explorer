import {
  connections as api,
  type S3ConnectionConfig,
  type S3ConnectionInput,
  type S3Provider,
} from '#lib/api/index.ts';

export type { S3ConnectionConfig, S3ConnectionInput, S3Provider };

/** Saved S3 connections. Secrets never reach the frontend. */
class Connections {
  list = $state.raw<S3ConnectionConfig[]>([]);
  /** Connections whose server did not answer the last time we tried (sidebar warning). */
  unreachable = $state.raw<ReadonlySet<string>>(new Set());

  async load(): Promise<void> {
    this.list = await api.listConnections();
  }

  byId(id: string): S3ConnectionConfig | undefined {
    return this.list.find((c) => c.id === id);
  }

  name(id: string): string {
    return this.byId(id)?.name ?? id;
  }

  /** Record whether the server answered, after a listing or a test. */
  setReachable(id: string, reachable: boolean): void {
    if (this.unreachable.has(id) !== reachable) return;
    const next = new Set(this.unreachable);
    if (reachable) next.delete(id);
    else next.add(id);
    this.unreachable = next;
  }

  async save(input: S3ConnectionInput, id: string | null): Promise<S3ConnectionConfig> {
    const saved = id ? await api.updateConnection(id, input) : await api.addConnection(input);
    await this.load();
    return saved;
  }

  test(input: S3ConnectionInput, id: string | null): Promise<void> {
    return api.testConnection(input, id ?? undefined);
  }

  async remove(id: string): Promise<void> {
    await api.removeConnection(id);
    await this.load();
  }
}

export const connections = new Connections();
