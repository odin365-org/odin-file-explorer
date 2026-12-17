/**
 * A fake Tauri backend for end-to-end tests and screenshots in a normal browser.
 * Injected with `page.addInitScript` before the app loads. It implements the same
 * commands as src-tauri over an in-memory file system and one S3 connection.
 * Tests can read `window.__odinMock` (calls, files) and simulate OS file drags.
 */
(() => {
  const DAY = 86_400_000;
  const NOW = Date.UTC(2026, 11, 17, 14, 0);
  const HOME = '/Users/adnan';
  const locale = window.__ODIN_MOCK_LOCALE__ ?? 'bs-BA';

  /** dirPath -> array of entries. Local paths are absolute; S3 keys end with "/" for folders. */
  const local = new Map();
  const s3 = new Map();

  function entry(dir, name, kind, size, ageDays, source) {
    const path =
      source === 's3'
        ? `${dir}${name}${kind === 'dir' ? '/' : ''}`
        : `${dir === '/' ? '' : dir}/${name}`;
    return {
      name,
      path,
      kind,
      size: kind === 'dir' ? null : size,
      modifiedMs: NOW - ageDays * DAY,
      hidden: name.startsWith('.'),
    };
  }

  function add(map, source, dir, items) {
    const list = map.get(dir) ?? [];
    for (const [name, kind, size, age] of items) {
      const e = entry(dir, name, kind, size, age, source);
      list.push(e);
      if (kind === 'dir' && !map.has(e.path)) map.set(e.path, []);
    }
    map.set(dir, list);
  }

  add(local, 'local', '/', [
    ['Users', 'dir', 0, 300],
    ['Applications', 'dir', 0, 30],
  ]);
  add(local, 'local', '/Users', [['adnan', 'dir', 0, 300]]);
  add(local, 'local', HOME, [
    ['Desktop', 'dir', 0, 1],
    ['Documents', 'dir', 0, 2],
    ['Downloads', 'dir', 0, 0.1],
    ['Pictures', 'dir', 0, 12],
    ['Projekti', 'dir', 0, 4],
    ['.config', 'dir', 0, 40],
    ['.zshrc', 'file', 1_204, 90],
  ]);
  add(local, 'local', `${HOME}/Documents`, [
    ['Fakture 2026', 'dir', 0, 1],
    ['Izvještaji', 'dir', 0, 3],
    ['Ugovori', 'dir', 0, 26],
    ['Ponuda – Čelik d.o.o..pdf', 'file', 1_842_311, 0.2],
    ['Godišnji plan 2027.xlsx', 'file', 96_204, 2.4],
    ['Zapisnik sa sastanka.docx', 'file', 41_377, 5],
    ['Logo ODIN.svg', 'file', 8_912, 31],
    ['Prezentacija.key', 'file', 24_581_220, 44],
    ['Specifikacija mašine.pdf', 'file', 3_120_778, 61],
    ['backup-2026-11.tar.gz', 'file', 1_288_490_188, 17],
    ['.DS_Store', 'file', 6_148, 1],
  ]);
  add(local, 'local', `${HOME}/Documents/Izvještaji`, [
    ['Q3 2026.pdf', 'file', 712_004, 70],
    ['Q4 2026 nacrt.pdf', 'file', 388_120, 3],
  ]);
  add(local, 'local', `${HOME}/Downloads`, [['ponuda-kupac.pdf', 'file', 220_311, 0.05]]);
  // Same name as a file in the bucket root: dropping it there asks what to do.
  add(local, 'local', `${HOME}/Desktop`, [['katalog-2026.pdf', 'file', 16_204_118, 0.1]]);

  const CONNECTION = {
    id: 'c1',
    name: 'Arhiva firme',
    provider: 'r2',
    endpoint: 'https://example-account.r2.cloudflarestorage.com',
    region: null,
    bucket: 'arhiva',
    root: null,
    accessKeyId: 'AKIAEXAMPLE',
    pathStyle: false,
  };
  let connections = [CONNECTION];
  add(s3, 's3', '', [
    ['Projekti', 'dir', 0, 0],
    ['Računovodstvo', 'dir', 0, 0],
    ['Slike', 'dir', 0, 0],
    ['katalog-2026.pdf', 'file', 15_800_442, 9],
    ['cjenovnik.xlsx', 'file', 54_210, 1.2],
  ]);
  const big = [];
  for (let i = 1; i <= 2400; i++) {
    big.push([
      `IMG_${String(i).padStart(4, '0')}.jpg`,
      'file',
      2_000_000 + ((i * 7919) % 3_000_000),
      i / 50,
    ]);
  }
  add(s3, 's3', 'Slike/', big);

  const mapFor = (source) => (source.type === 'local' ? local : s3);

  function parentKey(source, path) {
    if (source.type === 's3') {
      const trimmed = path.endsWith('/') ? path.slice(0, -1) : path;
      const i = trimmed.lastIndexOf('/');
      return i < 0 ? '' : trimmed.slice(0, i + 1);
    }
    const i = path.lastIndexOf('/');
    return i <= 0 ? '/' : path.slice(0, i);
  }

  function err(code, message) {
    return { code, message };
  }

  // ---- IPC plumbing ----
  const callbacks = new Map();
  let nextCallback = 1;
  const listeners = new Map(); // event -> Set<callback id>
  const calls = [];

  function transformCallback(cb, once = false) {
    const id = nextCallback++;
    callbacks.set(id, (data) => {
      if (once) callbacks.delete(id);
      return cb(data);
    });
    return id;
  }

  function emit(event, payload) {
    for (const id of listeners.get(event) ?? []) {
      callbacks.get(id)?.({ event, id, payload });
    }
  }

  function send(channel, messages) {
    const cb = callbacks.get(channel.id);
    if (!cb) return;
    messages.forEach((message, index) => cb({ index, message }));
    cb({ index: messages.length, end: true });
  }

  // ---- Transfers ----
  const transfers = new Map();
  let nextTransfer = 1;

  function finishTransfer(t) {
    const map = mapFor(t.target.source);
    const dirKey = parentKey(t.target.source, t.target.path);
    const list = (map.get(dirKey) ?? []).filter((e) => e.path !== t.target.path);
    list.push({
      name: t.name,
      path: t.target.path,
      kind: 'file',
      size: t.total,
      modifiedMs: Date.now(),
      hidden: t.name.startsWith('.'),
    });
    map.set(dirKey, list);
    t.transferred = t.total;
    t.state = { status: 'done' };
    emit('transfer://update', { ...t });
  }

  // Screenshots set this to see transfers in flight: two at a time, 400 KB/s each.
  const slow = window.__ODIN_MOCK_SLOW_TRANSFERS__ === true;
  const waiting = [];
  /** Final target of each transfer; shown only once it runs. */
  const finalTargets = new Map();
  let running = 0;

  function runTransfer(t) {
    if (t.state.status !== 'queued') return;
    if (slow && running >= 2) {
      waiting.push(t);
      return;
    }
    running++;
    t.target = finalTargets.get(t.id) ?? t.target;
    t.state = { status: 'running' };
    emit('transfer://update', { ...t });
    const step = () => {
      if (t.state.status !== 'running') {
        running--;
        return;
      }
      t.transferred = Math.min(t.total, t.transferred + (slow ? 100_000 : t.total / 8));
      if (t.transferred >= t.total) {
        running--;
        finishTransfer(t);
        while (waiting.length > 0 && running < 2) runTransfer(waiting.shift());
      } else {
        emit('transfer://update', { ...t });
        setTimeout(step, slow ? 250 : 120);
      }
    };
    setTimeout(step, slow ? 250 : 120);
  }

  function enqueue(request) {
    const { source, targetDir } = request;
    const name = source.path.split(/[\\/]/).filter(Boolean).pop();
    const target =
      targetDir.source.type === 's3'
        ? { source: targetDir.source, path: `${targetDir.path}${name}` }
        : {
            source: targetDir.source,
            path: `${targetDir.path === '/' ? '' : targetDir.path}/${name}`,
          };
    const kind =
      source.source.type === 'local' && targetDir.source.type === 's3'
        ? 'upload'
        : source.source.type === 's3'
          ? 'download'
          : 'copy';
    const find = (location) =>
      (mapFor(location.source).get(parentKey(location.source, location.path)) ?? []).find(
        (e) => e.path === location.path,
      ) ?? null;
    const t = {
      id: `t${nextTransfer++}`,
      kind,
      name,
      source,
      // Like the backend: the folder until the transfer starts, then the file.
      target: targetDir,
      total: find(source)?.size ?? 4_200_000,
      transferred: 0,
      state: { status: 'queued' },
    };
    transfers.set(t.id, t);
    finalTargets.set(t.id, target);
    const existing = find(target);
    setTimeout(() => {
      if (existing) {
        t.state = { status: 'conflict', existing, incoming: find(source) };
        emit('transfer://update', { ...t });
      } else runTransfer(t);
    }, 50);
    return { ...t };
  }

  // ---- Commands ----
  const handlers = {
    system_locale: () => locale,
    places: () => [
      { kind: 'home', label: 'adnan', path: HOME },
      { kind: 'desktop', label: 'Desktop', path: `${HOME}/Desktop` },
      { kind: 'documents', label: 'Documents', path: `${HOME}/Documents` },
      { kind: 'downloads', label: 'Downloads', path: `${HOME}/Downloads` },
      { kind: 'pictures', label: 'Pictures', path: `${HOME}/Pictures` },
      { kind: 'drive', label: 'Macintosh HD', path: '/' },
    ],
    list_dir: ({ source, path, onBatch }) => {
      if (source.type === 's3' && path === 'Računovodstvo/') {
        throw err(
          'permission_denied',
          'AccessDenied (403): s3:ListBucket on arhiva/Računovodstvo/',
        );
      }
      const list = mapFor(source).get(path);
      if (!list) throw err('not_found', `${path}: no such directory`);
      const batches = [];
      for (let i = 0; i < list.length; i += 500) batches.push(list.slice(i, i + 500));
      send(onBatch, batches);
      return null;
    },
    cancel_listing: () => null,
    stat: ({ source, path }) =>
      (mapFor(source).get(parentKey(source, path)) ?? []).find((e) => e.path === path) ?? null,
    create_dir: ({ source, parent, name }) => {
      const map = mapFor(source);
      const list = map.get(parent) ?? [];
      if (list.some((e) => e.name === name)) throw err('already_exists', `${name} exists`);
      const e = entry(parent, name, 'dir', 0, 0, source.type);
      e.modifiedMs = Date.now();
      map.set(parent, [...list, e]);
      map.set(e.path, []);
      return e.path;
    },
    delete_entry: ({ source, path }) => {
      const map = mapFor(source);
      const dir = parentKey(source, path);
      map.set(
        dir,
        (map.get(dir) ?? []).filter((e) => e.path !== path),
      );
      return null;
    },
    list_connections: () => connections,
    add_connection: ({ input }) => {
      const config = { ...input, id: `c${connections.length + 1}` };
      delete config.secretAccessKey;
      connections = [...connections, config];
      return config;
    },
    update_connection: ({ id, input }) => {
      const config = { ...input, id };
      delete config.secretAccessKey;
      connections = connections.map((c) => (c.id === id ? config : c));
      return config;
    },
    remove_connection: ({ id }) => {
      connections = connections.filter((c) => c.id !== id);
      return null;
    },
    test_connection: () => null,
    enqueue_transfer: ({ request }) => enqueue(request),
    cancel_transfer: ({ id }) => {
      const t = transfers.get(id);
      if (t) {
        t.state = { status: 'cancelled' };
        emit('transfer://update', { ...t });
      }
      return null;
    },
    resolve_transfer: ({ id, policy }) => {
      const t = transfers.get(id);
      if (!t) return null;
      if (policy === 'skip') {
        t.state = { status: 'skipped' };
        emit('transfer://update', { ...t });
      } else {
        if (policy === 'keepBoth') {
          const dot = t.name.lastIndexOf('.');
          t.name = dot > 0 ? `${t.name.slice(0, dot)} (1)${t.name.slice(dot)}` : `${t.name} (1)`;
          const final = finalTargets.get(t.id);
          finalTargets.set(t.id, { ...final, path: final.path.replace(/[^/]+$/, t.name) });
        }
        t.state = { status: 'queued' };
        runTransfer(t);
      }
      return null;
    },
    list_transfers: () => [...transfers.values()],
    clear_finished_transfers: () => {
      for (const [id, t] of transfers) {
        if (!['queued', 'running', 'conflict'].includes(t.state.status)) transfers.delete(id);
      }
      return null;
    },
    open_local: () => null,
    reveal_local: () => null,
    'plugin:event|listen': ({ event, handler }) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return handler;
    },
    'plugin:event|unlisten': ({ event, eventId }) => {
      listeners.get(event)?.delete(eventId);
      return null;
    },
    'plugin:app|version': () => '0.1.0',
    'plugin:window|show': () => null,
    'plugin:window|set_title': ({ value }) => {
      document.title = value;
      return null;
    },
    'plugin:dialog|open': () => [`${HOME}/Desktop/ponuda-kupac.pdf`],
    'plugin:dialog|ask': () => true,
    'plugin:updater|check': () => null,
    'plugin:process|restart': () => null,
  };

  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: 'main' },
      currentWebview: { windowLabel: 'main', label: 'main' },
    },
    plugins: { path: { sep: '/', delimiter: ':' } },
    transformCallback,
    unregisterCallback: (id) => callbacks.delete(id),
    runCallback: (id, data) => callbacks.get(id)?.(data),
    callbacks,
    convertFileSrc: (path) => path,
    invoke: async (cmd, args = {}) => {
      calls.push({ cmd, args });
      const handler = handlers[cmd];
      if (!handler) throw err('unsupported', `mock: ${cmd} is not implemented`);
      await new Promise((r) => setTimeout(r, 0));
      return handler(args);
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
    unregisterListener: (event, id) => listeners.get(event)?.delete(id),
  };

  window.__odinMock = {
    calls,
    local,
    s3,
    /** Simulate files dragged from the OS: 'enter' | 'leave' | 'drop'. */
    drag(type, paths = []) {
      const names = {
        enter: 'tauri://drag-enter',
        leave: 'tauri://drag-leave',
        drop: 'tauri://drag-drop',
      };
      emit(names[type], { paths, position: { x: 400, y: 300 } });
    },
  };
})();
