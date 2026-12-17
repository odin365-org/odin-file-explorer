import { system } from '#lib/api/index.ts';
import type { AvailableUpdate } from '#lib/api/system.ts';

export type UpdateStatus = 'idle' | 'checking' | 'current' | 'available' | 'installing';

/** App version and signed updates from GitHub Releases. */
class Updates {
  version = $state('');
  status = $state<UpdateStatus>('idle');
  available = $state.raw<AvailableUpdate | null>(null);
  /** Download progress while installing, 0..1. */
  progress = $state(0);
  /** When the last check finished, epoch ms. */
  checkedAt = $state<number | null>(null);

  async loadVersion(): Promise<void> {
    this.version = await system.appVersion();
  }

  async check(): Promise<AvailableUpdate | null> {
    this.status = 'checking';
    try {
      this.available = await system.checkForUpdate();
      this.status = this.available ? 'available' : 'current';
      this.checkedAt = Date.now();
      return this.available;
    } catch (err) {
      this.status = 'idle';
      throw err;
    }
  }

  /** Download, install and restart. Only returns if something fails. */
  async install(): Promise<void> {
    const update = this.available;
    if (!update) return;
    this.status = 'installing';
    this.progress = 0;
    try {
      await update.install((fraction) => (this.progress = fraction));
    } catch (err) {
      this.status = 'available';
      throw err;
    }
  }
}

export const updates = new Updates();
