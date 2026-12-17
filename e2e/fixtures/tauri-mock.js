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

  add(local, 'local', `${HOME}/Pictures`, [
    ['Kancelarija.jpg', 'file', 3_402_118, 3],
    ['Tim 2026.png', 'file', 1_204_337, 8],
    ['Sajam Sarajevo.jpg', 'file', 4_118_920, 20],
  ]);
  add(local, 'local', `${HOME}/Projekti`, [
    ['README.md', 'file', 0, 1],
    ['config.json', 'file', 0, 2],
    ['server.log', 'file', 0, 0.3],
  ]);

  const mapFor = (source) => (source.type === 'local' ? local : s3);

  // ---- File contents for previews ----
  // The app loads previews from convertFileSrc() URLs; here they are blob: URLs.
  // Files with generated content get their real byte size, so range reads add up.

  function hash(text) {
    let h = 7;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return h;
  }

  /** A landscape "photo" in the colours of its name. */
  function photo(name) {
    const hue = hash(name) % 360;
    const [w, h] = [1600, 1067];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="hsl(${hue},55%,70%)"/><stop offset="1" stop-color="hsl(${(hue + 30) % 360},65%,88%)"/>
</linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#sky)"/>
<circle cx="${w * 0.74}" cy="${h * 0.28}" r="${h * 0.09}" fill="hsl(45,95%,72%)"/>
<path d="M0 ${h * 0.7} Q ${w * 0.25} ${h * 0.48} ${w * 0.5} ${h * 0.66} T ${w} ${h * 0.6} V ${h} H 0 Z" fill="hsl(${(hue + 120) % 360},30%,42%)"/>
<path d="M0 ${h * 0.84} Q ${w * 0.35} ${h * 0.7} ${w * 0.7} ${h * 0.86} T ${w} ${h * 0.8} V ${h} H 0 Z" fill="hsl(${(hue + 140) % 360},35%,26%)"/>
</svg>`;
  }

  /**
   * A valid PDF of exactly `size` bytes (ASCII only, so string length equals byte length).
   * A comment after the header pads it, so the listing keeps realistic sizes.
   */
  function pdf(title, pages, size) {
    let out = buildPdf(title, pages, 0);
    for (let i = 0; i < 3 && out.length !== size; i++) {
      out = buildPdf(title, pages, size - out.length + padOf(out));
    }
    return out;
  }

  function padOf(pdfText) {
    const m = /^%PDF-1\.4\n(%x*\n)?/.exec(pdfText);
    return m?.[1]?.length ?? 0;
  }

  function buildPdf(title, pages, pad) {
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    const kids = [];
    for (let p = 1; p <= pages; p++) {
      const pageNo = objects.length + 1;
      kids.push(`${pageNo} 0 R`);
      const bars = [0, 1, 2, 3, 4, 5, 6, 7]
        .map((i) => `0.85 g 60 ${640 - i * 34} ${300 + ((i * 53 + p * 31) % 170)} 12 re f`)
        .join('\n');
      const text = `BT /F1 26 Tf 60 760 Td (${title}) Tj ET\nBT /F1 13 Tf 60 726 Td (Stranica ${p} od ${pages}) Tj ET\n${bars}`;
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageNo + 1} 0 R >>`,
      );
      objects.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
    }
    objects[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages} >>`;
    let out = '%PDF-1.4\n';
    if (pad >= 2) out += `%${'x'.repeat(pad - 2)}\n`;
    const offsets = objects.map((body, i) => {
      const at = out.length;
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
      return at;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return out;
  }

  const LOG_LINE = '2026-12-17 14:02:11 INFO  sync: 128 objekata provjereno, 0 izmjena\n';
  /** Generated contents: "local:<path>" or "s3:<key>" -> text. */
  const contents = new Map([
    [
      `local:${HOME}/Projekti/README.md`,
      '# Projekti\n\nDokumentacija za projekte firme.\n\n- Ponude i ugovori: `Documents/Ugovori`\n- Fakture: `Documents/Fakture 2026`\n- Arhiva: S3 konekcija „Arhiva firme“\n',
    ],
    [
      `local:${HOME}/Projekti/config.json`,
      '{\n  "naziv": "ODIN File Explorer",\n  "jezik": "bs",\n  "tema": "sistem",\n  "konekcije": ["Arhiva firme"]\n}\n',
    ],
    [
      `local:${HOME}/Projekti/server.log`,
      LOG_LINE.repeat(Math.ceil((1.5 * 1024 * 1024) / LOG_LINE.length)),
    ],
    [
      `local:${HOME}/.zshrc`,
      'export PATH="$HOME/.cargo/bin:$PATH"\nalias ll="ls -la"\n'.padEnd(1_204, '#'),
    ],
    [
      `local:${HOME}/Documents/Ponuda – Čelik d.o.o..pdf`,
      pdf('Ponuda - Celik d.o.o.', 3, 1_842_311),
    ],
    [`local:${HOME}/Documents/Specifikacija mašine.pdf`, pdf('Specifikacija masine', 5, 3_120_778)],
    ['s3:katalog-2026.pdf', pdf('Katalog 2026', 12, 15_800_442)],
  ]);
  const encoder = new TextEncoder();
  for (const [id, text] of contents) {
    const [kind, path] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    const source = kind === 'local' ? { type: 'local' } : { type: 's3', connectionId: 'c1' };
    const e = findEntry(source, path);
    if (e) e.size = encoder.encode(text).length;
  }

  function findEntry(source, path) {
    const map = mapFor(source);
    return (map.get(parentKey(source, path)) ?? []).find((e) => e.path === path) ?? null;
  }

  const previewUrls = new Map();
  function convertFileSrc(target) {
    let url = previewUrls.get(target);
    if (url) return url;
    const [kind, ...rest] = target.split('/');
    const source =
      kind === 'local' ? { type: 'local' } : { type: 's3', connectionId: rest.shift() };
    const path = rest.join('/');
    const e = findEntry(source, path);
    const text = contents.get(`${kind}:${path}`);
    let blob = new Blob([]);
    if (text !== undefined) blob = new Blob([text]);
    else if (e && /\.(jpe?g|png|webp|gif)$/i.test(e.name)) {
      blob = new Blob([photo(e.name)], { type: 'image/svg+xml' });
    }
    url = URL.createObjectURL(blob);
    previewUrls.set(target, url);
    return url;
  }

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
    convertFileSrc,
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
