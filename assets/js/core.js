/* =========================================================
   CRÔNICAS · Núcleo
   Utilidades, IndexedDB, autenticação, motor de dados seguro,
   regras de ficha e API com verificação de permissões.
   ========================================================= */
(function () {
  'use strict';
  const C = (window.Cronicas = window.Cronicas || {});

  /* ---------------- utilidades ---------------- */
  const U = (C.util = {
    esc(v) {
      return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
    uid(prefix) {
      return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },
    num(v, d) {
      const n = parseFloat(v);
      return Number.isFinite(n) ? n : d == null ? 0 : d;
    },
    int(v, d) {
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : d == null ? 0 : d;
    },
    clamp(v, min, max) {
      return Math.min(max, Math.max(min, v));
    },
    initials(name) {
      const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
      return ((parts[0] || '?')[0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
    },
    hue(seed) {
      let h = 0;
      const s = String(seed || 'x');
      for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
      return h;
    },
    avatarStyle(seed) {
      const h = U.hue(seed);
      return `background:linear-gradient(140deg,hsl(${h} 62% 42%),hsl(${(h + 48) % 360} 58% 24%))`;
    },
    date(iso, withTime) {
      if (!iso) return '—';
      const d = new Date(iso);
      if (isNaN(d)) return '—';
      return d.toLocaleDateString('pt-BR', withTime ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' });
    },
    ago(iso) {
      const d = new Date(iso).getTime();
      if (!d) return '—';
      const diff = Math.max(0, Date.now() - d);
      const m = Math.floor(diff / 60000);
      if (m < 1) return 'agora';
      if (m < 60) return m + ' min';
      const h = Math.floor(m / 60);
      if (h < 24) return h + 'h';
      const days = Math.floor(h / 24);
      if (days < 30) return days + 'd';
      return U.date(iso);
    },
    code(len) {
      const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let out = '';
      const arr = new Uint32Array(len || 6);
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(arr);
      for (let i = 0; i < (len || 6); i++) out += A[(arr[i] || Math.floor(Math.random() * 1e9)) % A.length];
      return out;
    },
    clone(o) {
      return JSON.parse(JSON.stringify(o));
    },
    slug(s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'campo';
    },
    debounce(fn, ms) {
      let t;
      return function (...a) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, a), ms);
      };
    },
    download(filename, text, mime) {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    },
    copy(text) {
      if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
      return Promise.resolve();
    }
  });

  const esc = U.esc;

  /* ---------------- IndexedDB ---------------- */
  const DB = (C.db = (function () {
    const NAME = 'cronicas-db';
    const VERSION = 1;
    const STORES = {
      users: [['email', 'email', true]],
      sessions: [],
      campaigns: [['ownerId', 'ownerId', false]],
      members: [['campaignId', 'campaignId', false], ['userId', 'userId', false]],
      characters: [['userId', 'userId', false]],
      sheets: [['campaignId', 'campaignId', false], ['userId', 'userId', false], ['characterId', 'characterId', false]],
      rolls: [['campaignId', 'campaignId', false], ['userId', 'userId', false]],
      combats: [['campaignId', 'campaignId', false]],
      npcs: [['campaignId', 'campaignId', false]],
      audit: [['campaignId', 'campaignId', false]],
      notifications: [['userId', 'userId', false]],
      meta: []
    };
    let _db = null;

    function open() {
      if (_db) return Promise.resolve(_db);
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('Este navegador não suporta o banco local (IndexedDB).')); return; }
        const req = indexedDB.open(NAME, VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          Object.keys(STORES).forEach((name) => {
            let store;
            if (!db.objectStoreNames.contains(name)) store = db.createObjectStore(name, { keyPath: 'id' });
            else store = req.transaction.objectStore(name);
            STORES[name].forEach(([idx, key, unique]) => {
              if (!store.indexNames.contains(idx)) store.createIndex(idx, key, { unique: !!unique });
            });
          });
        };
        req.onsuccess = () => { _db = req.result; resolve(_db); };
        req.onerror = () => reject(req.error || new Error('Falha ao abrir o banco local.'));
      });
    }

    function run(store, mode, fn) {
      return open().then((db) => new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const os = tx.objectStore(store);
        let out;
        try { out = fn(os); } catch (e) { reject(e); return; }
        tx.oncomplete = () => resolve(out && out.__req ? out.__req.result : out);
        tx.onerror = () => reject(tx.error || new Error('Erro no banco local.'));
        tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
      }));
    }

    return {
      open,
      put(store, obj) {
        return run(store, 'readwrite', (os) => { os.put(obj); return obj; });
      },
      bulkPut(store, list) {
        return run(store, 'readwrite', (os) => { (list || []).forEach((o) => os.put(o)); return list; });
      },
      get(store, id) {
        return open().then((db) => new Promise((res, rej) => {
          const r = db.transaction(store).objectStore(store).get(id);
          r.onsuccess = () => res(r.result || null);
          r.onerror = () => rej(r.error);
        }));
      },
      all(store) {
        return open().then((db) => new Promise((res, rej) => {
          const r = db.transaction(store).objectStore(store).getAll();
          r.onsuccess = () => res(r.result || []);
          r.onerror = () => rej(r.error);
        }));
      },
      by(store, index, value) {
        return open().then((db) => new Promise((res, rej) => {
          const r = db.transaction(store).objectStore(store).index(index).getAll(value);
          r.onsuccess = () => res(r.result || []);
          r.onerror = () => rej(r.error);
        }));
      },
      del(store, id) {
        return run(store, 'readwrite', (os) => { os.delete(id); return true; });
      },
      clear(store) {
        return run(store, 'readwrite', (os) => { os.clear(); return true; });
      }
    };
  })());

  /* ---------------- hash de senha ---------------- */
  function b64(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function randomSalt() {
    const a = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    return b64(a.buffer);
  }
  async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(String(password));
    if (window.crypto && crypto.subtle) {
      try {
        const key = await crypto.subtle.importKey('raw', data, 'PBKDF2', false, ['deriveBits']);
        const bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 120000, hash: 'SHA-256' },
          key, 256
        );
        return 'pbkdf2$' + b64(bits);
      } catch (e) { /* cai para o modo simples */ }
    }
    let h = 5381;
    const str = salt + '::' + password;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return 'fallback$' + h.toString(16) + '$' + str.length;
  }

  /* ---------------- presets ---------------- */
  const GRADES = { destreinado: 0, treinado: 5, veterano: 10, expert: 15 };
  const GRADE_LABEL = { destreinado: 'Destreinado', treinado: 'Treinado', veterano: 'Veterano', expert: 'Expert' };
  const COVERS = [
    { id: 'fantasy', name: 'Fantasia', src: 'assets/img/cover-fantasy.svg' },
    { id: 'anime', name: 'Anime / Shonen', src: 'assets/img/cover-anime.svg' },
    { id: 'scifi', name: 'Ficção científica', src: 'assets/img/cover-scifi.svg' },
    { id: 'horror', name: 'Horror / Oculto', src: 'assets/img/cover-horror.svg' },
    { id: 'cyber', name: 'Cyberpunk', src: 'assets/img/cover-cyber.svg' },
    { id: 'cosmic', name: 'Cósmico', src: 'assets/img/cover-cosmic.svg' }
  ];
  const UNIVERSES = [
    { name: 'Fantasia Medieval', cover: 'fantasy' },
    { name: 'Dragon Ball', cover: 'anime' },
    { name: 'Jujutsu Kaisen', cover: 'anime' },
    { name: 'Ordem Paranormal', cover: 'horror' },
    { name: 'Ficção Científica', cover: 'scifi' },
    { name: 'Cyberpunk', cover: 'cyber' },
    { name: 'Horror Cósmico', cover: 'cosmic' },
    { name: 'Universo Original', cover: 'fantasy' }
  ];
  const PRESET_ATTRS = [
    { key: 'DES', name: 'Destreza', initial: 2, min: 0, max: 10 },
    { key: 'FOR', name: 'Força', initial: 2, min: 0, max: 10 },
    { key: 'CON', name: 'Constituição', initial: 2, min: 0, max: 10 },
    { key: 'CAR', name: 'Carisma', initial: 2, min: 0, max: 10 },
    { key: 'INT', name: 'Inteligência', initial: 2, min: 0, max: 10 },
    { key: 'SAB', name: 'Sabedoria', initial: 2, min: 0, max: 10 },
    { key: 'ENE', name: 'Controle de Energia', initial: 2, min: 0, max: 10 }
  ];
  const PRESET_SKILLS = [
    ['acrobacia', 'Acrobacia', 'DES'], ['furtividade', 'Furtividade', 'DES'], ['iniciativa', 'Iniciativa', 'DES'],
    ['pontaria', 'Pontaria', 'DES'], ['reflexos', 'Reflexos', 'DES'], ['pilotagem', 'Pilotagem', 'DES'], ['crime', 'Crime', 'DES'],
    ['atletismo', 'Atletismo', 'FOR'], ['luta', 'Luta', 'FOR'],
    ['fortitude', 'Fortitude', 'CON'], ['resistencia_fisica', 'Resistência Física', 'CON'],
    ['diplomacia', 'Diplomacia', 'CAR'], ['enganacao', 'Enganação', 'CAR'], ['intimidacao', 'Intimidação', 'CAR'],
    ['adestramento', 'Adestramento', 'CAR'], ['artes', 'Artes', 'CAR'],
    ['investigacao', 'Investigação', 'INT'], ['ciencias', 'Ciências', 'INT'], ['tecnologia', 'Tecnologia', 'INT'],
    ['medicina', 'Medicina', 'INT'], ['profissao', 'Profissão', 'INT'], ['atualidades', 'Atualidades', 'INT'], ['tatica', 'Tática', 'INT'],
    ['percepcao', 'Percepção', 'SAB'], ['intuicao', 'Intuição', 'SAB'], ['sobrevivencia', 'Sobrevivência', 'SAB'],
    ['vontade', 'Vontade', 'SAB'], ['religiao', 'Religião', 'SAB'],
    ['manipulacao_energia', 'Manipulação de Energia', 'ENE'], ['sensoriamento', 'Sensoriamento de Energia', 'ENE'],
    ['resistencia_energetica', 'Resistência Energética', 'ENE'], ['tecnicas_especiais', 'Técnicas Especiais', 'ENE'],
    ['ocultismo', 'Ocultismo', 'ENE']
  ].map(([key, name, attr]) => ({ key, name, attr }));

  C.PRESETS = { GRADES, GRADE_LABEL, COVERS, UNIVERSES, PRESET_ATTRS, PRESET_SKILLS };
  C.COVERS = (id) => (COVERS.find((c) => c.id === id) || COVERS[0]).src;
  C.coverOf = (camp) => (camp && (camp.cover || C.COVERS(camp.coverPreset))) || COVERS[0].src;

  /* ---------------- motor de dados ---------------- */
  const Roller = (C.Roller = (function () {
    function rnd(sides) {
      sides = Math.max(1, Math.floor(sides));
      if (window.crypto && crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        const max = Math.floor(4294967296 / sides) * sides;
        let x;
        do { crypto.getRandomValues(buf); x = buf[0]; } while (x >= max);
        return (x % sides) + 1;
      }
      return Math.floor(Math.random() * sides) + 1;
    }

    function rollSet(count, sides, keepMode, keepN, advantage, state) {
      count = Math.max(1, Math.min(50, Math.floor(count || 1)));
      let extra = 0;
      if (advantage && advantage !== 'none' && sides === 20 && (!state || !state.advUsed)) { extra = 1; if (state) state.advUsed = true; }
      const results = [];
      for (let i = 0; i < count + extra; i++) results.push(rnd(sides));
      let keptIdx = results.map((_, i) => i);
      if (extra) {
        const val = advantage === 'vantagem' ? Math.max(...results) : Math.min(...results);
        keptIdx = [results.indexOf(val)];
      } else if (keepMode === 'kh' || keepMode === 'kl') {
        const sorted = results.slice().sort((a, b) => a - b);
        const want = Math.max(1, Math.min(results.length, keepN || 1));
        const pool = keepMode === 'kh' ? sorted.slice(-want) : sorted.slice(0, want);
        keptIdx = [];
        results.forEach((v, i) => { const j = pool.indexOf(v); if (j >= 0) { keptIdx.push(i); pool.splice(j, 1); } });
      }
      const kept = keptIdx.map((i) => results[i]);
      return {
        sides, count, results, kept, keptIdx,
        keep: keepMode ? keepMode + (keepN || 1) : null,
        advantage: extra ? advantage : null,
        sum: kept.reduce((a, b) => a + b, 0)
      };
    }

    function tokenize(input) {
      const s = String(input || '').replace(/\s+/g, '');
      if (!s) throw new Error('Informe uma fórmula.');
      const out = [];
      let i = 0;
      while (i < s.length) {
        const rest = s.slice(i);
        let m;
        if ((m = rest.match(/^(\d*)d(\d+)(kh\d+|kl\d+)?/i))) {
          out.push({ t: 'dice', count: m[1] ? parseInt(m[1], 10) : 1, sides: parseInt(m[2], 10), keep: m[3] ? m[3].toLowerCase() : null });
          i += m[0].length; continue;
        }
        if ((m = rest.match(/^@([A-Za-zÀ-ÿ0-9_]+)/))) {
          out.push({ t: 'var', name: m[1].toUpperCase() }); i += m[0].length; continue;
        }
        if ((m = rest.match(/^\d+(\.\d+)?/))) {
          out.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
        }
        if (s[i] === '+' || s[i] === '-' || s[i] === '*' || s[i] === '/') {
          out.push({ t: 'op', v: s[i] }); i++; continue;
        }
        if (s[i] === '(') { out.push({ t: 'lp' }); i++; continue; }
        if (s[i] === ')') { out.push({ t: 'rp' }); i++; continue; }
        throw new Error('Caractere inválido na fórmula: ' + s[i]);
      }
      return out;
    }

    function evaluate(input, vars, opts) {
      vars = vars || {}; opts = opts || {};
      const tokens = tokenize(input);
      let p = 0;
      const dice = [];
      const terms = [];
      const state = { advUsed: false };
      function peek() { return tokens[p]; }
      function next() { return tokens[p++]; }
      function expr() {
        let v = term();
        while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
          const op = next().v; const r = term();
          v = op === '+' ? v + r : v - r;
          terms.push({ label: op, value: r, op: true });
        }
        return v;
      }
      function term() {
        let v = factor();
        while (peek() && peek().t === 'op' && (peek().v === '*' || peek().v === '/')) {
          const op = next().v; const r = factor();
          if (op === '/' && r === 0) throw new Error('Divisão por zero na fórmula.');
          v = op === '*' ? v * r : v / r;
        }
        return v;
      }
      function factor() {
        const tk = next();
        if (!tk) throw new Error('Fórmula incompleta.');
        if (tk.t === 'num') return tk.v;
        if (tk.t === 'op' && tk.v === '-') return -factor();
        if (tk.t === 'op' && tk.v === '+') return factor();
        if (tk.t === 'lp') { const v = expr(); const c = next(); if (!c || c.t !== 'rp') throw new Error('Parênteses não fechados.'); return v; }
        if (tk.t === 'var') {
          const val = vars[tk.name];
          if (val == null) throw new Error('Atributo não encontrado: @' + tk.name);
          terms.push({ label: '@' + tk.name, value: Number(val), mod: true });
          return Number(val);
        }
        if (tk.t === 'dice') {
          const keepMode = tk.keep ? tk.keep.replace(/\d+$/, '') : null;
          const keepN = tk.keep ? parseInt(tk.keep.replace(/\D/g, ''), 10) : 1;
          const d = rollSet(tk.count, tk.sides, keepMode, keepN, opts.advantage, state);
          dice.push(d);
          terms.push({ label: tk.count + 'd' + tk.sides, value: d.sum, dice: true });
          return d.sum;
        }
        throw new Error('Expressão inválida.');
      }
      const total = expr();
      if (p < tokens.length) throw new Error('Expressão inválida.');
      const primary = dice.find((d) => d.sides === 20);
      return {
        formula: String(input).trim(),
        total: Math.round(total * 100) / 100,
        dice, terms,
        crit: !!(primary && primary.kept.indexOf(20) >= 0),
        fumble: !!(primary && primary.kept.length && primary.kept.every((v) => v === 1)),
        mode: 'formula'
      };
    }

    function op(opts) {
      opts = opts || {};
      const count = Math.round(opts.count || 0);
      const zero = count <= 0;
      const n = zero ? 2 : Math.min(10, count);
      const advantage = opts.advantage || 'none';
      const results = [];
      for (let i = 0; i < n; i++) results.push(rnd(20));
      if (advantage !== 'none') results.push(rnd(20));
      let keptVal;
      if (zero) keptVal = Math.min(...results);
      else if (advantage === 'desvantagem') keptVal = Math.min(...results);
      else keptVal = Math.max(...results);
      const keptIdx = [results.indexOf(keptVal)];
      const die = { sides: 20, count: n, results, kept: [keptVal], keptIdx, sum: keptVal, advantage: advantage !== 'none' ? advantage : null };
      const total = keptVal + (opts.bonus || 0);
      return {
        formula: zero ? '2d20 (menor)' : n + 'd20 (maior)',
        total: Math.round(total * 100) / 100,
        dice: [die], terms: [{ label: zero ? '2d20 menor' : n + 'd20 maior', value: keptVal, dice: true }, { label: 'bônus', value: opts.bonus || 0 }],
        crit: keptVal === 20, fumble: keptVal === 1, mode: 'op', zero
      };
    }

    return { rnd, evaluate, op, tokenize };
  })());

  /* ---------------- regras de ficha ---------------- */
  function defaultRules() {
    return {
      diceMode: 'op',
      hpBase: 20, hpPerCon: 5, hpPerLevel: 5,
      energyBase: 10, energyPerEnergy: 5, energyPerLevel: 3,
      defenseBase: 10, moveBase: 9,
      critRange: 20
    };
  }
  function defaultPermissions() {
    return {
      playerEditSheet: true,
      playerEditVitals: true,
      playerEditAttributes: false,
      playerAddAbilities: true,
      playerAddItems: true,
      playerSeeOthers: false,
      playerSeeSecretRolls: false,
      autoApproveSheets: false
    };
  }

  function computeSheet(sheet, camp) {
    const attrs = {};
    (camp.attributes || []).forEach((a) => {
      attrs[a.key] = {
        key: a.key, name: a.name,
        base: U.int(sheet.baseAttributes && sheet.baseAttributes[a.key], a.initial != null ? a.initial : 0),
        add: 0, pen: 0, mult: 1, sources: [], min: a.min != null ? a.min : 0, max: a.max != null ? a.max : 99,
        total: 0
      };
    });
    const apply = (srcKey, label, attrKey, mode, value) => {
      const a = attrs[attrKey];
      if (!a) return;
      if (a.sources.some((s) => s.key === srcKey)) return;
      const v = U.num(value, 0);
      a.sources.push({ key: srcKey, label, mode, value: v });
      if (mode === 'pen') a.pen += Math.abs(v);
      else if (mode === 'mult') a.mult *= v || 1;
      else if (mode === 'pct') a.add += a.base * (v / 100);
      else a.add += v;
    };

    (sheet.attrBonuses || []).forEach((b, i) => apply('manual:' + (b.id || i), b.label || 'Ajuste manual', b.attr, 'add', b.value));

    (sheet.items || []).forEach((it) => {
      if (!it.equipped) return;
      (it.bonuses || []).forEach((b, i) => apply('item:' + it.id + ':' + i, it.name, b.attr, 'add', b.value));
      (it.penalties || []).forEach((b, i) => apply('item:' + it.id + ':p' + i, it.name + ' (penalidade)', b.attr, 'pen', b.value));
    });

    (sheet.transformations || []).forEach((t) => {
      if (!t.active) return;
      (t.bonuses || []).forEach((b, i) => apply('trans:' + t.id + ':' + i, t.name, b.attr, b.mode || 'add', b.value));
      (t.multipliers || []).forEach((b, i) => apply('transm:' + t.id + ':' + i, t.name, b.attr, 'mult', b.value));
    });

    (sheet.abilities || []).forEach((ab) => {
      if (!ab.passive || ab.disabled) return;
      (ab.passiveBonuses || []).forEach((b, i) => apply('passive:' + ab.id + ':' + i, ab.name, b.attr, b.mode || 'add', b.value));
    });

    (sheet.effects || []).forEach((ef) => {
      if (ef.attr) apply('effect:' + ef.id, ef.name || 'Efeito', ef.attr, 'add', ef.value);
    });

    Object.keys(attrs).forEach((k) => {
      const a = attrs[k];
      let total = (a.base + a.add - a.pen) * a.mult;
      total = Math.max(a.min, Math.min(a.max, Math.round(total)));
      a.total = total;
    });

    const rules = Object.assign(defaultRules(), camp.rules || {});
    const level = Math.max(1, U.int(sheet.level, 1));
    const con = attrs.CON ? attrs.CON.total : 0;
    const ene = attrs.ENE ? attrs.ENE.total : 0;
    const des = attrs.DES ? attrs.DES.total : 0;
    let armor = 0;
    (sheet.items || []).forEach((it) => { if (it.equipped && it.defense) armor += U.num(it.defense, 0); });

    const hpMax = sheet.hpMaxOverride != null && sheet.hpMaxOverride !== '' ? U.int(sheet.hpMaxOverride, 1) : Math.max(1, U.int(rules.hpBase, 20) + con * U.int(rules.hpPerCon, 5) + level * U.int(rules.hpPerLevel, 5));
    const energyMax = sheet.energyMaxOverride != null && sheet.energyMaxOverride !== '' ? U.int(sheet.energyMaxOverride, 0) : Math.max(0, U.int(rules.energyBase, 10) + ene * U.int(rules.energyPerEnergy, 5) + level * U.int(rules.energyPerLevel, 3));
    const defense = sheet.defenseOverride != null && sheet.defenseOverride !== '' ? U.int(sheet.defenseOverride, 10) : U.int(rules.defenseBase, 10) + des + armor;
    const movement = sheet.movementOverride != null && sheet.movementOverride !== '' ? U.int(sheet.movementOverride, 9) : U.int(rules.moveBase, 9) + Math.floor(des / 2);

    const skills = (camp.skills || []).map((sk) => {
      const raw = sheet.skills && sheet.skills[sk.key];
      const gradeKey = typeof raw === 'string' ? raw : raw && raw.grade ? raw.grade : 'destreinado';
      const grade = (camp.grades && camp.grades[gradeKey] != null ? camp.grades[gradeKey] : GRADES[gradeKey] != null ? GRADES[gradeKey] : 0);
      const extra = typeof raw === 'object' && raw ? U.int(raw.bonus, 0) : 0;
      const a = attrs[sk.attr];
      return {
        key: sk.key, name: sk.name, attr: sk.attr, gradeKey, grade, extra,
        attrTotal: a ? a.total : 0,
        total: (a ? a.total : 0) + grade + extra
      };
    });

    return {
      attrs, skills, hpMax, energyMax, defense, movement, level, rules,
      hp: Math.max(0, Math.min(U.int(sheet.hp, 0), hpMax)),
      energy: Math.max(0, Math.min(U.int(sheet.energy, 0), energyMax))
    };
  }

  /* ---------------- estado / autenticação ---------------- */
  const state = (C.state = { user: null, session: null, campaigns: [], campaign: null, route: '', ready: false });
  const SESSION_KEY = 'cronicas.session';
  const API = (C.api = {});

  function touch() { if (typeof C.onChange === 'function') C.onChange(); }
  function fail(msg) { throw new Error(msg); }

  function publicUser(u) {
    if (!u) return null;
    return { id: u.id, name: u.name, email: u.email, avatar: u.avatar || '', bio: u.bio || '', createdAt: u.createdAt };
  }

  API.state = state;

  API.bootstrap = async function () {
    await DB.open();
    const token = localStorage.getItem(SESSION_KEY);
    if (token) {
      const sess = await DB.get('sessions', token);
      if (sess) {
        const user = await DB.get('users', sess.userId);
        if (user) { state.session = sess; state.user = user; }
        else localStorage.removeItem(SESSION_KEY);
      } else localStorage.removeItem(SESSION_KEY);
    }
    state.ready = true;
    return state.user;
  };

  API.currentUser = () => state.user;

  function requireUser() {
    if (!state.user) fail('Você precisa entrar na plataforma.');
    return state.user;
  }

  API.register = async function ({ name, email, password, confirm }) {
    name = String(name || '').trim();
    email = String(email || '').trim().toLowerCase();
    if (name.length < 2) fail('Informe seu nome.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('E-mail inválido.');
    if (String(password || '').length < 6) fail('A senha precisa ter ao menos 6 caracteres.');
    if (password !== confirm) fail('As senhas não coincidem.');
    const exists = await DB.by('users', 'email', email);
    if (exists.length) fail('Já existe uma conta com este e-mail.');
    const salt = randomSalt();
    const hash = await hashPassword(password, salt);
    const code = U.code(4) + '-' + U.code(4);
    const user = {
      id: U.uid('usr'), name, email, avatar: '', bio: '', salt, hash,
      recoveryHash: await hashPassword(code, salt), createdAt: new Date().toISOString()
    };
    await DB.put('users', user);
    await startSession(user);
    return { user: publicUser(user), recoveryCode: code };
  };

  async function startSession(user) {
    const token = U.uid('ses');
    const sess = { id: token, token, userId: user.id, createdAt: new Date().toISOString() };
    await DB.put('sessions', sess);
    localStorage.setItem(SESSION_KEY, token);
    state.session = sess; state.user = user;
  }

  API.login = async function ({ email, password }) {
    email = String(email || '').trim().toLowerCase();
    const list = await DB.by('users', 'email', email);
    const user = list[0];
    if (!user) fail('E-mail ou senha incorretos.');
    const hash = await hashPassword(password, user.salt);
    if (hash !== user.hash) fail('E-mail ou senha incorretos.');
    await startSession(user);
    return publicUser(user);
  };

  API.logout = async function () {
    if (state.session) await DB.del('sessions', state.session.id);
    localStorage.removeItem(SESSION_KEY);
    state.user = null; state.session = null; state.campaigns = []; state.campaign = null;
    touch();
  };

  API.resetPassword = async function ({ email, code, password }) {
    email = String(email || '').trim().toLowerCase();
    const list = await DB.by('users', 'email', email);
    const user = list[0];
    if (!user) fail('Conta não encontrada.');
    if (String(password || '').length < 6) fail('A nova senha precisa ter ao menos 6 caracteres.');
    const h = await hashPassword(String(code || '').trim().toUpperCase(), user.salt);
    if (h !== user.recoveryHash) fail('Código de recuperação inválido.');
    user.hash = await hashPassword(password, user.salt);
    await DB.put('users', user);
    return true;
  };

  API.updateProfile = async function ({ name, avatar, bio, email }) {
    const user = requireUser();
    if (name != null) {
      const n = String(name).trim();
      if (n.length < 2) fail('Informe um nome válido.');
      user.name = n;
    }
    if (avatar != null) user.avatar = String(avatar).trim();
    if (bio != null) user.bio = String(bio).slice(0, 500);
    if (email != null && String(email).trim().toLowerCase() !== user.email) {
      const em = String(email).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) fail('E-mail inválido.');
      const dup = await DB.by('users', 'email', em);
      if (dup.length) fail('Este e-mail já está em uso.');
      user.email = em;
    }
    await DB.put('users', user);
    touch();
    return publicUser(user);
  };

  /* ---------------- campanhas ---------------- */
  function newCampaign(data, ownerId) {
    const now = new Date().toISOString();
    const coverPreset = data.coverPreset || 'fantasy';
    return {
      id: U.uid('cmp'),
      name: String(data.name || '').trim() || 'Campanha sem nome',
      universe: data.universe || 'Universo Original',
      description: data.description || '',
      story: data.story || '',
      cover: data.cover || C.COVERS(coverPreset),
      coverPreset,
      ownerId,
      inviteCode: U.code(6),
      maxPlayers: U.int(data.maxPlayers, 8),
      theme: { accent: (data.theme && data.theme.accent) || '#7c5cff', accent2: (data.theme && data.theme.accent2) || '#22d3ee' },
      attributes: U.clone(data.attributes || PRESET_ATTRS),
      skills: U.clone(data.skills || PRESET_SKILLS),
      grades: U.clone(data.grades || GRADES),
      rules: Object.assign(defaultRules(), data.rules || {}),
      permissions: Object.assign(defaultPermissions(), data.permissions || {}),
      fields: [],
      lockedFields: [],
      gmNotes: '',
      archived: false,
      createdAt: now, updatedAt: now
    };
  }

  async function memberOf(campaignId, userId) {
    const list = await DB.by('members', 'campaignId', campaignId);
    return list.find((m) => m.userId === (userId || (state.user && state.user.id))) || null;
  }

  async function campaignAccess(campaignId, opts) {
    const user = requireUser();
    const camp = await DB.get('campaigns', campaignId);
    if (!camp) fail('Campanha não encontrada.');
    const member = await memberOf(campaignId, user.id);
    if (!member) fail('Você não participa desta campanha.');
    if (opts && opts.active && member.status !== 'ativo') fail('Sua participação ainda não foi aprovada pelo mestre.');
    return { camp, member, user };
  }

  async function gmOf(campaignId) {
    const ctx = await campaignAccess(campaignId, { active: true });
    if (ctx.member.role !== 'mestre') fail('Apenas o mestre da campanha pode fazer isso.');
    return ctx;
  }

  API.listCampaigns = async function () {
    const user = requireUser();
    const members = await DB.by('members', 'userId', user.id);
    const out = [];
    for (const m of members) {
      const camp = await DB.get('campaigns', m.campaignId);
      if (!camp) continue;
        const safe = U.clone(camp);
      if (m.role !== 'mestre') delete safe.gmNotes;
      out.push({
        ...safe,
        role: m.role,
        memberStatus: m.status,
        memberId: m.id
      });
    }
    out.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    state.campaigns = out;
    return out;
  };

  API.createCampaign = async function (data) {
    const user = requireUser();
    if (!String(data.name || '').trim()) fail('Dê um nome à campanha.');
    const camp = newCampaign(data, user.id);
    await DB.put('campaigns', camp);
    const member = { id: U.uid('mem'), campaignId: camp.id, userId: user.id, role: 'mestre', status: 'ativo', joinedAt: new Date().toISOString() };
    if (!(C.cloud && C.cloud.online)) await DB.put('members', member);
    await audit(camp.id, 'campanha.criada', 'Criou a campanha "' + camp.name + '"');
    touch();
    return camp;
  };

  API.getCampaign = async function (id) {
    const { camp, member } = await campaignAccess(id);
    const safe = U.clone(camp);
    if (member.role !== 'mestre') delete safe.gmNotes;
    return { campaign: safe, role: member.role, memberStatus: member.status, memberId: member.id };
  };

  API.updateCampaign = async function (id, patch) {
    const { camp } = await gmOf(id);
    const allowed = ['name', 'universe', 'description', 'story', 'cover', 'coverPreset', 'maxPlayers', 'theme', 'attributes', 'skills', 'grades', 'rules', 'permissions', 'fields', 'lockedFields', 'gmNotes', 'archived', 'inviteCode'];
    let changed = [];
    allowed.forEach((k) => {
      if (patch[k] !== undefined) {
        if (k === 'rules' || k === 'permissions') camp[k] = Object.assign({}, camp[k], patch[k]);
        else camp[k] = patch[k];
        changed.push(k);
      }
    });
    camp.updatedAt = new Date().toISOString();
    await DB.put('campaigns', camp);
    await audit(id, 'campanha.atualizada', 'Alterou: ' + changed.join(', '));
    touch();
    return camp;
  };

  API.deleteCampaign = async function (id) {
    const { camp, member } = await campaignAccess(id);
    if (member.role !== 'mestre' || camp.ownerId !== state.user.id) fail('Apenas o criador da campanha pode excluí-la.');
    const [members, sheets, rolls, combats, npcs, logs] = await Promise.all([
      DB.by('members', 'campaignId', id), DB.by('sheets', 'campaignId', id), DB.by('rolls', 'campaignId', id),
      DB.by('combats', 'campaignId', id), DB.by('npcs', 'campaignId', id), DB.by('audit', 'campaignId', id)
    ]);
    for (const m of members) await DB.del('members', m.id);
    for (const s of sheets) await DB.del('sheets', s.id);
    for (const r of rolls) await DB.del('rolls', r.id);
    for (const c of combats) await DB.del('combats', c.id);
    for (const n of npcs) await DB.del('npcs', n.id);
    for (const a of logs) await DB.del('audit', a.id);
    await DB.del('campaigns', id);
    touch();
    return true;
  };

  API.regenerateInvite = async function (campaignId) {
    const { camp } = await gmOf(campaignId);
    camp.inviteCode = U.code(6);
    camp.updatedAt = new Date().toISOString();
    await DB.put('campaigns', camp);
    await audit(campaignId, 'convite.gerado', 'Gerou um novo código de convite');
    touch();
    return camp.inviteCode;
  };

  API.joinByCode = async function (code) {
    const user = requireUser();
    code = String(code || '').trim().toUpperCase();
    if (code.length < 4) fail('Informe o código de convite.');
    const all = await DB.all('campaigns');
    const camp = all.find((c) => c.inviteCode === code);
    if (!camp) fail('Código inválido ou campanha não encontrada.');
    if (camp.archived) fail('Esta campanha está arquivada.');
    const exists = await memberOf(camp.id, user.id);
    if (exists) {
      if (exists.status === 'pendente') fail('Sua entrada já está aguardando aprovação.');
      fail('Você já participa desta campanha.');
    }
    const members = await DB.by('members', 'campaignId', camp.id);
    const active = members.filter((m) => m.status === 'ativo').length;
    if (active >= camp.maxPlayers) fail('A campanha atingiu o limite de participantes.');
    const member = { id: U.uid('mem'), campaignId: camp.id, userId: user.id, role: 'jogador', status: 'pendente', joinedAt: new Date().toISOString() };
    await DB.put('members', member);
    const gm = members.find((m) => m.role === 'mestre');
    if (gm) await notify(gm.userId, camp.id, user.name + ' pediu para entrar na campanha "' + camp.name + '".', 'convite');
    await audit(camp.id, 'membro.entrou', user.name + ' solicitou entrada via convite');
    touch();
    return camp;
  };

  API.listMembers = async function (campaignId) {
    const { camp, member } = await campaignAccess(campaignId);
    const members = await DB.by('members', 'campaignId', campaignId);
    const out = [];
    for (const m of members) {
      const u = await DB.get('users', m.userId);
      if (!u) continue;
      out.push({
        id: m.id, userId: m.userId, name: u.name, avatar: u.avatar, bio: u.bio,
        email: member.role === 'mestre' || m.userId === state.user.id ? u.email : '',
        role: m.role, status: m.status, joinedAt: m.joinedAt
      });
    }
    out.sort((a, b) => (a.role === 'mestre' ? -1 : b.role === 'mestre' ? 1 : a.joinedAt > b.joinedAt ? 1 : -1));
    return out;
  };

  API.setMemberStatus = async function (campaignId, memberId, status) {
    const { camp } = await gmOf(campaignId);
    const m = await DB.get('members', memberId);
    if (!m || m.campaignId !== campaignId) fail('Participante não encontrado.');
    if (m.role === 'mestre') fail('O mestre não pode ser removido da própria campanha.');
    m.status = status;
    await DB.put('members', m);
    await audit(campaignId, 'membro.' + status, 'Definiu participante como ' + status);
    if (status === 'ativo') await notify(m.userId, campaignId, 'Sua entrada em "' + camp.name + '" foi aprovada!', 'aprovacao');
    touch();
    return true;
  };

  API.setMemberRole = async function (campaignId, memberId, role) {
    const { camp } = await gmOf(campaignId);
    const m = await DB.get('members', memberId);
    if (!m || m.campaignId !== campaignId) fail('Participante não encontrado.');
    if (m.userId === camp.ownerId) fail('O criador da campanha não pode perder o papel de mestre.');
    if (!['mestre', 'jogador'].includes(role)) fail('Papel inválido.');
    m.role = role;
    await DB.put('members', m);
    await audit(campaignId, 'membro.papel', 'Alterou papel para ' + role);
    await notify(m.userId, campaignId, 'Seu papel em "' + camp.name + '" agora é ' + role + '.', 'papel');
    touch();
    return true;
  };

  API.removeMember = async function (campaignId, memberId) {
    const { camp } = await gmOf(campaignId);
    const m = await DB.get('members', memberId);
    if (!m || m.campaignId !== campaignId) fail('Participante não encontrado.');
    if (m.userId === camp.ownerId) fail('O criador da campanha não pode ser removido.');
    await DB.del('members', m.id);
    await notify(m.userId, campaignId, 'Você foi removido da campanha "' + camp.name + '".', 'remocao');
    await audit(campaignId, 'membro.removido', 'Removeu um participante');
    touch();
    return true;
  };

  /* ---------------- personagens e fichas ---------------- */
  API.listCharacters = async function () {
    const user = requireUser();
    const chars = await DB.by('characters', 'userId', user.id);
    const sheets = await DB.by('sheets', 'userId', user.id);
    return chars
      .map((c) => ({ ...c, sheetCount: sheets.filter((s) => s.characterId === c.id).length }))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  };

  API.createCharacter = async function (data) {
    const user = requireUser();
    const name = String(data.name || '').trim();
    if (name.length < 2) fail('Informe o nome do personagem.');
    const now = new Date().toISOString();
    const ch = {
      id: U.uid('chr'), userId: user.id, name,
      avatar: data.avatar || '', age: data.age || '', race: data.race || '', klass: data.klass || '',
      origin: data.origin || '', level: U.int(data.level, 1), height: data.height || '', weight: data.weight || '',
      personality: data.personality || '', story: data.story || '', notes: data.notes || '',
      createdAt: now, updatedAt: now
    };
    await DB.put('characters', ch);
    touch();
    return ch;
  };

  API.updateCharacter = async function (id, patch) {
    const user = requireUser();
    const ch = await DB.get('characters', id);
    if (!ch) fail('Personagem não encontrado.');
    if (ch.userId !== user.id) fail('Você só pode editar seus próprios personagens.');
    ['name', 'avatar', 'age', 'race', 'klass', 'origin', 'level', 'height', 'weight', 'personality', 'story', 'notes'].forEach((k) => {
      if (patch[k] !== undefined) ch[k] = patch[k];
    });
    ch.updatedAt = new Date().toISOString();
    await DB.put('characters', ch);
    touch();
    return ch;
  };

  API.deleteCharacter = async function (id) {
    const user = requireUser();
    const ch = await DB.get('characters', id);
    if (!ch) fail('Personagem não encontrado.');
    if (ch.userId !== user.id) fail('Você só pode excluir seus próprios personagens.');
    const sheets = await DB.by('sheets', 'characterId', id);
    for (const s of sheets) await DB.del('sheets', s.id);
    await DB.del('characters', id);
    touch();
    return true;
  };

  API.listSheets = async function (campaignId) {
    const { camp, member } = await campaignAccess(campaignId);
    if (member.status !== 'ativo') return [];
    const sheets = await DB.by('sheets', 'campaignId', campaignId);
    const isGM = member.role === 'mestre';
    const canSeeOthers = isGM || (camp.permissions && camp.permissions.playerSeeOthers);
    const out = sheets.filter((s) => {
      if (isGM) return true;
      if (s.userId === state.user.id) return true;
      return canSeeOthers && s.status === 'aprovada' && !s.hidden;
    }).map((s) => sanitizeSheet(s, camp, isGM, s.userId === state.user.id));
    out.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return out;
  };

  function sanitizeSheet(sheet, camp, isGM, isSelf) {
    const copy = U.clone(sheet);
    if (!isGM) {
      delete copy.gmNotes;
      copy.abilities = (copy.abilities || []).filter((a) => !a.secret);
      copy.items = (copy.items || []).filter((a) => !a.secret);
      if (!isSelf) delete copy.notes;
    }
    copy.baseAttributes = copy.baseAttributes || {};
    return copy;
  }

  API.getSheet = async function (id) {
    const user = requireUser();
    const sheet = await DB.get('sheets', id);
    if (!sheet) fail('Ficha não encontrada.');
    const { camp, member } = await campaignAccess(sheet.campaignId);
    if (member.status !== 'ativo') fail('Sua participação ainda não foi aprovada.');
    const isGM = member.role === 'mestre';
    const isOwner = sheet.userId === user.id;
    if (!isGM && !isOwner) {
      if (!(camp.permissions && camp.permissions.playerSeeOthers) || sheet.status !== 'aprovada') fail('Você não tem acesso a esta ficha.');
    }
    const safeCamp = U.clone(camp);
    if (!isGM) delete safeCamp.gmNotes;
    return { sheet: sanitizeSheet(sheet, camp, isGM, isOwner), campaign: safeCamp, role: member.role, isOwner, isGM };
  };

  API.createSheet = async function (campaignId, characterId, extra) {
    const user = requireUser();
    const { camp, member } = await campaignAccess(campaignId, { active: true });
    const ch = await DB.get('characters', characterId);
    if (!ch || ch.userId !== user.id) fail('Selecione um personagem seu.');
    const existing = (await DB.by('sheets', 'campaignId', campaignId)).find((s) => s.characterId === characterId);
    if (existing) fail('Este personagem já possui uma ficha nesta campanha.');
    const now = new Date().toISOString();
    const baseAttributes = {};
    camp.attributes.forEach((a) => { baseAttributes[a.key] = a.initial != null ? a.initial : 0; });
    const hpMax = U.int(camp.rules.hpBase, 20) + (baseAttributes.CON || 0) * U.int(camp.rules.hpPerCon, 5) + U.int(ch.level, 1) * U.int(camp.rules.hpPerLevel, 5);
    const enMax = U.int(camp.rules.energyBase, 10) + (baseAttributes.ENE || 0) * U.int(camp.rules.energyPerEnergy, 5) + U.int(ch.level, 1) * U.int(camp.rules.energyPerLevel, 3);
    const sheet = {
      id: U.uid('shd'), campaignId, characterId, userId: user.id,
      name: ch.name, avatar: ch.avatar || '', age: ch.age, race: ch.race, klass: ch.klass, origin: ch.origin,
      level: U.int(ch.level, 1), xp: 0,
      height: ch.height, weight: ch.weight, personality: ch.personality, story: ch.story, notes: ch.notes || '',
      hp: hpMax, hpMaxOverride: '', energy: enMax, energyMaxOverride: '',
      defenseOverride: '', movementOverride: '',
      baseAttributes, attrBonuses: [], skills: {}, abilities: [], transformations: [], items: [], effects: [],
      status: member.role === 'mestre' || (camp.permissions && camp.permissions.autoApproveSheets) ? 'aprovada' : 'pendente',
      gmNotes: '', lockedFields: [], hidden: false, log: [],
      createdAt: now, updatedAt: now,
      ...(extra || {})
    };
    await DB.put('sheets', sheet);
    const gm = (await DB.by('members', 'campaignId', campaignId)).find((m) => m.role === 'mestre');
    if (gm && sheet.status === 'pendente') await notify(gm.userId, campaignId, user.name + ' enviou a ficha "' + sheet.name + '" para aprovação.', 'ficha');
    await audit(campaignId, 'ficha.criada', 'Criou a ficha "' + sheet.name + '"');
    touch();
    return sheet;
  };

  API.updateSheet = async function (id, patch) {
    const user = requireUser();
    const sheet = await DB.get('sheets', id);
    if (!sheet) fail('Ficha não encontrada.');
    const { camp, member } = await campaignAccess(sheet.campaignId, { active: true });
    const isGM = member.role === 'mestre';
    const isOwner = sheet.userId === user.id;
    if (!isGM && !isOwner) fail('Você não pode editar esta ficha.');
    const perms = camp.permissions || {};
    if (!isGM) {
      if (!perms.playerEditSheet) fail('O mestre desativou a edição de fichas pelos jogadores.');
      const locked = [].concat(camp.lockedFields || [], sheet.lockedFields || []);
      const adminKeys = ['status', 'gmNotes', 'lockedFields', 'level', 'xp', 'hidden', 'hpMaxOverride', 'energyMaxOverride', 'defenseOverride', 'movementOverride'];
      const lockGroups = { hp: 'vitals', energy: 'vitals', hpMaxOverride: 'vitals', energyMaxOverride: 'vitals', name: 'name', avatar: 'avatar', story: 'story', notes: 'notes', custom: 'custom', transformations: 'abilities', xp: 'level' };
      Object.keys(patch).forEach((k) => {
        if (adminKeys.indexOf(k) >= 0) fail('O campo "' + k + '" só pode ser alterado pelo mestre.');
        if (locked.indexOf(k) >= 0 || (lockGroups[k] && locked.indexOf(lockGroups[k]) >= 0)) fail('O campo "' + k + '" está bloqueado pelo mestre.');
        if (k === 'baseAttributes' && !perms.playerEditAttributes) fail('Você não tem permissão para alterar atributos base.');
        if (k === 'abilities' && !perms.playerAddAbilities) fail('Você não tem permissão para criar habilidades.');
        if (k === 'items' && !perms.playerAddItems) fail('Você não tem permissão para alterar o inventário.');
        if ((k === 'hp' || k === 'energy') && !perms.playerEditVitals) fail('Você não pode alterar PV/Energia.');
      });
    }
    const editable = ['name', 'avatar', 'age', 'race', 'klass', 'origin', 'level', 'xp', 'height', 'weight', 'personality', 'story', 'notes', 'hp', 'energy', 'hpMaxOverride', 'energyMaxOverride', 'defenseOverride', 'movementOverride', 'baseAttributes', 'attrBonuses', 'skills', 'abilities', 'transformations', 'items', 'effects', 'status', 'gmNotes', 'lockedFields', 'hidden', 'custom'];
    editable.forEach((k) => { if (patch[k] !== undefined) sheet[k] = patch[k]; });
    if (patch.log) sheet.log = patch.log;
    const comp = computeSheet(sheet, camp);
    sheet.hp = Math.max(0, Math.min(U.int(sheet.hp, 0), comp.hpMax));
    sheet.energy = Math.max(0, Math.min(U.int(sheet.energy, 0), comp.energyMax));
    sheet.updatedAt = new Date().toISOString();
    await DB.put('sheets', sheet);
    if (isGM) await audit(sheet.campaignId, 'ficha.editada', 'Mestre alterou a ficha "' + sheet.name + '"');
    touch();
    return sheet;
  };

  API.deleteSheet = async function (id) {
    const sheet = await DB.get('sheets', id);
    if (!sheet) fail('Ficha não encontrada.');
    const { member } = await campaignAccess(sheet.campaignId);
    if (member.role !== 'mestre' && sheet.userId !== state.user.id) fail('Você não pode excluir esta ficha.');
    await DB.del('sheets', id);
    await audit(sheet.campaignId, 'ficha.excluida', 'Excluiu a ficha "' + sheet.name + '"');
    touch();
    return true;
  };

  API.approveSheet = async function (id, status) {
    const sheet = await DB.get('sheets', id);
    if (!sheet) fail('Ficha não encontrada.');
    const { camp } = await gmOf(sheet.campaignId);
    if (!['aprovada', 'reprovada', 'pendente'].includes(status)) fail('Status inválido.');
    sheet.status = status;
    sheet.updatedAt = new Date().toISOString();
    await DB.put('sheets', sheet);
    await notify(sheet.userId, sheet.campaignId, 'Sua ficha "' + sheet.name + '" em "' + camp.name + '" foi ' + status + '.', 'ficha');
    await audit(sheet.campaignId, 'ficha.' + status, 'Ficha "' + sheet.name + '" marcada como ' + status);
    touch();
    return true;
  };

  async function mutateSheet(id, fn, gate) {
    const user = requireUser();
    const sheet = await DB.get('sheets', id);
    if (!sheet) fail('Ficha não encontrada.');
    const { camp, member } = await campaignAccess(sheet.campaignId, { active: true });
    const isGM = member.role === 'mestre';
    const isOwner = sheet.userId === user.id;
    if (!isGM && !isOwner) fail('Você não pode alterar esta ficha.');
    if (!isGM && gate && !gate(camp.permissions || {})) fail('O mestre desativou esta ação para jogadores.');
    await fn(sheet, camp, { isGM, isOwner, user });
    sheet.updatedAt = new Date().toISOString();
    await DB.put('sheets', sheet);
    touch();
    return sheet;
  }

  /* ---------------- habilidades / transformações / itens ---------------- */
  API.addAbility = function (sheetId, data) {
    return mutateSheet(sheetId, (sheet) => {
      if (!String(data.name || '').trim()) fail('Dê um nome à habilidade.');
      sheet.abilities = sheet.abilities || [];
      sheet.abilities.push({
        id: U.uid('ab'), name: String(data.name).trim(), description: data.description || '',
        type: data.type || 'ativa', cost: U.int(data.cost, 0), damage: data.damage || '',
        range: data.range || '', duration: data.duration || '', cooldown: U.int(data.cooldown, 0), cooldownLeft: 0,
        effects: data.effects || '', requirements: data.requirements || '', image: data.image || '',
        passive: data.type === 'passiva' || !!data.passive,
        passiveBonuses: data.passiveBonuses || [], uses: 0, secret: !!data.secret
      });
    }, (p) => p.playerAddAbilities);
  };

  API.updateAbility = function (sheetId, abilityId, data) {
    return mutateSheet(sheetId, (sheet) => {
      const ab = (sheet.abilities || []).find((a) => a.id === abilityId);
      if (!ab) fail('Habilidade não encontrada.');
      Object.assign(ab, data, { id: ab.id });
    }, (p) => p.playerAddAbilities);
  };

  API.removeAbility = function (sheetId, abilityId) {
    return mutateSheet(sheetId, (sheet) => {
      sheet.abilities = (sheet.abilities || []).filter((a) => a.id !== abilityId);
    }, (p) => p.playerAddAbilities);
  };

  API.useAbility = async function (sheetId, abilityId) {
    const user = requireUser();
    const sheet = await DB.get('sheets', sheetId);
    if (!sheet) fail('Ficha não encontrada.');
    const { camp, member } = await campaignAccess(sheet.campaignId, { active: true });
    if (member.role !== 'mestre' && sheet.userId !== user.id) fail('Você não pode usar habilidades desta ficha.');
    const ab = (sheet.abilities || []).find((a) => a.id === abilityId);
    if (!ab) fail('Habilidade não encontrada.');
    if (ab.cooldownLeft > 0) fail('Habilidade em recarga (' + ab.cooldownLeft + ' rodada(s)).');
    const cost = U.int(ab.cost, 0);
    if (cost > U.int(sheet.energy, 0)) fail('Energia insuficiente. Necessário: ' + cost + ', disponível: ' + sheet.energy + '.');
    const comp = computeSheet(sheet, camp);
    let roll = null;
    if (ab.damage && String(ab.damage).trim()) {
      const vars = buildVars(sheet, camp, comp);
      roll = Roller.evaluate(ab.damage, vars, {});
    }
    sheet.energy = U.int(sheet.energy, 0) - cost;
    ab.uses = U.int(ab.uses, 0) + 1;
    ab.cooldownLeft = U.int(ab.cooldown, 0);
    sheet.log = sheet.log || [];
    sheet.log.unshift({ at: new Date().toISOString(), text: 'Usou ' + ab.name + (roll ? ' · ' + roll.total + ' (' + ab.damage + ')' : '') });
    sheet.log = sheet.log.slice(0, 60);
    await DB.put('sheets', sheet);
    await audit(sheet.campaignId, 'habilidade.usada', sheet.name + ' usou "' + ab.name + '"' + (roll ? ' e rolou ' + roll.total : ''));
    if (roll) {
      await API.roll(sheet.campaignId, {
        sheetId, mode: 'formula', formula: ab.damage, title: ab.name + ' · dano', visibility: 'publica', _preRolled: roll
      });
    }
    touch();
    return { sheet, roll, cost };
  };

  API.addTransformation = function (sheetId, data) {
    return mutateSheet(sheetId, (sheet) => {
      if (!String(data.name || '').trim()) fail('Dê um nome à transformação.');
      sheet.transformations = sheet.transformations || [];
      sheet.transformations.push({
        id: U.uid('trf'), name: String(data.name).trim(), description: data.description || '', image: data.image || '',
        bonuses: data.bonuses || [], multipliers: data.multipliers || [],
        energyCost: U.int(data.energyCost, 0), energyPerRound: U.int(data.energyPerRound, 0),
        duration: U.int(data.duration, 0), roundsLeft: 0, active: false,
        requirements: data.requirements || '', consequences: data.consequences || ''
      });
    }, (p) => p.playerAddAbilities);
  };

  API.updateTransformation = function (sheetId, id, data) {
    return mutateSheet(sheetId, (sheet) => {
      const t = (sheet.transformations || []).find((x) => x.id === id);
      if (!t) fail('Transformação não encontrada.');
      Object.assign(t, data, { id: t.id });
    }, (p) => p.playerAddAbilities);
  };

  API.removeTransformation = function (sheetId, id) {
    return mutateSheet(sheetId, (sheet) => {
      sheet.transformations = (sheet.transformations || []).filter((t) => t.id !== id);
    }, (p) => p.playerAddAbilities);
  };

  API.toggleTransformation = function (sheetId, id) {
    return mutateSheet(sheetId, (sheet) => {
      const t = (sheet.transformations || []).find((x) => x.id === id);
      if (!t) fail('Transformação não encontrada.');
      if (!t.active) {
        const cost = U.int(t.energyCost, 0);
        if (cost > U.int(sheet.energy, 0)) fail('Energia insuficiente para ativar (necessário ' + cost + ').');
        sheet.energy = U.int(sheet.energy, 0) - cost;
        t.active = true;
        t.roundsLeft = U.int(t.duration, 0) || 0;
        sheet.log = sheet.log || [];
        sheet.log.unshift({ at: new Date().toISOString(), text: 'Ativou ' + t.name + (cost ? ' (−' + cost + ' energia)' : '') });
      } else {
        t.active = false; t.roundsLeft = 0;
        sheet.log = sheet.log || [];
        sheet.log.unshift({ at: new Date().toISOString(), text: 'Desativou ' + t.name });
      }
      sheet.log = sheet.log.slice(0, 60);
    });
  };

  API.addItem = function (sheetId, data) {
    return mutateSheet(sheetId, (sheet) => {
      if (!String(data.name || '').trim()) fail('Dê um nome ao item.');
      sheet.items = sheet.items || [];
      sheet.items.push({
        id: U.uid('itm'), name: String(data.name).trim(), image: data.image || '', rarity: data.rarity || 'comum',
        description: data.description || '', qty: Math.max(1, U.int(data.qty, 1)), equipped: !!data.equipped,
        bonuses: data.bonuses || [], penalties: data.penalties || [], defense: U.int(data.defense, 0),
        damage: data.damage || '', abilityText: data.abilityText || '', secret: !!data.secret
      });
    }, (p) => p.playerAddItems);
  };

  API.updateItem = function (sheetId, itemId, data) {
    return mutateSheet(sheetId, (sheet) => {
      const it = (sheet.items || []).find((x) => x.id === itemId);
      if (!it) fail('Item não encontrado.');
      Object.assign(it, data, { id: it.id });
    }, (p) => p.playerAddItems);
  };

  API.removeItem = function (sheetId, itemId) {
    return mutateSheet(sheetId, (sheet) => {
      sheet.items = (sheet.items || []).filter((x) => x.id !== itemId);
    }, (p) => p.playerAddItems);
  };

  API.toggleEquip = function (sheetId, itemId) {
    return mutateSheet(sheetId, (sheet) => {
      const it = (sheet.items || []).find((x) => x.id === itemId);
      if (!it) fail('Item não encontrado.');
      it.equipped = !it.equipped;
    }, (p) => p.playerAddItems);
  };

  API.restSheet = function (sheetId) {
    return mutateSheet(sheetId, (sheet, camp) => {
      const comp = computeSheet(sheet, camp);
      sheet.hp = comp.hpMax;
      sheet.energy = comp.energyMax;
      sheet.effects = [];
      (sheet.transformations || []).forEach((t) => { t.active = false; t.roundsLeft = 0; });
      (sheet.abilities || []).forEach((a) => { a.cooldownLeft = 0; });
      sheet.log = sheet.log || [];
      sheet.log.unshift({ at: new Date().toISOString(), text: 'Descansou: PV e energia restaurados.' });
    });
  };

  /* ---------------- rolagens ---------------- */
  function buildVars(sheet, camp, comp) {
    comp = comp || computeSheet(sheet, camp);
    const vars = { NIVEL: comp.level };
    (camp.attributes || []).forEach((a) => {
      const v = comp.attrs[a.key] ? comp.attrs[a.key].total : 0;
      vars[a.key] = v;
      vars[String(a.key).toUpperCase()] = v;
    });
    vars.PV = U.int(sheet.hp, 0); vars.ENERGIA = U.int(sheet.energy, 0); vars.DEFESA = comp.defense;
    return vars;
  }
  C.buildVars = buildVars;
  C.computeSheet = computeSheet;

  API.roll = async function (campaignId, payload) {
    const user = requireUser();
    const { camp, member } = await campaignAccess(campaignId, { active: true });
    let sheet = null;
    if (payload.sheetId) {
      sheet = await DB.get('sheets', payload.sheetId);
      if (!sheet || sheet.campaignId !== campaignId) fail('Ficha inválida para esta campanha.');
      if (member.role !== 'mestre' && sheet.userId !== user.id) fail('Você só pode rolar pela sua própria ficha.');
    }
    let result;
    let label = payload.title || '';
    if (payload.mode === 'op') {
      if (!sheet) fail('Selecione um personagem para usar o modo por atributo.');
      const comp = computeSheet(sheet, camp);
      const attrKey = payload.attr || (camp.attributes[0] && camp.attributes[0].key);
      const attr = comp.attrs[attrKey];
      if (!attr) fail('Atributo inválido.');
      const skill = (comp.skills || []).find((s) => s.key === payload.skill);
      const bonus = skill ? skill.grade : 0;
      result = Roller.op({ count: attr.total, bonus, advantage: payload.advantage || 'none' });
      result.attrKey = attrKey;
      result.attrName = attr.name;
      result.bonus = bonus;
      label = label || (skill ? skill.name : attr.name);
      result.formula = (skill ? skill.name + ': ' : attr.name + ': ') + result.formula + (bonus ? ' + ' + bonus : '');
    } else {
      if (!payload._preRolled && !payload.formula) fail('Informe a fórmula.');
      if (payload._preRolled) result = payload._preRolled;
      else {
        if (!sheet) fail('Selecione um personagem para usar os valores da ficha.');
        const vars = buildVars(sheet, camp);
        result = Roller.evaluate(payload.formula, vars, { advantage: payload.advantage || 'none' });
      }
      label = label || 'Rolagem personalizada';
    }
    const roll = {
      id: U.uid('rol'), campaignId, sheetId: sheet ? sheet.id : null, sheetName: sheet ? sheet.name : user.name,
      userId: user.id, userName: user.name, title: label,
      formula: result.formula, total: result.total, dice: result.dice, terms: result.terms,
      crit: result.crit, fumble: result.fumble, mode: payload.mode || 'formula',
      visibility: payload.visibility === 'secreta' && member.role !== 'mestre' ? 'publica' : payload.visibility || 'publica',
      createdAt: new Date().toISOString()
    };
    await DB.put('rolls', roll);
    await pruneRolls(campaignId);
    touch();
    return roll;
  };

  async function pruneRolls(campaignId) {
    const rolls = await DB.by('rolls', 'campaignId', campaignId);
    const limit = (window.CRONICAS_CONFIG && CRONICAS_CONFIG.maxLocalRolls) || 500;
    if (rolls.length <= limit) return;
    rolls.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    for (const r of rolls.slice(limit)) await DB.del('rolls', r.id);
  }

  API.listRolls = async function (campaignId, limit) {
    const { camp, member } = await campaignAccess(campaignId);
    const rolls = await DB.by('rolls', 'campaignId', campaignId);
    const isGM = member.role === 'mestre';
    const canSeeSecret = isGM || (camp.permissions && camp.permissions.playerSeeSecretRolls);
    return rolls.filter((r) => {
      if (r.visibility === 'secreta') return canSeeSecret || r.userId === state.user.id;
      return true;
    }).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, limit || 120);
  };

  API.deleteRoll = async function (id) {
    const user = requireUser();
    const r = await DB.get('rolls', id);
    if (!r) return true;
    const { member } = await campaignAccess(r.campaignId);
    if (member.role !== 'mestre' && r.userId !== user.id) fail('Sem permissão.');
    await DB.del('rolls', id);
    touch();
    return true;
  };

  /* ---------------- NPCs / bestiário ---------------- */
  API.listNpcs = async function (campaignId) {
    const { member } = await campaignAccess(campaignId);
    const npcs = await DB.by('npcs', 'campaignId', campaignId);
    if (member.role === 'mestre') return npcs;
    return npcs.filter((n) => n.visible !== false);
  };

  API.saveNpc = async function (campaignId, data) {
    await gmOf(campaignId);
    const id = data.id || U.uid('npc');
    const npc = {
      id, campaignId, name: String(data.name || '').trim() || 'Criatura', kind: data.kind || 'npc',
      avatar: data.avatar || '', hp: U.int(data.hp, 10), hpMax: U.int(data.hpMax, data.hp || 10),
      defense: U.int(data.defense, 10), attack: data.attack || '', description: data.description || '',
      notes: data.notes || '', visible: data.visible !== false, createdAt: data.createdAt || new Date().toISOString()
    };
    if (!npc.hpMax) npc.hpMax = npc.hp;
    await DB.put('npcs', npc);
    await audit(campaignId, 'npc.salvo', 'Salvou "' + npc.name + '" no bestiário');
    touch();
    return npc;
  };

  API.deleteNpc = async function (id) {
    const npc = await DB.get('npcs', id);
    if (!npc) return true;
    await gmOf(npc.campaignId);
    await DB.del('npcs', id);
    touch();
    return true;
  };

  /* ---------------- combate ---------------- */
  API.listCombats = async function (campaignId) {
    await campaignAccess(campaignId);
    const list = await DB.by('combats', 'campaignId', campaignId);
    return list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  };

  API.getCombat = async function (id) {
    const c = await DB.get('combats', id);
    if (!c) fail('Combate não encontrado.');
    const ctx = await campaignAccess(c.campaignId);
    return { combat: c, role: ctx.member.role };
  };

  API.createCombat = async function (campaignId, data) {
    const { camp } = await gmOf(campaignId);
    const ids = data.sheetIds || [];
    const npcIds = data.npcIds || [];
    const parts = [];
    for (const sid of ids) {
      const s = await DB.get('sheets', sid);
      if (!s || s.campaignId !== campaignId) continue;
      const comp = computeSheet(s, camp);
      const initSkill = (comp.skills || []).find((x) => x.key === 'iniciativa');
      const ini = Roller.evaluate('1d20', {}) .total + (comp.attrs.DES ? comp.attrs.DES.total : 0) + (initSkill ? initSkill.grade : 0);
      parts.push({
        id: U.uid('par'), kind: 'sheet', refId: sid, name: s.name, avatar: s.avatar || '',
        initiative: ini, hp: U.int(s.hp, 0), hpMax: comp.hpMax, energy: U.int(s.energy, 0), energyMax: comp.energyMax,
        conditions: [], notes: ''
      });
    }
    for (const nid of npcIds) {
      const n = await DB.get('npcs', nid);
      if (!n || n.campaignId !== campaignId) continue;
      const ini = Roller.evaluate('1d20', {}).total + Math.floor(n.defense / 2);
      parts.push({
        id: U.uid('par'), kind: 'npc', refId: n.id, name: n.name, avatar: n.avatar || '',
        initiative: ini, hp: U.int(n.hp, 0), hpMax: n.hpMax || n.hp, energy: 0, energyMax: 0, conditions: [], notes: ''
      });
    }
    if (!parts.length) fail('Selecione ao menos um participante.');
    parts.sort((a, b) => b.initiative - a.initiative);
    const combat = {
      id: U.uid('cmb'), campaignId, name: data.name || 'Combate', status: 'ativo', round: 1, turn: 0,
      participants: parts, log: [{ at: new Date().toISOString(), text: 'Combate iniciado com ' + parts.length + ' participantes.' }],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    await DB.put('combats', combat);
    await audit(campaignId, 'combate.iniciado', 'Iniciou o combate "' + combat.name + '"');
    touch();
    return combat;
  };

  async function mutateCombat(id, fn) {
    const c = await DB.get('combats', id);
    if (!c) fail('Combate não encontrado.');
    const { camp, member } = await campaignAccess(c.campaignId, { active: true });
    if (member.role !== 'mestre') fail('Apenas o mestre controla o combate.');
    await fn(c, camp);
    c.updatedAt = new Date().toISOString();
    await DB.put('combats', c);
    touch();
    return c;
  }

  function logCombat(c, text) {
    c.log = c.log || [];
    c.log.unshift({ at: new Date().toISOString(), text });
    c.log = c.log.slice(0, 120);
  }

  async function syncParticipant(c, part, camp) {
    if (part.kind === 'sheet' && part.refId) {
      const s = await DB.get('sheets', part.refId);
      if (s) { s.hp = Math.max(0, part.hp); s.energy = Math.max(0, part.energy); await DB.put('sheets', s); }
    }
  }

  API.combatAction = async function (id, action, payload) {
    payload = payload || {};
    return mutateCombat(id, async (c, camp) => {
      if (action === 'next') {
        if (c.status !== 'ativo') fail('O combate não está ativo.');
        c.turn++;
        if (c.turn >= c.participants.length) { c.turn = 0; c.round++; }
        const p = c.participants[c.turn];
        if (p) {
          const s = p.kind === 'sheet' ? await DB.get('sheets', p.refId) : null;
          if (s) {
            const comp = computeSheet(s, camp);
            (s.transformations || []).forEach((t) => {
              if (!t.active) return;
              if (t.roundsLeft > 0) t.roundsLeft--;
              const cost = U.int(t.energyPerRound, 0);
              if (cost > 0) {
                s.energy = Math.max(0, U.int(s.energy, 0) - cost);
                p.energy = s.energy;
                if (s.energy <= 0 && t.energyPerRound > 0) { t.active = false; t.roundsLeft = 0; logCombat(c, 'Transformação ' + t.name + ' caiu por falta de energia.'); }
              }
              if (t.roundsLeft === 0 && t.duration > 0) { t.active = false; logCombat(c, 'Transformação ' + t.name + ' terminou.'); }
            });
            s.abilities = (s.abilities || []).map((a) => { if (a.cooldownLeft > 0) a.cooldownLeft--; return a; });
            await DB.put('sheets', s);
          }
          logCombat(c, 'Turno de ' + p.name + ' (rodada ' + c.round + ').');
        }
      } else if (action === 'damage' || action === 'heal') {
        const p = c.participants.find((x) => x.id === payload.participantId);
        if (!p) fail('Participante não encontrado.');
        const amount = Math.max(0, U.int(payload.amount, 0));
        const before = p.hp;
        p.hp = action === 'damage' ? Math.max(0, p.hp - amount) : Math.min(p.hpMax, p.hp + amount);
        await syncParticipant(c, p, camp);
        logCombat(c, (action === 'damage' ? 'Dano de ' : 'Cura de ') + amount + ' em ' + p.name + ' (' + before + ' → ' + p.hp + '/' + p.hpMax + ')');
      } else if (action === 'energy') {
        const p = c.participants.find((x) => x.id === payload.participantId);
        if (!p) fail('Participante não encontrado.');
        const amount = U.int(payload.amount, 0);
        p.energy = Math.max(0, Math.min(p.energyMax, p.energy + amount));
        await syncParticipant(c, p, camp);
        logCombat(c, (amount >= 0 ? 'Energia +' : 'Energia ') + amount + ' em ' + p.name);
      } else if (action === 'condition') {
        const p = c.participants.find((x) => x.id === payload.participantId);
        if (!p) fail('Participante não encontrado.');
        p.conditions = p.conditions || [];
        if (payload.condition) { p.conditions.push(payload.condition); logCombat(c, p.name + ' recebeu a condição "' + payload.condition + '".'); }
      } else if (action === 'removeCondition') {
        const p = c.participants.find((x) => x.id === payload.participantId);
        if (!p) return;
        p.conditions = (p.conditions || []).filter((x) => x !== payload.condition);
        logCombat(c, p.name + ' não está mais "' + payload.condition + '".');
      } else if (action === 'pause') {
        c.status = 'pausado'; logCombat(c, 'Combate pausado.');
      } else if (action === 'resume') {
        c.status = 'ativo'; logCombat(c, 'Combate retomado.');
      } else if (action === 'finish') {
        c.status = 'finalizado'; logCombat(c, 'Combate finalizado.');
      } else if (action === 'addConditionNote') {
        logCombat(c, payload.text || '');
      } else {
        fail('Ação de combate desconhecida.');
      }
    });
  };

  API.deleteCombat = async function (id) {
    const c = await DB.get('combats', id);
    if (!c) return true;
    await gmOf(c.campaignId);
    await DB.del('combats', id);
    touch();
    return true;
  };

  /* ---------------- diário, auditoria, notificações ---------------- */
  async function audit(campaignId, action, detail) {
    if (!state.user) return;
    await DB.put('audit', {
      id: U.uid('aud'), campaignId, userId: state.user.id, userName: state.user.name,
      action, detail, at: new Date().toISOString()
    });
  }

  API.listAudit = async function (campaignId) {
    await gmOf(campaignId);
    const list = await DB.by('audit', 'campaignId', campaignId);
    return list.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 150);
  };

  async function notify(userId, campaignId, text, type) {
    await DB.put('notifications', {
      id: U.uid('ntf'), userId, campaignId, text, type: type || 'info', read: false, at: new Date().toISOString()
    });
  }
  API.notify = notify;

  API.listNotifications = async function () {
    const user = requireUser();
    const list = await DB.by('notifications', 'userId', user.id);
    return list.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 40);
  };

  API.markNotificationsRead = async function () {
    const user = requireUser();
    const list = await DB.by('notifications', 'userId', user.id);
    for (const n of list) { if (!n.read) { n.read = true; await DB.put('notifications', n); } }
    touch();
    return true;
  };

  API.stats = async function () {
    const user = requireUser();
    const [members, chars, sheets, rolls] = await Promise.all([
      DB.by('members', 'userId', user.id), DB.by('characters', 'userId', user.id),
      DB.by('sheets', 'userId', user.id), DB.by('rolls', 'userId', user.id)
    ]);
    const activeCamps = [];
    for (const m of members) { const c = await DB.get('campaigns', m.campaignId); if (c && !c.archived) activeCamps.push(c); }
    return { campaigns: activeCamps.length, characters: chars.length, sheets: sheets.length, rolls: rolls.length };
  };

  /* ---------------- demonstração ---------------- */
  API.demoLogin = async function () {
    const email = 'demo@cronicas.app';
    const pass = 'demo1234';
    let list = await DB.by('users', 'email', email);
    let user = list[0];
    if (!user) {
      const salt = randomSalt();
      user = {
        id: U.uid('usr'), name: 'Aria Vento-Cinza', email, avatar: '', bio: 'Mestre de Aethermoor e viajante de Neo-Tóquio.',
        salt, hash: await hashPassword(pass, salt), recoveryHash: await hashPassword('DEMO-0000', salt), createdAt: new Date().toISOString()
      };
      await DB.put('users', user);
    }
    await startSession(user);
    const owned = await DB.by('campaigns', 'ownerId', user.id);
    if (!owned.length) await seedDemo(user);
    state.user = await DB.get('users', user.id);
    touch();
    return publicUser(state.user);
  };

  async function seedDemo(user) {
    const pass = 'demo1234';
    const now = new Date().toISOString();
    const camp = newCampaign({
      name: 'Lendas de Aethermoor', universe: 'Fantasia Medieval', coverPreset: 'fantasy',
      description: 'Uma era de reinos partidos, magia antiga e dragões adormecidos sob as montanhas de gelo.',
      story: 'Há mil anos, os Sete Selos mantiveram o Vazio adormecido. Agora o primeiro deles se rompeu. Os heróis de Aethermoor precisam reunir os fragmentos antes que a Noite Sem Estrelas caia sobre o continente.',
      maxPlayers: 6, theme: { accent: '#8b5cf6', accent2: '#22d3ee' }
    }, user.id);
    camp.rules = Object.assign(camp.rules, { hpBase: 24, hpPerCon: 6, energyBase: 12, energyPerEnergy: 6 });
    await DB.put('campaigns', camp);
    await DB.put('members', { id: U.uid('mem'), campaignId: camp.id, userId: user.id, role: 'mestre', status: 'ativo', joinedAt: now });

    const gmSalt = randomSalt();
    let gm = (await DB.by('users', 'email', 'mestre@cronicas.app'))[0];
    if (!gm) {
      gm = { id: U.uid('usr'), name: 'Thales Corvo', email: 'mestre@cronicas.app', avatar: '', bio: 'Narrador de Neo-Tóquio.', salt: gmSalt, hash: await hashPassword(pass, gmSalt), recoveryHash: await hashPassword('DEMO-1111', gmSalt), createdAt: now };
      await DB.put('users', gm);
    }
    await DB.put('members', { id: U.uid('mem'), campaignId: camp.id, userId: gm.id, role: 'jogador', status: 'ativo', joinedAt: now });

    async function mkSheet(owner, data, extras) {
      const base = { DES: 2, FOR: 2, CON: 2, CAR: 2, INT: 2, SAB: 2, ENE: 2 };
      const attrs = Object.assign(base, data.baseAttributes || {});
      const hpMax = camp.rules.hpBase + attrs.CON * camp.rules.hpPerCon + data.level * camp.rules.hpPerLevel;
      const enMax = camp.rules.energyBase + attrs.ENE * camp.rules.energyPerEnergy + data.level * camp.rules.energyPerLevel;
      const sheet = Object.assign({
        id: U.uid('shd'), campaignId: camp.id, characterId: U.uid('chr'), userId: owner.id,
        name: data.name, avatar: '', age: data.age || '', race: data.race || '', klass: data.klass || '', origin: data.origin || '',
        level: data.level || 1, xp: data.xp || 0, height: '', weight: '', personality: data.personality || '', story: data.story || '', notes: '',
        hp: hpMax, hpMaxOverride: '', energy: enMax, energyMaxOverride: '', defenseOverride: '', movementOverride: '',
        baseAttributes: attrs, attrBonuses: [], skills: data.skills || {}, abilities: [], transformations: [], items: [], effects: [],
        status: 'aprovada', gmNotes: '', lockedFields: [], hidden: false, log: [],
        createdAt: now, updatedAt: now
      }, extras || {});
      await DB.put('sheets', sheet);
      return sheet;
    }

    const kael = await mkSheet(user, {
      name: 'Kael Draven', age: '24', race: 'Meio-elfo', klass: 'Cavaleiro Rúnico', origin: 'Órfão de Vharen',
      personality: 'Silencioso, leal e teimoso.', story: 'Carrega a espada do pai, forjada com uma runa que sussurra nomes de dragões.',
      level: 5, xp: 340, baseAttributes: { FOR: 4, CON: 3, DES: 3, SAB: 2, ENE: 1 },
      skills: { atletismo: 'treinado', luta: 'veterano', fortitude: 'treinado', iniciativa: 'treinado', vontade: 'treinado', percepcao: 'treinado' }
    });
    kael.abilities = [
      { id: U.uid('ab'), name: 'Corte do Selo', description: 'Um golpe descendente carregado de energia rúnica.', type: 'ativa', cost: 8, damage: '2d8 + @FOR', range: 'Corpo a corpo', duration: 'Instantâneo', cooldown: 2, cooldownLeft: 0, effects: 'Ignora 2 de defesa.', requirements: '', passive: false, passiveBonuses: [], uses: 0 },
      { id: U.uid('ab'), name: 'Pele de Pedra', description: 'Runa de proteção antiga que endurece a pele.', type: 'passiva', cost: 0, damage: '', range: 'Pessoal', duration: 'Permanente', cooldown: 0, cooldownLeft: 0, effects: '+1 Constituição.', requirements: '', passive: true, passiveBonuses: [{ attr: 'CON', value: 1 }], uses: 0 }
    ];
    kael.items = [
      { id: U.uid('itm'), name: 'Lâmina de Vharen', image: '🗡️', rarity: 'raro', description: 'Espada herdada, runas azuis pulsando.', qty: 1, equipped: true, bonuses: [{ attr: 'FOR', value: 1 }], penalties: [], defense: 0, damage: '1d10 + @FOR', abilityText: 'Corte do Selo', secret: false },
      { id: U.uid('itm'), name: 'Manto do Viajante', image: '🧥', rarity: 'comum', description: 'Tecido grosso resistente ao frio.', qty: 1, equipped: true, bonuses: [], penalties: [], defense: 1, damage: '', abilityText: '', secret: false },
      { id: U.uid('itm'), name: 'Poção de Cura', image: '🧪', rarity: 'comum', description: 'Restaura 2d6+2 de vida.', qty: 3, equipped: false, bonuses: [], penalties: [], defense: 0, damage: '', abilityText: 'Cura 2d6+2', secret: false }
    ];
    kael.transformations = [
      { id: U.uid('trf'), name: 'Despertar Rúnico', description: 'As runas se acendem e a força do portador é amplificada.', image: '', bonuses: [{ attr: 'FOR', value: 2, mode: 'add' }], multipliers: [{ attr: 'FOR', value: 1.5 }], energyCost: 6, energyPerRound: 2, duration: 4, roundsLeft: 0, active: false, requirements: 'Nível 3', consequences: 'Fica exausto ao terminar.', }
    ];
    await DB.put('sheets', kael);

    const seraph = await mkSheet(gm, {
      name: 'Seraphine Vale', age: '31', race: 'Humana', klass: 'Clériga do Véu', origin: 'Torre de Marfim',
      personality: 'Serena, observadora, implacável com hereges.', story: 'Guardiã de um dos Sete Selos, exilada por duvidar da Igreja.',
      level: 4, xp: 210, baseAttributes: { SAB: 4, CON: 2, CAR: 3, INT: 3 },
      skills: { religiao: 'veterano', vontade: 'treinado', medicina: 'treinado', diplomacia: 'treinado', percepcao: 'treinado' }
    });
    seraph.abilities = [{ id: U.uid('ab'), name: 'Luz do Selo', description: 'Um clarão sagrado que queima o Vazio.', type: 'ativa', cost: 6, damage: '2d6 + @SAB', range: '9 metros', duration: 'Instantâneo', cooldown: 1, cooldownLeft: 0, effects: 'Cura aliados em 3m.', requirements: '', passive: false, passiveBonuses: [], uses: 0 }];
    await DB.put('sheets', seraph);

    await DB.put('npcs', { id: U.uid('npc'), campaignId: camp.id, name: 'Sombra do Selo', kind: 'inimigo', avatar: '', hp: 45, hpMax: 45, defense: 14, attack: '2d6+3', description: 'Uma silhueta de fumaça com olhos de brasa.', notes: 'Fraqueza: luz sagrada.', visible: true, createdAt: now });

    await DB.put('rolls', { id: U.uid('rol'), campaignId: camp.id, sheetId: kael.id, sheetName: kael.name, userId: user.id, userName: user.name, title: 'Corte do Selo · ataque', formula: '3d20 (maior) + 10', total: 24, dice: [{ sides: 20, count: 3, results: [14, 8, 11], kept: [14], keptIdx: [0], sum: 14 }], terms: [], crit: false, fumble: false, mode: 'op', visibility: 'publica', createdAt: new Date(Date.now() - 3600e3).toISOString() });
    await DB.put('rolls', { id: U.uid('rol'), campaignId: camp.id, sheetId: seraph.id, sheetName: seraph.name, userId: gm.id, userName: gm.name, title: 'Luz do Selo · dano', formula: '2d6 + @SAB', total: 13, dice: [{ sides: 6, count: 2, results: [4, 4], kept: [4, 4], keptIdx: [0, 1], sum: 8 }], terms: [], crit: false, fumble: false, mode: 'formula', visibility: 'publica', createdAt: new Date(Date.now() - 1800e3).toISOString() });

    await DB.put('combats', {
      id: U.uid('cmb'), campaignId: camp.id, name: 'Emboscada na Ponte de Gelo', status: 'ativo', round: 2, turn: 0,
      participants: [
        { id: U.uid('par'), kind: 'sheet', refId: kael.id, name: kael.name, avatar: '', initiative: 19, hp: kael.hp - 8, hpMax: kael.hp, energy: kael.energy, energyMax: kael.energy, conditions: [], notes: '' },
        { id: U.uid('par'), kind: 'sheet', refId: seraph.id, name: seraph.name, avatar: '', initiative: 15, hp: seraph.hp, hpMax: seraph.hp, energy: seraph.energy, energyMax: seraph.energy, conditions: [], notes: '' },
        { id: U.uid('par'), kind: 'npc', refId: 'demo', name: 'Sombra do Selo', avatar: '', initiative: 12, hp: 31, hpMax: 45, energy: 0, energyMax: 0, conditions: ['Sangrando'], notes: '' }
      ],
      log: [{ at: now, text: 'Combate iniciado na ponte congelada.' }], createdAt: now, updatedAt: now
    });

    // segunda campanha: demo é jogadora, outro usuário é mestre
    const camp2 = newCampaign({
      name: 'Ecos de Neo-Tóquio', universe: 'Cyberpunk', coverPreset: 'cyber',
      description: 'Uma metrópole afogada em neon, dívidas e memórias alugadas.',
      story: 'Alguém está apagando pessoas dos registros públicos — e cobrando caro por isso. A equipe foi contratada para descobrir quem lucra com o esquecimento.',
      maxPlayers: 5, theme: { accent: '#22d3ee', accent2: '#a855f7' }
    }, gm.id);
    await DB.put('campaigns', camp2);
    await DB.put('members', { id: U.uid('mem'), campaignId: camp2.id, userId: gm.id, role: 'mestre', status: 'ativo', joinedAt: now });
    await DB.put('members', { id: U.uid('mem'), campaignId: camp2.id, userId: user.id, role: 'jogador', status: 'ativo', joinedAt: now });
    const rin = await mkSheet(user, {
      name: 'Rin Okada', age: '27', race: 'Humana', klass: 'Netrunner', origin: 'Distrito K-9',
      personality: 'Sarcástica, rápida no gatilho, leal ao grupo.', story: 'Ex-analista da Kurosawa Corp. Vendeu a própria memória para pagar uma dívida.',
      level: 3, xp: 90, baseAttributes: { INT: 4, DES: 3, CON: 2, ENE: 3 },
      skills: { tecnologia: 'veterano', investigacao: 'treinado', furtividade: 'treinado', pontaria: 'treinado' }
    });
    rin.campaignId = camp2.id;
    rin.abilities = [{ id: U.uid('ab'), name: 'Sobrecarga Neural', description: 'Injeta um vírus elétrico no sistema alvo.', type: 'ativa', cost: 5, damage: '2d8 + @INT', range: '12 metros', duration: 'Instantâneo', cooldown: 2, cooldownLeft: 0, effects: 'Alvo fica atordoado por 1 rodada.', requirements: '', passive: false, passiveBonuses: [], uses: 0 }];
    rin.items = [{ id: U.uid('itm'), name: 'Deck de Interface', image: '💾', rarity: 'raro', description: 'Deck modificado com ICE breaker.', qty: 1, equipped: true, bonuses: [{ attr: 'INT', value: 1 }], penalties: [], defense: 0, damage: '', abilityText: 'Sobrecarga Neural', secret: false }];
    await DB.put('sheets', rin);

    await DB.put('audit', { id: U.uid('aud'), campaignId: camp.id, userId: user.id, userName: user.name, action: 'campanha.criada', detail: 'Criou a campanha de demonstração', at: now });
  }

  /* ---------------- exportação ---------------- */
  API.exportAll = async function () {
    const user = requireUser();
    const members = await DB.by('members', 'userId', user.id);
    const ids = new Set(members.map((m) => m.campaignId));
    const all = (name) => DB.all(name).then((list) => list.filter((x) => ids.has(x.campaignId)));
    const data = {
      user: publicUser(user),
      campaigns: await all('campaigns'),
      members: await all('members'),
      characters: await DB.by('characters', 'userId', user.id),
      sheets: await all('sheets'),
      rolls: await all('rolls'),
      combats: await all('combats'),
      npcs: await all('npcs'),
      audit: await all('audit'),
      notifications: await DB.by('notifications', 'userId', user.id),
      exportedAt: new Date().toISOString(),
      app: 'Crônicas 1.0'
    };
    return data;
  };

  API.clearLocalData = async function () {
    if (state.session) await DB.del('sessions', state.session.id);
    localStorage.removeItem(SESSION_KEY);
    state.user = null; state.session = null; state.campaigns = [];
    touch();
  };

  /* atalhos para views */
  C.requireUser = requireUser;
  C.memberOf = memberOf;
  C.gmOf = gmOf;
  C.campaignAccess = campaignAccess;
  C.audit = audit;
  C.sanitizeSheet = sanitizeSheet;
})();
