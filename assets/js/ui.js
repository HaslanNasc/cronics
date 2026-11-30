/* =========================================================
   CRÔNICAS · Camada de interface
   Componentes, modais, avisos, menus e animação de dados.
   ========================================================= */
(function () {
  'use strict';
  const C = window.Cronicas;
  const U = C.util;
  const esc = U.esc;
  const ui = (C.ui = {});

  C.actions = {};
  C.forms = {};
  C.act = function (name, fn) { C.actions[name] = fn; };
  C.form = function (name, fn) { C.forms[name] = fn; };

  /* ---------------- avisos ---------------- */
  ui.toast = function (message, type, title) {
    const root = document.getElementById('toasts');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    const glyph = type === 'good' ? '✓' : type === 'bad' ? '!' : type === 'warn' ? '⚠' : '✦';
    el.innerHTML = `<b style="font-size:14px">${glyph}</b><div style="min-width:0"><b>${esc(title || (type === 'bad' ? 'Não foi possível' : type === 'good' ? 'Feito' : 'Crônicas'))}</b><span>${esc(message)}</span></div>`;
    root.appendChild(el);
    setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 220); }, type === 'bad' ? 5200 : 3400);
  };
  ui.error = function (err) {
    const msg = err && err.message ? err.message : String(err || 'Erro inesperado.');
    ui.toast(msg, 'bad');
  };

  ui.imgSrc = function (url) {
    const s = String(url || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(s)) return s;
    if (/^assets\//i.test(s)) return s;
    return '';
  };

  ui.avatar = function (person, size, cls) {
    const p = typeof person === 'string' ? { name: person } : person || {};
    const name = p.name || '? ';
    const src = ui.imgSrc(p.avatar);
    return `<span class="avatar ${size || 'md'} ${cls || ''}" title="${esc(name)}" style="${src ? '' : U.avatarStyle(name)}">${src ? `<img src="${esc(src)}" alt="${esc(name)}" loading="lazy">` : esc(U.initials(name))}</span>`;
  };

  ui.cover = function (camp) {
    return `<img src="${esc(C.coverOf(camp))}" alt="Capa de ${esc(camp.name)}" loading="lazy">`;
  };

  ui.bar = function (value, max, kind, extra) {
    const pct = max > 0 ? U.clamp((value / max) * 100, 0, 100) : 0;
    return `<div class="bar ${kind || ''} ${extra || ''}"><i style="width:${pct}%"></i></div>`;
  };

  ui.badges = {
    status(s) {
      const map = { aprovada: ['good', 'Aprovada'], pendente: ['warn', 'Pendente'], reprovada: ['bad', 'Reprovada'] };
      const x = map[s] || ['', s || '—'];
      return `<span class="badge ${x[0]}">${esc(x[1])}</span>`;
    },
    role(r) { return `<span class="badge role ${r === 'mestre' ? 'gold' : ''}">${r === 'mestre' ? '✦ Mestre' : 'Jogador'}</span>`; },
    rarity(r) {
      const map = { comum: '', incomum: 'accent', raro: 'accent', epico: 'gold', lendario: 'gold', unico: 'bad' };
      const label = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário', unico: 'Único' };
      return `<span class="badge ${map[r] || ''}">${esc(label[r] || r || 'Comum')}</span>`;
    },
    member(s) {
      if (s === 'ativo') return '<span class="badge good">Ativo</span>';
      if (s === 'pendente') return '<span class="badge warn">Pendente</span>';
      return `<span class="badge">${esc(s || '—')}</span>`;
    }
  };

  /* ---------------- modais ---------------- */
  const stack = [];
  ui.modal = function (opts) {
    opts = opts || {};
    const root = document.getElementById('modals');
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${opts.size || ''}" role="dialog" aria-modal="true">
      <div class="modal-head">
        <div><h3>${esc(opts.title || '')}</h3>${opts.subtitle ? `<p>${esc(opts.subtitle)}</p>` : ''}</div>
        <button class="modal-close" type="button" data-close aria-label="Fechar">✕</button>
      </div>
      <div class="modal-body">${opts.body || ''}</div>
      ${opts.footer ? `<div class="modal-foot">${opts.footer}</div>` : ''}
    </div>`;
    root.appendChild(back);
    document.body.style.overflow = 'hidden';
    const close = () => {
      const i = stack.indexOf(back);
      if (i >= 0) stack.splice(i, 1);
      if (back.parentNode) back.parentNode.removeChild(back);
      if (!stack.length) document.body.style.overflow = '';
      if (opts.onClose) opts.onClose();
    };
    stack.push(back);
    back.addEventListener('click', (e) => {
      if (e.target === back || e.target.closest('[data-close]')) close();
    });
    setTimeout(() => {
      const first = back.querySelector('input:not([type=hidden]),textarea,select,button.primary');
      if (first && opts.autofocus !== false) { try { first.focus({ preventScroll: true }); } catch (e) {} }
    }, 60);
    return { el: back, close };
  };

  ui.closeTop = function () {
    const top = stack[stack.length - 1];
    if (top) { const btn = top.querySelector('[data-close]'); if (btn) btn.click(); }
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stack.length) {
      const top = stack[stack.length - 1];
      const btn = top.querySelector('.modal-close');
      if (btn) btn.click();
    }
  });

  ui.formError = function (form, msg) {
    let box = form.querySelector('.form-error');
    if (!box) {
      box = document.createElement('div');
      box.className = 'form-error';
      form.insertBefore(box, form.firstChild);
    }
    box.textContent = msg;
    box.scrollIntoView({ block: 'nearest' });
  };

  ui.formModal = function (opts) {
    const m = ui.modal({
      title: opts.title, subtitle: opts.subtitle, size: opts.size,
      body: `<form id="modal-form" novalidate>${opts.body || ''}</form>`,
      footer: `<button class="btn ghost" type="button" data-close>Cancelar</button>${opts.extraFooter || ''}<button class="btn ${opts.danger ? 'danger' : 'primary'}" type="submit" form="modal-form" id="modal-submit">${esc(opts.submitText || 'Salvar')}</button>`
    });
    const form = m.el.querySelector('#modal-form');
    const submit = m.el.querySelector('#modal-submit');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submit.disabled = true;
      const old = submit.textContent;
      submit.textContent = 'Salvando…';
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        form.querySelectorAll('input[type=checkbox]').forEach((cb) => { data[cb.name] = cb.checked; });
        await opts.onSubmit(data, form, m);
        m.close();
      } catch (err) {
        ui.formError(form, err.message || 'Erro ao salvar.');
        submit.disabled = false;
        submit.textContent = old;
      }
    });
    if (opts.onMount) opts.onMount(form, m);
    return m;
  };

  ui.confirm = function (opts) {
    return new Promise((resolve) => {
      let done = false;
      const m = ui.modal({
        title: opts.title || 'Confirmar',
        subtitle: opts.subtitle,
        body: `<p style="font-size:13px;line-height:1.65;color:var(--muted);margin:0">${esc(opts.message || '')}</p>`,
        footer: `<button class="btn ghost" type="button" data-close>Cancelar</button><button class="btn ${opts.danger ? 'danger' : 'primary'}" type="button" id="confirm-ok">${esc(opts.confirmText || 'Confirmar')}</button>`,
        onClose: () => { if (!done) resolve(false); }
      });
      m.el.querySelector('#confirm-ok').addEventListener('click', () => { done = true; resolve(true); m.close(); });
    });
  };

  ui.prompt = function (opts) {
    return new Promise((resolve) => {
      let done = false;
      const m = ui.modal({
        title: opts.title || 'Informe um valor',
        subtitle: opts.subtitle,
        body: `<form id="prompt-form"><label class="field"><span>${esc(opts.label || 'Valor')}</span><input class="input" name="value" value="${esc(opts.value || '')}" placeholder="${esc(opts.placeholder || '')}" ${opts.type === 'number' ? 'type="number" min="0"' : ''} required></label></form>`,
        footer: `<button class="btn ghost" type="button" data-close>Cancelar</button><button class="btn primary" type="submit" form="prompt-form">${esc(opts.submitText || 'Aplicar')}</button>`,
        onClose: () => { if (!done) resolve(null); }
      });
      const form = m.el.querySelector('#prompt-form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        done = true;
        resolve(new FormData(form).get('value'));
        m.close();
      });
    });
  };

  /* ---------------- menu contextual ---------------- */
  ui.menu = function (anchor, items) {
    const old = document.querySelector('.dropdown');
    if (old) old.remove();
    const dd = document.createElement('div');
    dd.className = 'dropdown';
    dd.innerHTML = items.map((it, i) => {
      if (it.sep) return '<div class="sep"></div>';
      if (it.head) return `<div class="dd-head"><strong>${esc(it.head.title)}</strong><small>${esc(it.head.sub || '')}</small></div>`;
      return `<button type="button" data-mi="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? `<span>${it.icon}</span>` : ''}${esc(it.label)}</button>`;
    }).join('');
    document.body.appendChild(dd);
    const r = anchor.getBoundingClientRect();
    const w = 210, h = dd.offsetHeight;
    let left = Math.min(window.innerWidth - w - 10, Math.max(10, r.right - w));
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 10) top = Math.max(10, r.top - h - 6);
    dd.style.left = left + 'px'; dd.style.top = top + 'px';
    dd.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mi]');
      if (!b) return;
      const item = items[parseInt(b.dataset.mi, 10)];
      dd.remove();
      if (item && item.onClick) Promise.resolve(item.onClick()).catch(ui.error);
    });
    setTimeout(() => {
      const off = (ev) => { if (!dd.contains(ev.target)) { dd.remove(); document.removeEventListener('click', off); } };
      document.addEventListener('click', off);
    }, 0);
  };

  /* ---------------- dados (visual) ---------------- */
  ui.rollFx = function (ms) {
    return new Promise((resolve) => {
      const layer = document.getElementById('dice-layer');
      layer.innerHTML = '<div class="dice-overlay"><div class="dice-anim"><div class="big-die">✦</div></div></div>';
      setTimeout(() => { layer.innerHTML = ''; resolve(); }, ms || 720);
    });
  };

  ui.diceFaces = function (roll) {
    const parts = [];
    (roll.dice || []).forEach((d) => {
      const kept = d.keptIdx || [];
      (d.results || []).forEach((v, i) => {
        const isKept = kept.indexOf(i) >= 0;
        let cls = 'die-face';
        if (isKept) cls += ' kept';
        if (isKept && v === d.sides) cls += ' max';
        if (isKept && v === 1) cls += ' min';
        if (!isKept) cls += ' dropped';
        parts.push(`<span class="${cls}" style="animation-delay:${Math.min(i * 55, 330)}ms;${isKept ? '' : 'opacity:.38'}">${v}</span>`);
      });
      if (d.advantage) parts.push(`<span class="tag" style="align-self:center;margin-left:4px">${d.advantage}</span>`);
    });
    return parts.join('');
  };

  ui.terms = function (roll) {
    const terms = roll.terms || [];
    if (!terms.length) return '';
    const parts = terms.map((t) => {
      if (t.op) return `<span class="muted">${esc(t.label)}</span>`;
      return `<span>${esc(t.label)} <b>${t.value > 0 && t.mod ? '+' : ''}${t.value}</b></span>`;
    }).join(' ');
    return `${parts} <span class="muted-2">=</span> <b style="color:var(--text)">${roll.total}</b>`;
  };

  ui.rollResultHTML = function (roll) {
    const crit = roll.crit ? '<span class="badge gold">✦ Crítico</span>' : roll.fumble ? '<span class="badge bad">Falha crítica</span>' : '';
    return `<div class="center" style="padding:6px 0 2px">
      ${crit ? `<div style="margin-bottom:8px">${crit}</div>` : ''}
      <div class="roll-big"><span class="${roll.crit ? 'crit' : roll.fumble ? 'fail' : ''}">${roll.total}</span></div>
      <div class="roll-caption">${esc(roll.title || 'Resultado')}${(() => { const who = roll.sheetName || roll.userName || ''; return who && String(roll.title || '').indexOf(who) < 0 ? ' · ' + esc(who) : ''; })()}</div>
    </div>
    <div class="roll-dice-visual">${ui.diceFaces(roll)}</div>
    <div class="roll-breakdown">
      <div class="bd-line"><span>Fórmula</span><b class="mono" style="font-size:11px">${esc(roll.formula)}</b></div>
      <div class="bd-line"><span>Dados</span><span>${(roll.dice || []).map((d) => `${d.results.length}d${d.sides} → ${d.kept.join(' + ') || 0}`).join(' · ') || '—'}</span></div>
      <div style="margin-top:8px;border-top:1px solid var(--line);padding-top:7px">${ui.terms(roll)}</div>
    </div>`;
  };

  ui.showRoll = function (roll) {
    const m = ui.modal({
      title: roll.crit ? 'Acerto crítico!' : roll.fumble ? 'Falha crítica' : 'Resultado da rolagem',
      subtitle: (roll.sheetName || roll.userName) + ' · ' + U.date(roll.createdAt, true),
      body: ui.rollResultHTML(roll),
      footer: `<button class="btn ghost" type="button" data-close>Fechar</button><button class="btn primary" type="button" id="roll-again">Rolar novamente</button>`
    });
    m.el.querySelector('#roll-again').addEventListener('click', async () => {
      m.close();
      if (roll.campaignId) location.hash = '#/dice/' + roll.campaignId + (roll.sheetId ? '/' + roll.sheetId : '');
    });
  };

  ui.sortByInitiative = (list) => list.slice().sort((a, b) => b.initiative - a.initiative);

  /* ---------------- eventos globais ---------------- */
  document.addEventListener('click', (e) => {
    const close = e.target.closest('[data-close]');
    if (close) {
      const back = close.closest('.modal-back');
      if (back) { const x = back.querySelector('.modal-close'); if (x) x.click(); }
      return;
    }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = C.actions[el.dataset.act];
    if (fn) {
      e.preventDefault();
      try { const r = fn(el, e); if (r && r.catch) r.catch(ui.error); } catch (err) { ui.error(err); }
    }
  });

  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    const fn = C.forms[form.dataset.form];
    if (!fn) return;
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    form.querySelectorAll('input[type=checkbox]').forEach((cb) => { data[cb.name] = cb.checked; });
    try { const r = fn(data, form); if (r && r.catch) r.catch((err) => ui.formError(form, err.message || 'Erro.')); }
    catch (err) { ui.formError(form, err.message || 'Erro.'); }
  });

  /* ---------------- helpers de view ---------------- */
  ui.attrName = function (camp, key) {
    const a = (camp.attributes || []).find((x) => x.key === key);
    return a ? a.name : key;
  };

  ui.summaryLine = function (camp) {
    return `${(camp.attributes || []).length} atributos · ${(camp.skills || []).length} perícias · até ${camp.maxPlayers} jogadores`;
  };

  ui.denied = function (title, text, icon) {
    return `<div class="empty" style="margin-top:40px"><div class="glyph">${icon || '◈'}</div><h3>${esc(title)}</h3><p>${esc(text || '')}</p><a class="btn primary" href="#/dashboard">Voltar ao painel</a></div>`;
  };

  ui.loading = function (label) {
    return `<div class="empty" style="margin-top:40px"><div class="glyph" style="animation:floaty 1.6s infinite">✦</div><h3>${esc(label || 'Abrindo crônicas…')}</h3></div>`;
  };

  ui.hpClass = function (v, max) {
    const p = max ? v / max : 0;
    return p <= 0.25 ? 'hp' : 'hp';
  };

  ui.option = function (value, label, selected) {
    return `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`;
  };
})();
