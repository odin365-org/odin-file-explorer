import { fs, type Place, type PlaceKind } from '#lib/api/index.ts';

export type { PlaceKind };

/** Quick-access places in the sidebar (home, user folders, drives). */
class Places {
  list = $state.raw<Place[]>([]);

  async load(): Promise<void> {
    this.list = await fs.places();
  }

  get home(): Place | undefined {
    return this.list.find((p) => p.kind === 'home') ?? this.list[0];
  }

  get downloads(): Place | undefined {
    return this.list.find((p) => p.kind === 'downloads');
  }
}

export const places = new Places();
