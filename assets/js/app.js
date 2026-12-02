/* =========================================================
   CRÔNICAS · Aplicação
   Boot, autenticação, rotas, tema e sincronização entre abas.
   ========================================================= */
(function () {
  'use strict';
  const C = window.Cronicas;
  const U = C.util, ui = C.ui, API = C.api, esc = U.esc;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  let bc = null;
  try { if (window.BroadcastChannel) bc = new BroadcastChannel('cronicas-sync'); } catch (e) {}

  C.onChange = function () {
    if (bc) { try { bc.postMessage({ type: 'change', at: Date.now() }); } catch (e) {} }
    updateNotifDot();
  };
  if (bc) {
    let t;
    bc.onmessage = function (ev) {
      if (!ev.data || ev.data.type !== 'change') return;
      clearTimeout(t);
      t = setTimeout(() => { if (API.currentUser()) render(); }, 280);
    };
  }

  /* ---------------- tema ---------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const icon = document.getElementById('themeIcon');
    if (icon) icon.textContent = theme === 'dark' ? '☾' : '☀';
  }
  C.toggleTheme = function () {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    localStorage.setItem('cronicas.theme', next);
    applyTheme(next);
    ui.toast(next === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.', 'good');
  };
  applyTheme(localStorage.getItem('cronicas.theme') || 'dark');

  C.applyAccent = function (hex) {
    document.documentElement.style.setProperty('--accent', hex || '#7c5cff');
  };

  /* ---------------- autenticação ---------------- */
  const authEl = $('#auth'), shellEl = $('#shell');

  function authTab(tab) {
    $$('.auth-tab').forEach((b) => b.classList.toggle('active', b.dataset.authtab === tab));
    $('#form-login').classList.toggle('hidden', tab !== 'login');
    $('#form-register').classList.toggle('hidden', tab !== 'register');
    $('#form-recover').classList.toggle('hidden', tab !== 'recover');
    const first = document.querySelector('#' + (tab === 'login' ? 'form-login' : tab === 'register' ? 'form-register' : 'form-recover') + ' input');
    if (first) setTimeout(() => first.focus(), 40);
  }
  $$('[data-authtab]').forEach((b) => b.addEventListener('click', () => authTab(b.dataset.authtab)));

  function note(id, msg, warn) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('warn', !!warn);
  }

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Entrando…'; note('login-note', '');
    try {
      await API.login({ email: f.email.value, password: f.password.value });
      ui.toast('Bem-vindo de volta.', 'good');
      await render();
    } catch (err) {
      note('login-note', err.message, true);
    } finally { btn.disabled = false; btn.textContent = 'Entrar na plataforma'; }
  });

  $('#form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Criando…'; note('register-note', '');
    try {
      const res = await API.register({ name: f.name.value, email: f.email.value, password: f.password.value, confirm: f.confirm.value });
      if (res.cloud) {
        note('register-note', res.confirmation ? 'Conta criada. Confirme seu e-mail no link enviado pelo Supabase, depois entre.' : 'Conta online criada com sucesso.');
        if (!res.confirmation) { await render(); location.hash = '#/dashboard'; }
        return;
      }
      const m = ui.modal({
        title: 'Guarde seu código de recuperação', subtitle: 'Ele é a única forma de redefinir sua senha nesta instalação.',
        body: `<div class="invite-code" style="font-size:24px;color:var(--gold);border-color:rgba(232,185,98,.4)">${esc(res.recoveryCode)}</div><p class="sm muted" style="line-height:1.6">Anote ou copie este código. Ele não será mostrado novamente. Sem ele, será preciso criar outra conta.</p>`,
        footer: `<button class="btn ghost" type="button" data-close>Já anotei</button><button class="btn primary" type="button" id="copy-code">Copiar código</button>`
      });
      m.el.querySelector('#copy-code').addEventListener('click', () => U.copy(res.recoveryCode).then(() => ui.toast('Código copiado.', 'good')));
      await render();
    } catch (err) {
      note('register-note', err.message, true);
    } finally { btn.disabled = false; btn.textContent = 'Criar minha conta'; }
  });

  $('#form-recover').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Redefinindo…'; note('recover-note', '');
    try {
      await API.resetPassword({ email: f.email.value, code: '', password: '' });
      note('recover-note', 'Se o e-mail estiver cadastrado, você receberá um link para definir a nova senha.');
      f.reset();
      setTimeout(() => authTab('login'), 900);
    } catch (err) {
      note('recover-note', err.message, true);
    } finally { btn.disabled = false; btn.textContent = 'Redefinir senha'; }
  });

  C.act('demo-login', async () => {
    const btns = $$('[data-act="demo-login"]');
    btns.forEach((b) => { b.disabled = true; b.textContent = 'Preparando a mesa…'; });
    try {
      await API.demoLogin();
      ui.toast('Conta de demonstração pronta: campanhas, fichas e combate de exemplo.', 'good');
      await render();
      location.hash = '#/dashboard';
    } catch (e) {
      ui.error(e);
      btns.forEach((b) => { b.disabled = false; });
    }
  });

  /* ---------------- shell ---------------- */
  function showAuth() {
    authEl.classList.remove('hidden');
    shellEl.classList.add('hidden');
    document.body.style.overflow = '';
    C.applyAccent('#7c5cff');
    document.title = 'Crônicas — Sistema Universal de RPG';
  }

  async function showShell() {
    authEl.classList.add('hidden');
    shellEl.classList.remove('hidden');
  }

  function paintSidebar() {
    const user = API.currentUser();
    if (!user) return;
    const side = $('#sideCampaigns');
    const camps = C.state.campaigns || [];
    side.innerHTML = camps.length ? camps.slice(0, 12).map((c) => {
      const active = (location.hash || '').indexOf('#/c/' + c.id) === 0;
      return `<a class="side-camp ${active ? 'active' : ''}" href="#/c/${c.id}" title="${esc(c.name)}"><span class="dot" style="background:${esc((c.theme && c.theme.accent) || '#7c5cff')}"></span><span>${esc(c.name)}</span>${c.role === 'mestre' ? '<span class="role">M</span>' : ''}</a>`;
    }).join('') : '<div class="side-empty">Nenhuma campanha.<br>Crie a primeira no painel.</div>';
    const foot = $('#sideFoot');
    foot.innerHTML = `<div class="side-user" data-act="user-menu">${ui.avatar(user, 'sm')}<div class="meta"><strong>${esc(user.name)}</strong><small>${esc(user.email)}</small></div></div>`;
    const chip = $('#userChip');
    chip.innerHTML = `${ui.avatar(user, 'xs')}<span>${esc(user.name.split(' ')[0])}</span>`;
  }

  function paintNav(nav) {
    $$('.nav-item').forEach((a) => a.classList.toggle('active', a.dataset.nav === nav));
  }

  function crumbs(items) {
    $('#crumbs').innerHTML = items.map((it, i) => (i ? '<span class="sep">/</span>' : '') + (it.href ? `<a href="${it.href}">${esc(it.label)}</a>` : `<b>${esc(it.label)}</b>`)).join('');
  }

  async function updateNotifDot() {
    const dot = document.getElementById('notifDot');
    if (!dot || !API.currentUser()) return;
    try {
      const list = await API.listNotifications();
      dot.classList.toggle('hidden', !list.some((n) => !n.read));
    } catch (e) {}
  }

  /* ---------------- rotas ---------------- */
  function parseHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('?')[0].split('/').filter(Boolean).map((p) => decodeURIComponent(p));
    return parts;
  }

  let renderSeq = 0;
  async function render() {
    const seq = ++renderSeq;
    const user = API.currentUser();
    if (!user) { showAuth(); return; }
    await showShell();
    C.state.campaigns = await API.listCampaigns();
    paintSidebar();
    updateNotifDot();
    C.applyAccent('#7c5cff');
    document.body.classList.remove('sidebar-open');

    const p = parseHash();
    const root = p[0] || 'dashboard';
    const view = $('#view');
    let html = '';
    let nav = 'dashboard';

    try {
      if (root === 'dashboard') {
        nav = 'dashboard';
        crumbs([{ label: 'Painel' }]);
        html = await C.views.dashboard();
        document.title = 'Painel · Crônicas';
      } else if (root === 'campaigns') {
        nav = 'campaigns';
        crumbs([{ label: 'Campanhas' }]);
        html = await C.views.campaigns();
        document.title = 'Campanhas · Crônicas';
      } else if (root === 'characters') {
        nav = 'characters';
        crumbs([{ label: 'Personagens' }]);
        html = await C.views.characters();
        document.title = 'Personagens · Crônicas';
      } else if (root === 'dice') {
        nav = 'dice';
        crumbs([{ label: 'Mesa de dados' }]);
        view.innerHTML = ui.loading('Preparando os dados…');
        html = await C.views.dice(p.slice(1));
        document.title = 'Mesa de dados · Crônicas';
      } else if (root === 'profile') {
        nav = 'profile';
        crumbs([{ label: 'Perfil' }]);
        html = await C.views.profile();
        document.title = 'Perfil · Crônicas';
      } else if (root === 'c' && p[1]) {
        nav = 'campaigns';
        const camp = (C.state.campaigns || []).find((c) => c.id === p[1]);
        const tabLabel = { visao: 'Visão geral', fichas: 'Fichas', rolagens: 'Rolagens', combate: 'Combate', bestiario: 'Bestiário', mestre: 'Painel do mestre', config: 'Configurações' }[p[2] || 'visao'] || 'Visão geral';
        crumbs([{ label: 'Campanhas', href: '#/campaigns' }, { label: camp ? camp.name : 'Campanha', href: '#/c/' + p[1] }, { label: tabLabel }]);
        html = await C.views.campaign(p.slice(1));
        document.title = (camp ? camp.name : 'Campanha') + ' · Crônicas';
      } else if (root === 's' && p[1]) {
        nav = 'characters';
        const s = await API.getSheet(p[1]);
        const tabLabel = { ficha: 'Ficha', habilidades: 'Habilidades', transformacoes: 'Transformações', inventario: 'Inventário', diario: 'Diário' }[p[2] || 'ficha'] || 'Ficha';
        crumbs([{ label: 'Fichas', href: '#/c/' + s.campaign.id + '/fichas' }, { label: s.sheet.name, href: '#/s/' + p[1] }, { label: tabLabel }]);
        html = await C.views.sheet(p.slice(1));
        document.title = s.sheet.name + ' · Crônicas';
      } else if (root === 'combat' && p[1]) {
        nav = 'campaigns';
        crumbs([{ label: 'Campanhas', href: '#/campaigns' }, { label: 'Combate' }]);
        html = await C.views.combat(p.slice(1));
        document.title = 'Combate · Crônicas';
      } else {
        location.hash = '#/dashboard';
        return;
      }
      if (seq !== renderSeq) return;
      view.innerHTML = html;
      paintNav(nav);
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    } catch (err) {
      if (seq !== renderSeq) return;
      console.error(err);
      view.innerHTML = `<div class="empty" style="margin-top:40px"><div class="glyph">!</div><h3>Não foi possível abrir esta tela</h3><p>${esc(err.message || 'Erro inesperado.')}</p><div class="row" style="justify-content:center"><a class="btn ghost" href="#/dashboard">Voltar ao painel</a><button class="btn primary" data-act="reload-view">Tentar de novo</button></div></div>`;
      paintNav('dashboard');
    }
  }
  C.render = render;

  C.act('reload-view', () => render());

  /* ---------------- bootstrap ---------------- */
  window.addEventListener('hashchange', () => { render(); });
  window.addEventListener('focus', () => { if (API.currentUser()) updateNotifDot(); });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const fn = C.actions[el.dataset.change];
    if (fn) { try { const r = fn(el, e); if (r && r.catch) r.catch(ui.error); } catch (err) { ui.error(err); } }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act][role=button]')) {
      e.preventDefault(); e.target.click();
    }
  });

  async function boot() {
    try {
      await API.bootstrap();
      if (API.currentUser()) {
        await render();
        if (!location.hash) location.hash = '#/dashboard';
      } else {
        showAuth();
      }
    } catch (err) {
      console.error(err);
      document.body.innerHTML = `<div style="max-width:520px;margin:12vh auto;padding:24px;font-family:Inter,sans-serif;color:#e9ecf6"><h1 style="font-family:Georgia,serif">Crônicas</h1><p style="color:#98a1b8;line-height:1.6">Não foi possível abrir o banco local deste navegador. Verifique se o armazenamento está liberado (modo privado pode bloquear o IndexedDB) e recarregue a página.</p><pre style="white-space:pre-wrap;font-size:11px;color:#f87171">${esc(err.message || err)}</pre></div>`;
    }
  }

  boot();
})();
