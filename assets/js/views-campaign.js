/* =========================================================
   CRÔNICAS · Campanha
   Visão geral, fichas, rolagens, combate, bestiário,
   painel do mestre e configuração de regras.
   ========================================================= */
(function () {
  'use strict';
  const C = window.Cronicas;
  const U = C.util, ui = C.ui, esc = U.esc, API = C.api;
  C.views = C.views || {};
  C.campCtx = null;

  const PERM_INFO = {
    playerEditSheet: ['Editar a própria ficha', 'Nome, história, perícias e anotações.'],
    playerEditVitals: ['Alterar PV e energia', 'Ajustar vida, energia e fazer descanso.'],
    playerEditAttributes: ['Alterar atributos base', 'Mudar os valores base e bônus.'],
    playerAddAbilities: ['Criar habilidades e transformações', 'Adicionar, editar e remover.'],
    playerAddItems: ['Alterar inventário', 'Adicionar itens e equipar.'],
    playerSeeOthers: ['Ver fichas dos outros', 'Somente fichas já aprovadas.'],
    playerSeeSecretRolls: ['Ver rolagens secretas', 'Rolagens feitas como mestre oculto.'],
    autoApproveSheets: ['Aprovar fichas automaticamente', 'Novas fichas entram sem revisão.']
  };

  function avatarRow(m, camp) {
    return `<div class="member-row">${ui.avatar(m, 'sm')}
      <div class="mr-meta"><strong>${esc(m.name)}</strong><small>${m.role === 'mestre' ? 'Mestre' : 'Jogador'}${m.status === 'pendente' ? ' · pendente' : ''}</small></div>
      ${ui.badges.role(m.role)}
    </div>`;
  }

  function sheetCard(s, camp, isGM) {
    const comp = C.computeSheet(s, camp);
    return `<article class="sheet-card" data-act="open-sheet" data-id="${s.id}" role="button" tabindex="0">
      <div class="sc-head">${ui.avatar(s, 'md')}
        <div style="min-width:0"><div class="sc-name truncate">${esc(s.name)}</div><div class="sc-sub truncate">${esc([s.race, s.klass].filter(Boolean).join(' · ') || 'Sem classe')}</div></div>
      </div>
      <span class="sc-lv">Nv ${s.level}</span>
      <div class="sc-bars">
        <div><div class="stat-line"><span>PV</span><b>${s.hp}/${comp.hpMax}</b></div>${ui.bar(s.hp, comp.hpMax, 'hp', 'sm')}</div>
        <div><div class="stat-line"><span>Energia</span><b>${s.energy}/${comp.energyMax}</b></div>${ui.bar(s.energy, comp.energyMax, 'energy', 'sm')}</div>
      </div>
      <div class="sc-foot">${ui.badges.status(s.status)}${isGM && s.status === 'pendente' ? '<span class="xs" style="color:var(--warn)">revisar →</span>' : '<span class="xs muted-2">Abrir ficha →</span>'}</div>
    </article>`;
  }

  function pendingSheetRow(s) {
    return `<div class="member-row">${ui.avatar(s, 'sm')}
      <div class="mr-meta"><strong>${esc(s.name)}</strong><small>${esc(s.klass || 'sem classe')} · Nv ${s.level} · enviada ${U.ago(s.updatedAt)}</small></div>
      <div class="row" style="gap:4px"><a class="btn sm ghost" href="#/s/${s.id}">Revisar</a><button class="btn sm primary" data-act="camp-approve-sheet" data-id="${s.id}" data-status="aprovada">Aprovar</button></div>
    </div>`;
  }

  function membersMini(members, camp) {
    return members.filter((m) => m.status === 'ativo').slice(0, 8).map((m) => `<div class="member-row">${ui.avatar(m, 'sm')}
      <div class="mr-meta"><strong>${esc(m.name)}</strong><small>${m.role === 'mestre' ? 'Mestre' : 'Jogador'}${m.userId === API.currentUser().id ? ' · você' : ''}</small></div>
      ${ui.badges.role(m.role)}
    </div>`).join('') || '<p class="muted sm" style="margin:0">Nenhum participante ainda.</p>';
  }

  function rulesSummary(camp) {
    const rules = camp.rules || {};
    const energy = (camp.attributes.find((a) => a.key === 'ENE') || {}).name || 'Energia';
    return `<div class="rules-grid">
      <div class="rule-tile"><div class="k">Rolagem padrão</div><div class="v">${rules.diceMode === 'op' ? 'Por atributo (d20)' : 'Aditivo / fórmula'}</div></div>
      <div class="rule-tile"><div class="k">Energia</div><div class="v">${esc(energy)}</div></div>
      <div class="rule-tile"><div class="k">Vida</div><div class="v">${rules.hpBase} + ${rules.hpPerCon}×CON + ${rules.hpPerLevel}×nível</div></div>
      <div class="rule-tile"><div class="k">Perícias</div><div class="v">${(camp.skills || []).length} perícias · ${Object.keys(camp.grades || {}).length} graus</div></div>
    </div>`;
  }

  /* =====================================================
     VIEW PRINCIPAL
     ===================================================== */
  C.views.campaign = async function (params) {
    const id = params[0];
    let tab = params[1] || 'visao';
    const ctx = await API.getCampaign(id);
    const camp = ctx.campaign;
    const isGM = ctx.role === 'mestre';
    const members = await API.listMembers(id);
    if (ctx.memberStatus !== 'ativo') {
      return `<div class="camp-hero" style="--accent:${esc(camp.theme.accent)};min-height:260px">
        ${ui.cover(camp)}<div class="camp-hero-inner"><div class="univ">${esc(camp.universe)}</div><h1>${esc(camp.name)}</h1><p class="desc">${esc(camp.description)}</p></div>
      </div>
      <div class="empty" style="margin-top:20px"><div class="glyph">⏳</div><h3>Sua entrada está aguardando aprovação</h3><p>O mestre de "${esc(camp.name)}" precisa aprovar sua participação. Você receberá uma notificação quando isso acontecer.</p><a class="btn ghost" href="#/dashboard">Voltar ao painel</a></div>`;
    }
    const [sheets, rolls, combats, npcs] = await Promise.all([
      API.listSheets(id), API.listRolls(id, 80), API.listCombats(id), API.listNpcs(id)
    ]);
    const audit = isGM ? await API.listAudit(id) : [];
    C.campCtx = { camp, isGM, members, sheets, rolls, combats, npcs, audit, role: ctx.role };
    C.cacheRolls(rolls);
    if (camp.theme && camp.theme.accent) document.documentElement.style.setProperty('--accent', camp.theme.accent);

    const pendingSheets = sheets.filter((s) => s.status === 'pendente');
    const pendingMembers = members.filter((m) => m.status === 'pendente');
    const approved = sheets.filter((s) => s.status === 'aprovada');
    const activeCombat = combats.find((c) => c.status === 'ativo');
    const tabs = [
      ['visao', 'Visão geral'], ['fichas', 'Fichas', sheets.length], ['rolagens', 'Rolagens', rolls.length],
      ['combate', 'Combate', combats.filter((c) => c.status === 'ativo').length || ''],
      ['bestiario', 'Bestiário', npcs.length]
    ];
    if (isGM) tabs.push(['mestre', 'Painel do mestre', (pendingMembers.length + pendingSheets.length) || ''], ['config', 'Configurações']);

    const tabBar = `<div class="tabs" style="margin-bottom:18px">${tabs.map(([k, label, count]) => `<button class="tab ${tab === k ? 'active' : ''}" data-act="camp-tab" data-tab="${k}" data-camp="${camp.id}">${label}${count ? `<span class="count">${count}</span>` : ''}</button>`).join('')}</div>`;

    const hero = `<div class="camp-hero ${tab !== 'visao' ? 'compact' : ''}" style="--accent:${esc(camp.theme.accent || '#7c5cff')}">
      ${ui.cover(camp)}
      <div class="hero-actions">
        <button class="icon-btn" data-act="copy-invite" data-code="${esc(camp.inviteCode)}" title="Copiar código de convite">⧉</button>
        <button class="icon-btn" data-act="campaign-menu" data-id="${camp.id}" title="Opções">⋯</button>
      </div>
      <div class="camp-hero-inner">
        <div class="univ">${esc(camp.universe || 'Universo Original')}</div>
        <h1>${esc(camp.name)}</h1>
        <p class="desc">${esc(camp.description || 'Uma crônica ainda sem sinopse.')}</p>
        <div class="hero-meta">
          ${isGM ? '<span class="badge">✦ Você é o mestre</span>' : '<span class="badge">Você é jogador</span>'}
          <span class="badge">☗ ${approved.length} ficha${approved.length === 1 ? '' : 's'}</span>
          <span class="badge">◈ ${members.filter((m) => m.status === 'ativo').length}/${camp.maxPlayers} na mesa</span>
          ${activeCombat ? `<span class="badge" style="border-color:rgba(232,185,98,.5);color:#f4d28b">⚔ Combate em andamento</span>` : ''}
        </div>
      </div>
    </div>`;

    if (tab === 'mestre' && !isGM) return hero + ui.denied('Área do mestre', 'Somente o mestre desta campanha pode acessar estas ferramentas.');
    if (tab === 'config' && !isGM) return hero + ui.denied('Configurações restritas', 'Somente o mestre pode alterar as regras da campanha.');

    let body = '';
    if (tab === 'visao') body = viewOverview(camp, sheets, members, rolls, combats, npcs, approved, isGM);
    else if (tab === 'fichas') body = viewSheets(camp, sheets, isGM, pendingSheets);
    else if (tab === 'rolagens') body = viewRolls(camp, rolls, isGM);
    else if (tab === 'combate') body = viewCombats(camp, combats, isGM);
    else if (tab === 'bestiario') body = viewBestiary(camp, npcs, isGM);
    else if (tab === 'mestre') body = viewGM(camp, members, pendingMembers, pendingSheets, audit, isGM);
    else if (tab === 'config') body = viewConfig(camp);

    return hero + tabBar + body;
  };

  /* ---------------- visão geral ---------------- */
  function viewOverview(camp, sheets, members, rolls, combats, npcs, approved, isGM) {
    const activeCombat = combats.find((c) => c.status === 'ativo');
    const mySheets = sheets.filter((s) => s.userId === API.currentUser().id);
    return `<div class="camp-layout">
      <div>
        <div class="grid two" style="align-items:start">
          <div class="card">
            <div class="panel-title"><h3>Sobre o universo</h3><span class="badge">${esc(camp.universe)}</span></div>
            <p class="sm" style="color:var(--muted);line-height:1.7;margin:0">${esc(camp.story || camp.description || 'O mestre ainda não escreveu a história.')}</p>
            <div class="divider"></div>
            ${rulesSummary(camp)}
          </div>
          <div class="card">
            <div class="panel-title"><h3>Mesa e convites</h3>${isGM ? `<button class="btn sm ghost" data-act="copy-invite" data-code="${esc(camp.inviteCode)}">Copiar código</button>` : ''}</div>
            ${isGM ? `<div class="invite-box"><div class="tag" style="color:#d9c8ff">Código de convite</div><div class="invite-code">${esc(camp.inviteCode)}</div><div class="xs" style="color:#c9c0e8;line-height:1.5">Compartilhe com seus jogadores. A entrada precisa da sua aprovação.</div></div>` : `<p class="sm muted" style="margin:0 0 10px">Você entrou com o código <b class="mono" style="color:var(--text)">${esc(camp.inviteCode)}</b>. O mestre gerencia os convites.</p>`}
            <div class="mt-s">${membersMini(members, camp)}</div>
            ${isGM ? `<a class="btn sm ghost block mt-s" href="#/c/${camp.id}/mestre">Gerenciar participantes</a>` : ''}
          </div>
        </div>

        ${mySheets.length ? '' : `<div class="card" style="margin-top:14px;border-color:color-mix(in srgb,var(--accent) 35%,var(--line));background:linear-gradient(100deg,color-mix(in srgb,var(--accent) 10%,var(--panel)),var(--panel))"><div class="between"><div><strong style="font-size:13px">Você ainda não tem ficha nesta campanha</strong><div class="xs muted">Crie um personagem e envie a ficha para o mestre aprovar.</div></div><button class="btn primary sm" data-act="new-sheet" data-camp="${camp.id}">Criar ficha</button></div></div>`}

        <div class="section-head"><div><h2>Fichas da mesa</h2><div class="sub">${approved.length} aprovada${approved.length === 1 ? '' : 's'}${isGM ? ' · você vê todas' : ''}</div></div><a class="btn sm ghost" href="#/c/${camp.id}/fichas">Ver todas</a></div>
        ${sheets.length ? `<div class="sheet-grid">${sheets.slice(0, 4).map((s) => sheetCard(s, camp, isGM)).join('')}</div>` : `<div class="empty"><div class="glyph">☗</div><h3>Nenhuma ficha ainda</h3><p>${isGM ? 'Convide jogadores ou crie uma ficha para começar.' : 'Crie sua ficha para entrar na história.'}</p><button class="btn primary" data-act="new-sheet" data-camp="${camp.id}">Criar ficha</button></div>`}

        <div class="grid two" style="margin-top:18px">
          <div class="card">
            <div class="panel-title"><h3>Combate</h3><a class="tiny" href="#/c/${camp.id}/combate">Abrir →</a></div>
            ${activeCombat ? `<div class="between"><div><strong style="font-size:13px">${esc(activeCombat.name)}</strong><div class="xs muted">Rodada ${activeCombat.round} · ${activeCombat.participants.length} participantes</div></div><span class="badge gold">ativo</span></div>
              <div class="col mt-s" style="gap:5px">${activeCombat.participants.slice(0, 3).map((p) => `<div class="between" style="font-size:11.5px"><span class="truncate">${esc(p.name)}</span><b>${p.hp}/${p.hpMax} PV</b></div>`).join('')}</div>
              <a class="btn sm primary block mt-s" href="#/combat/${activeCombat.id}">Entrar no combate</a>` : '<p class="sm muted" style="margin:0 0 10px">Nenhum combate ativo. O mestre pode iniciar um encontro a qualquer momento.</p><a class="btn sm ghost" href="#/c/' + camp.id + '/combate">Ver combates</a>'}
          </div>
          <div class="card">
            <div class="panel-title"><h3>Últimas rolagens</h3><a class="tiny" href="#/c/${camp.id}/rolagens">Histórico →</a></div>
            ${rolls.length ? rolls.slice(0, 4).map((r) => C.rollRow(r)).join('') : '<p class="sm muted" style="margin:0">Nenhum dado rolado ainda.</p>'}
          </div>
        </div>
      </div>

      <aside class="side-stack">
        <div class="card">
          <div class="panel-title"><h3>Resumo da campanha</h3></div>
          <div class="col" style="gap:8px;font-size:12px">
            <div class="between"><span class="muted-2">Universo</span><b style="font-weight:500">${esc(camp.universe)}</b></div>
            <div class="between"><span class="muted-2">Participantes</span><b>${members.filter((m) => m.status === 'ativo').length}/${camp.maxPlayers}</b></div>
            <div class="between"><span class="muted-2">Fichas</span><b>${sheets.length}</b></div>
            <div class="between"><span class="muted-2">Rolagens</span><b>${rolls.length}</b></div>
            <div class="between"><span class="muted-2">Criada em</span><b>${U.date(camp.createdAt)}</b></div>
          </div>
          <div class="divider"></div>
          <button class="btn primary block" data-act="new-sheet" data-camp="${camp.id}">+ Nova ficha</button>
          <a class="btn ghost block mt-s" href="#/dice/${camp.id}">Abrir mesa de dados</a>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Bestiário</h3><span class="tiny">${npcs.length}</span></div>
          ${npcs.length ? npcs.slice(0, 3).map((n) => `<div class="member-row">${ui.avatar(n, 'sm')}<div class="mr-meta"><strong>${esc(n.name)}</strong><small>${n.kind === 'inimigo' ? 'Inimigo' : 'NPC'} · ${n.hp}/${n.hpMax} PV</small></div></div>`).join('') : '<p class="xs muted-2" style="margin:0">Nenhuma criatura registrada.</p>'}
          <a class="btn sm ghost block mt-s" href="#/c/${camp.id}/bestiario">Abrir bestiário</a>
        </div>
      </aside>
    </div>`;
  }

  /* ---------------- fichas ---------------- */
  function viewSheets(camp, sheets, isGM, pending) {
    return `<div class="between" style="margin-bottom:14px">
      <div><h3 style="font-family:var(--display);font-size:17px">Fichas da campanha</h3><div class="xs muted-2">Cada personagem tem uma ficha independente aqui.</div></div>
      <button class="btn primary" data-act="new-sheet" data-camp="${camp.id}">+ Nova ficha</button>
    </div>
    ${isGM && pending.length ? `<div class="card" style="margin-bottom:16px;border-color:rgba(251,191,36,.3)">
      <div class="panel-title"><h3>⏳ Aguardando aprovação</h3><span class="badge warn">${pending.length}</span></div>
      ${pending.map((s) => pendingSheetRow(s)).join('')}
    </div>` : ''}
    ${sheets.length ? `<div class="sheet-grid">${sheets.map((s) => sheetCard(s, camp, isGM)).join('')}</div>` : `<div class="empty"><div class="glyph">☗</div><h3>Nenhuma ficha nesta campanha</h3><p>Cada jogador cria a ficha do seu personagem. O mestre revisa e aprova.</p><button class="btn primary" data-act="new-sheet" data-camp="${camp.id}">Criar primeira ficha</button></div>`}`;
  }

  /* ---------------- rolagens ---------------- */
  function viewRolls(camp, rolls, isGM) {
    return `<div class="between" style="margin-bottom:14px">
      <div><h3 style="font-family:var(--display);font-size:17px">Histórico de rolagens</h3><div class="xs muted-2">Públicas e secretas, com dados individuais e modificadores.</div></div>
      <a class="btn primary" href="#/dice/${camp.id}">⬢ Rolar dados</a>
    </div>
    ${rolls.length ? `<div class="grid" style="gap:10px">${rolls.map((r) => `<div class="card pad-sm" style="cursor:pointer" data-act="show-roll" data-id="${r.id}">
      <div class="between">
        <div class="row" style="min-width:0">
          ${ui.avatar({ name: r.sheetName }, 'sm')}
          <div style="min-width:0"><div style="font-size:12.5px;font-weight:600" class="truncate">${esc(r.title || 'Rolagem')} ${r.visibility === 'secreta' ? '<span class="badge" style="font-size:8px">secreta</span>' : ''}</div>
          <div class="mono xs muted-2 truncate">${esc(r.formula)}</div></div>
        </div>
        <div class="row"><div class="mono" style="font-size:22px;font-weight:600;color:${r.crit ? 'var(--gold)' : r.fumble ? 'var(--bad)' : 'var(--text)'}">${r.total}</div>${isGM || r.userId === API.currentUser().id ? `<button class="icon-btn" style="width:26px;height:26px" data-act="del-roll" data-id="${r.id}" title="Excluir">✕</button>` : ''}</div>
      </div>
      <div class="row wrap" style="margin-top:6px;gap:10px"><span class="xs muted-2">${esc(r.sheetName || r.userName)}</span><span class="xs muted-2">${U.date(r.createdAt, true)}</span>${r.crit ? '<span class="badge gold" style="font-size:8px">crítico</span>' : ''}${r.fumble ? '<span class="badge bad" style="font-size:8px">falha</span>' : ''}</div>
    </div>`).join('')}</div>` : `<div class="empty"><div class="glyph">⬢</div><h3>Nenhuma rolagem</h3><p>Abra a mesa de dados e role pela ficha de um personagem.</p><a class="btn primary" href="#/dice/${camp.id}">Abrir mesa de dados</a></div>`}`;
  }

  /* ---------------- combates ---------------- */
  function viewCombats(camp, combats, isGM) {
    return `<div class="between" style="margin-bottom:14px">
      <div><h3 style="font-family:var(--display);font-size:17px">Combates</h3><div class="xs muted-2">Iniciativa, rodadas, dano, cura e condições.</div></div>
      ${isGM ? '<button class="btn primary" data-act="new-combat" data-camp="' + camp.id + '">+ Novo combate</button>' : ''}
    </div>
    ${combats.length ? combats.map((c) => `<div class="card" style="margin-bottom:10px">
      <div class="between">
        <div class="row" style="min-width:0"><div class="c-init" style="width:42px;height:42px;border-radius:10px;background:var(--panel-2);border:1px solid var(--line);display:grid;place-items:center;font-family:var(--display)">⚔</div>
          <div style="min-width:0"><div style="font-size:13.5px;font-weight:600">${esc(c.name)}</div><div class="xs muted-2">Rodada ${c.round} · ${c.participants.length} participantes · ${esc(c.status)}</div></div></div>
        <div class="row"><span class="badge ${c.status === 'ativo' ? 'good' : c.status === 'finalizado' ? '' : 'warn'}">${esc(c.status)}</span><a class="btn sm ${c.status === 'ativo' ? 'primary' : 'ghost'}" href="#/combat/${c.id}">Abrir</a></div>
      </div>
      <div class="row wrap mt-s">${c.participants.slice(0, 5).map((p) => `<span class="chip">${esc(p.name)} · ${p.hp}/${p.hpMax}</span>`).join('')}</div>
    </div>`).join('') : `<div class="empty"><div class="glyph">⚔</div><h3>Nenhum combate registrado</h3><p>${isGM ? 'Monte um encontro com fichas aprovadas e criaturas do bestiário.' : 'O mestre ainda não iniciou nenhum combate.'}</p>${isGM ? '<button class="btn primary" data-act="new-combat" data-camp="' + camp.id + '">Criar combate</button>' : ''}</div>`}`;
  }

  /* ---------------- bestiário ---------------- */
  function viewBestiary(camp, npcs, isGM) {
    return `<div class="between" style="margin-bottom:14px">
      <div><h3 style="font-family:var(--display);font-size:17px">Bestiário</h3><div class="xs muted-2">NPCs, inimigos e criaturas deste universo.</div></div>
      ${isGM ? '<button class="btn primary" data-act="new-npc" data-camp="' + camp.id + '">+ Nova criatura</button>' : ''}
    </div>
    ${npcs.length ? `<div class="sheet-grid">${npcs.map((n) => `<article class="card">
      <div class="row" style="align-items:flex-start">${ui.avatar(n, 'md')}
        <div class="grow" style="min-width:0"><div class="between"><h3 class="truncate" style="font-size:14px">${esc(n.name)}</h3><span class="badge ${n.kind === 'inimigo' ? 'bad' : 'accent'}">${n.kind === 'inimigo' ? 'Inimigo' : 'NPC'}</span></div>
        <div class="xs muted-2" style="margin-top:2px">PV ${n.hp}/${n.hpMax} · Defesa ${n.defense}</div></div>
      </div>
      <p class="sm muted" style="margin:9px 0 0;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(n.description || 'Sem descrição.')}</p>
      ${n.attack ? `<div class="chip mt-s">⬢ ${esc(n.attack)}</div>` : ''}
      ${isGM ? `<div class="row mt-s" style="justify-content:flex-end"><button class="btn sm ghost" data-act="edit-npc" data-id="${n.id}">Editar</button><button class="btn sm danger" data-act="del-npc" data-id="${n.id}">✕</button></div>` : ''}
    </article>`).join('')}</div>` : `<div class="empty"><div class="glyph">☠</div><h3>Bestiário vazio</h3><p>${isGM ? 'Cadastre NPCs e inimigos com PV, defesa e ataques para usar nos combates.' : 'O mestre ainda não revelou nenhuma criatura.'}</p>${isGM ? '<button class="btn primary" data-act="new-npc" data-camp="' + camp.id + '">Cadastrar criatura</button>' : ''}</div>`}`;
  }

  /* ---------------- painel do mestre ---------------- */
  function viewGM(camp, members, pendingMembers, pendingSheets, audit, isGM) {
    const perms = camp.permissions || {};
    const permList = [
      ['playerEditSheet', 'Jogador edita a própria ficha', 'Campos não bloqueados continuam liberados.'],
      ['playerEditAttributes', 'Jogador altera atributos base', 'Recomendado manter desligado.'],
      ['playerEditVitals', 'Jogador altera PV e energia', 'Dano e cura fora do combate.'],
      ['playerAddAbilities', 'Jogador cria habilidades', 'Inclui transformações.'],
      ['playerAddItems', 'Jogador altera inventário', 'Adicionar, equipar e remover itens.'],
      ['playerSeeOthers', 'Jogador vê fichas aprovadas dos outros', 'Sem acesso às anotações secretas.'],
      ['playerSeeSecretRolls', 'Jogador vê rolagens secretas', 'Normalmente apenas o mestre vê.'],
      ['autoApproveSheets', 'Aprovar fichas automaticamente', 'Sem revisão antes de jogar.']
    ];
    return `<div class="grid two" style="align-items:start">
      <div class="col" style="gap:14px">
        <div class="card">
          <div class="panel-title"><h3>Entradas pendentes</h3><span class="badge ${pendingMembers.length ? 'warn' : ''}">${pendingMembers.length}</span></div>
          ${pendingMembers.length ? pendingMembers.map((m) => `<div class="member-row">${ui.avatar(m, 'sm')}<div class="mr-meta"><strong>${esc(m.name)}</strong><small>pediu para entrar ${U.ago(m.joinedAt)}</small></div><div class="row" style="gap:4px"><button class="btn sm danger" data-act="member-status" data-id="${m.id}" data-status="recusado">Recusar</button><button class="btn sm primary" data-act="member-status" data-id="${m.id}" data-status="ativo">Aprovar</button></div></div>`).join('') : '<p class="muted sm" style="margin:0">Nenhuma solicitação de entrada.</p>'}
        </div>
        <div class="card">
          <div class="panel-title"><h3>Fichas pendentes</h3><span class="badge ${pendingSheets.length ? 'warn' : ''}">${pendingSheets.length}</span></div>
          ${pendingSheets.length ? pendingSheets.map((s) => pendingSheetRow(s)).join('') : '<p class="muted sm" style="margin:0">Todas as fichas foram revisadas.</p>'}
        </div>
        <div class="card">
          <div class="panel-title"><h3>Permissões dos jogadores</h3><a class="tiny" href="#/c/${camp.id}/config">Configurar tudo →</a></div>
          ${permList.map(([k, label, desc]) => `<div class="perm-row"><div><strong>${esc(label)}</strong><small>${esc(desc)}</small></div><label class="switch"><input type="checkbox" data-change="camp-perm" data-key="${k}" ${perms[k] ? 'checked' : ''}><span class="track"></span></label></div>`).join('')}
        </div>
        <div class="note-block">
          <div class="nb-head">✦ Anotações secretas da campanha</div>
          <textarea class="textarea" id="camp-gm-notes" rows="5" style="background:transparent;border-color:rgba(232,185,98,.25);color:#f0e2c4" placeholder="Arcos futuros, traições, pistas...">${esc(camp.gmNotes || '')}</textarea>
          <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sm gold" data-act="save-camp-notes">Salvar segredo</button></div>
        </div>
      </div>
      <div class="col" style="gap:14px">
        <div class="card">
          <div class="panel-title"><h3>Participantes</h3><span class="tiny">${members.length}</span></div>
          ${members.map((m) => `<div class="member-row">${ui.avatar(m, 'sm')}<div class="mr-meta"><strong>${esc(m.name)}</strong><small>${esc(m.email || '')} · entrou ${U.date(m.joinedAt)}</small></div><div class="row" style="gap:3px">${ui.badges.member(m.status)}${m.role !== 'mestre' ? `<button class="icon-btn" style="width:26px;height:26px" data-act="member-menu" data-id="${m.id}">⋯</button>` : ''}</div></div>`).join('')}
        </div>
        <div class="card">
          <div class="panel-title"><h3>Convite</h3><button class="btn sm ghost" data-act="regen-invite">Novo código</button></div>
          <div class="invite-code">${esc(camp.inviteCode)}</div>
          <button class="btn sm primary block" data-act="copy-invite" data-code="${esc(camp.inviteCode)}">Copiar código</button>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Histórico de alterações</h3><span class="tiny">${audit.length}</span></div>
          <div style="max-height:400px;overflow:auto">
            ${audit.length ? audit.map((a) => `<div class="audit-row"><span class="a-time">${esc(U.date(a.at, true))}</span><div><span class="a-who">${esc(a.userName)}</span> <span class="muted">${esc(a.detail)}</span></div></div>`).join('') : '<p class="muted sm" style="margin:0">Nenhuma alteração registrada.</p>'}
          </div>
        </div>
      </div>
    </div>`;
  }

  /* ---------------- configuração ---------------- */
  function viewConfig(camp) {
    const rules = camp.rules || {};
    const energy = (camp.attributes.find((a) => a.key === 'ENE') || {}).name || 'Energia';
    const perms = camp.permissions || {};
    return `<div class="grid two" style="align-items:start">
      <div class="col" style="gap:14px">
        <div class="card">
          <div class="panel-title"><h3>Identidade</h3><button class="btn sm ghost" data-act="cfg-identity">Editar</button></div>
          <div class="row" style="gap:12px;align-items:flex-start"><img src="${esc(C.coverOf(camp))}" alt="" style="width:112px;height:64px;object-fit:cover;border-radius:8px;border:1px solid var(--line)">
            <div><strong style="font-size:14px">${esc(camp.name)}</strong><div class="xs muted-2">${esc(camp.universe)}</div><div class="xs muted-2" style="margin-top:4px">até ${camp.maxPlayers} participantes · criada ${U.date(camp.createdAt)}</div></div>
          </div>
          <p class="sm muted mt-s" style="margin:0;line-height:1.55">${esc(camp.description || 'Sem descrição.')}</p>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Atributos</h3><button class="btn sm ghost" data-act="cfg-attributes">Editar</button></div>
          <div class="row wrap" style="gap:6px">${camp.attributes.map((a) => `<span class="chip">${esc(a.name)} <b class="muted-2">${esc(a.key)}</b></span>`).join('')}</div>
          <div class="xs muted-2 mt-s">Inicial: ${camp.attributes.map((a) => a.name + ' ' + a.initial).join(' · ')}</div>
          <div class="xs muted-2" style="margin-top:4px">${esc(energy)} é o atributo de energia da campanha.</div>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Perícias e graus</h3><button class="btn sm ghost" data-act="cfg-skills">Editar</button></div>
          <div class="xs muted-2" style="line-height:1.6">${(camp.skills || []).length} perícias · ${Object.keys(camp.grades || {}).map((g) => (C.PRESETS.GRADE_LABEL[g] || g) + ' +' + camp.grades[g]).join(' · ')}</div>
          <div class="row wrap mt-s" style="gap:5px">${(camp.skills || []).slice(0, 10).map((s) => `<span class="chip">${esc(s.name)}</span>`).join('')}${camp.skills.length > 10 ? `<span class="chip">+${camp.skills.length - 10}</span>` : ''}</div>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Campos personalizados</h3><button class="btn sm ghost" data-act="cfg-fields">Gerenciar</button></div>
          ${(camp.fields || []).length ? `<div class="row wrap" style="gap:5px">${camp.fields.map((f) => `<span class="chip">${esc(f.label)} <span class="muted-2">${esc(f.type)}</span></span>`).join('')}</div>` : '<p class="xs muted-2" style="margin:0">Adicione campos próprios do seu universo (ex.: Clã, Nen, Patente) que aparecem na ficha.</p>'}
        </div>
      </div>
      <div class="col" style="gap:14px">
        <div class="card">
          <div class="panel-title"><h3>Regras de jogo</h3><button class="btn sm ghost" data-act="cfg-rules">Editar</button></div>
          <div class="rules-grid">
            <div class="rule-tile"><div class="k">Rolagem</div><div class="v">${rules.diceMode === 'op' ? 'Por atributo' : 'Fórmula aditiva'}</div></div>
            <div class="rule-tile"><div class="k">PV</div><div class="v">${rules.hpBase} + ${rules.hpPerCon}×CON + ${rules.hpPerLevel}×nv</div></div>
            <div class="rule-tile"><div class="k">Energia</div><div class="v">${rules.energyBase} + ${rules.energyPerEnergy}×ENE + ${rules.energyPerLevel}×nv</div></div>
            <div class="rule-tile"><div class="k">Defesa / Movimento</div><div class="v">${rules.defenseBase} + DES · ${rules.moveBase} m</div></div>
          </div>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Permissões</h3><button class="btn sm ghost" data-act="cfg-perms">Editar</button></div>
          <div class="col" style="gap:6px;font-size:11.5px">
            ${Object.keys(PERM_INFO).map((k) => `<div class="between"><span class="muted">${PERM_INFO[k][0]}</span><b style="color:${perms[k] ? 'var(--good)' : 'var(--muted-2)'}">${perms[k] ? 'Ligado' : 'Desligado'}</b></div>`).join('')}
          </div>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Zona de risco</h3></div>
          <div class="col" style="gap:7px">
            <button class="btn sm ghost" data-act="regen-invite">Gerar novo código de convite</button>
            <button class="btn sm ghost" data-act="toggle-archive">${camp.archived ? 'Reativar campanha' : 'Arquivar campanha'}</button>
            <button class="btn sm danger" data-act="delete-campaign" data-id="${camp.id}">Excluir campanha definitivamente</button>
          </div>
          <p class="xs muted-2" style="margin:10px 0 0;line-height:1.5">A exclusão remove fichas, rolagens, combates e vínculos. Exporte um backup antes.</p>
        </div>
      </div>
    </div>`;
  }

  /* =====================================================
     AÇÕES DA CAMPANHA
     ===================================================== */
  function cc() { if (!C.campCtx) throw new Error('Campanha não carregada.'); return C.campCtx; }

  C.act('camp-tab', (el) => { location.hash = '#/c/' + el.dataset.camp + '/' + el.dataset.tab; });
  C.act('open-sheet', (el) => { location.hash = '#/s/' + el.dataset.id; });

  C.act('copy-invite', async (el) => {
    await U.copy(el.dataset.code);
    ui.toast('Código ' + el.dataset.code + ' copiado. Compartilhe com a mesa.', 'good');
  });

  C.act('regen-invite', async () => {
    const c = cc();
    if (!(await ui.confirm({ title: 'Novo código de convite?', message: 'O código atual deixa de funcionar imediatamente.', confirmText: 'Gerar novo' }))) return;
    const code = await API.regenerateInvite(c.camp.id);
    ui.toast('Novo código: ' + code, 'good');
    C.render();
  });

  C.act('new-sheet', async (el) => {
    const cid = el.dataset.camp || (cc().camp.id);
    const ctx = await API.getCampaign(cid);
    const camp = ctx.campaign;
    const chars = await API.listCharacters();
    const sheets = await API.listSheets(cid);
    const used = new Set(sheets.map((s) => s.characterId));
    const available = chars.filter((ch) => !used.has(ch.id));
    if (!available.length) {
      const m = ui.modal({
        title: 'Criar ficha', subtitle: 'Você precisa de um personagem livre para esta campanha.',
        body: chars.length ? '<p class="sm muted" style="line-height:1.6">Todos os seus personagens já têm ficha em <b>' + esc(camp.name) + '</b>. Você pode criar um novo personagem base.</p>' : '<p class="sm muted" style="line-height:1.6">Crie primeiro um personagem base. Ele poderá ser usado em várias campanhas, com fichas independentes.</p>',
        footer: `<button class="btn ghost" data-close>Fechar</button><a class="btn primary" href="#/characters" data-close>Criar personagem</a>`
      });
      return;
    }
    ui.formModal({
      title: 'Nova ficha em ' + camp.name, subtitle: 'Escolha um personagem base. A ficha será independente nesta campanha.', submitText: 'Criar ficha',
      body: `<label class="field"><span>Personagem</span><select class="select" name="characterId" required>${available.map((ch) => `<option value="${ch.id}">${esc(ch.name)} · Nv ${ch.level || 1}${ch.klass ? ' · ' + esc(ch.klass) : ''}</option>`).join('')}</select></label>
        <p class="form-hint">Status inicial: ${ctx.role === 'mestre' || (camp.permissions || {}).autoApproveSheets ? 'aprovada automaticamente' : 'pendente de aprovação do mestre'}.</p>`,
      onSubmit: async (d) => {
        const sheet = await API.createSheet(cid, d.characterId);
        ui.toast('Ficha criada em ' + camp.name + '.', 'good');
        location.hash = '#/s/' + sheet.id;
      }
    });
  });

  C.act('camp-approve-sheet', async (el) => {
    await API.approveSheet(el.dataset.id, el.dataset.status);
    ui.toast('Ficha ' + el.dataset.status + '.', 'good');
    C.render();
  });

  C.act('del-roll', async (el) => {
    await API.deleteRoll(el.dataset.id);
    ui.toast('Rolagem removida.', 'good'); C.render();
  });

  C.act('member-status', async (el) => {
    const c = cc();
    await API.setMemberStatus(c.camp.id, el.dataset.id, el.dataset.status);
    ui.toast('Participante ' + el.dataset.status + '.', 'good'); C.render();
  });

  C.act('member-menu', (el) => {
    const c = cc();
    const m = c.members.find((x) => x.id === el.dataset.id);
    if (!m) return;
    ui.menu(el, [
      { head: { title: m.name, sub: m.role === 'mestre' ? 'Mestre' : 'Jogador' } },
      { label: m.role === 'mestre' ? 'Tornar jogador' : 'Tornar mestre', icon: '✦', onClick: async () => {
        await API.setMemberRole(c.camp.id, m.id, m.role === 'mestre' ? 'jogador' : 'mestre');
        ui.toast('Papel atualizado.', 'good'); C.render();
      } },
      { label: 'Ver fichas do jogador', icon: '☗', onClick: () => { location.hash = '#/c/' + c.camp.id + '/fichas'; } },
      { sep: true },
      { label: 'Remover da campanha', icon: '✕', danger: true, onClick: async () => {
        if (await ui.confirm({ title: 'Remover participante?', message: m.name + ' perderá acesso à campanha e às fichas.', confirmText: 'Remover', danger: true })) {
          await API.removeMember(c.camp.id, m.id); ui.toast('Participante removido.', 'good'); C.render();
        }
      } }
    ]);
  });

  C.act('camp-perm', async (el) => {
    const c = cc();
    try {
      await API.updateCampaign(c.camp.id, { permissions: { [el.dataset.key]: el.checked } });
      ui.toast('Permissão atualizada.', 'good', 'Configuração');
    } catch (e) { ui.error(e); C.render(); }
  });

  C.act('save-camp-notes', async () => {
    const c = cc();
    const el = document.getElementById('camp-gm-notes');
    if (!el) return;
    await API.updateCampaign(c.camp.id, { gmNotes: el.value });
    ui.toast('Anotações secretas salvas.', 'good');
  });

  C.act('delete-campaign', async (el) => {
    const c = cc();
    if (!(await ui.confirm({ title: 'Excluir campanha?', message: 'Fichas, rolagens, combates e membros de "' + c.camp.name + '" serão apagados. Não há como desfazer.', confirmText: 'Excluir para sempre', danger: true }))) return;
    await API.deleteCampaign(c.camp.id);
    location.hash = '#/campaigns'; C.render();
  });

  C.act('toggle-archive', async () => {
    const c = cc();
    await API.updateCampaign(c.camp.id, { archived: !c.camp.archived });
    ui.toast(c.camp.archived ? 'Campanha reativada.' : 'Campanha arquivada.', 'good');
    C.render();
  });

  /* ---------------- configuração: modais ---------------- */
  C.act('cfg-identity', () => {
    const c = cc();
    const camp = c.camp;
    ui.formModal({
      title: 'Identidade da campanha', size: 'wide', submitText: 'Salvar identidade',
      body: `<div class="grid two"><label class="field"><span>Nome</span><input class="input" name="name" required value="${esc(camp.name)}"></label><label class="field"><span>Universo</span><input class="input" name="universe" value="${esc(camp.universe)}" list="univ-list"><datalist id="univ-list">${C.PRESETS.UNIVERSES.map((u) => `<option value="${esc(u.name)}">`).join('')}</datalist></label></div>
        <div class="grid two"><label class="field"><span>Capa pronta</span><select class="select" name="coverPreset">${C.PRESETS.COVERS.map((x) => `<option value="${x.id}" ${camp.coverPreset === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><label class="field"><span>Ou URL de capa</span><input class="input" name="cover" value="${esc(camp.cover || '')}" placeholder="https://..."></label></div>
        <div class="grid two"><label class="field"><span>Limite de participantes</span><input class="input" type="number" name="maxPlayers" min="1" max="30" value="${camp.maxPlayers}"></label><label class="field"><span>Cor de destaque</span><input class="input" type="color" name="accent" value="${esc(camp.theme.accent || '#7c5cff')}" style="height:42px;padding:4px"></label></div>
        <label class="field"><span>Descrição curta</span><textarea class="textarea" name="description" maxlength="220">${esc(camp.description || '')}</textarea></label>
        <label class="field"><span>História / premissa</span><textarea class="textarea" name="story" rows="5">${esc(camp.story || '')}</textarea></label>`,
      onSubmit: async (d) => {
        const coverPreset = d.coverPreset;
        await API.updateCampaign(camp.id, {
          name: d.name, universe: d.universe, description: d.description, story: d.story, maxPlayers: U.int(d.maxPlayers, 8),
          coverPreset, cover: d.cover.trim() || C.COVERS(coverPreset), theme: { accent: d.accent, accent2: camp.theme.accent2 || '#22d3ee' }
        });
        ui.toast('Identidade atualizada.', 'good'); C.render();
      }
    });
  });

  C.act('cfg-attributes', () => {
    const c = cc();
    const camp = c.camp;
    ui.formModal({
      title: 'Sistema de atributos', subtitle: 'Renomeie, adicione ou remova atributos. Alterações valem para toda a campanha.', size: 'wide', submitText: 'Salvar atributos',
      body: `<div class="attr-edit-row" style="font-size:9px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted-2);font-weight:700"><span>Nome</span><span>Sigla</span><span>Inicial</span><span></span></div><div id="cfg-attrs">${camp.attributes.map((a, i) => `<div class="attr-edit-row" data-row="${i}"><input class="input sm" data-f="name" value="${esc(a.name)}"><input class="input sm mono" data-f="key" value="${esc(a.key)}" maxlength="6"><input class="input sm" data-f="initial" type="number" min="0" max="99" value="${a.initial}"><button class="btn sm danger" type="button" data-del="${i}">✕</button></div>`).join('')}</div><button class="btn sm mt-s" type="button" id="cfg-add-attr">+ Atributo</button><div class="form-hint">A sigla é usada nas fórmulas: @${esc((camp.attributes[0] || {}).key || 'FOR')}. Alterar uma sigla não reescreve fórmulas antigas.</div>`,
      onMount: (form) => {
        form.querySelector('#cfg-add-attr').addEventListener('click', () => {
          const wrap = form.querySelector('#cfg-attrs');
          const div = document.createElement('div');
          div.className = 'attr-edit-row';
          div.dataset.row = 'new';
          div.innerHTML = '<input class="input sm" data-f="name" placeholder="Novo atributo"><input class="input sm mono" data-f="key" maxlength="6" placeholder="NOV"><input class="input sm" data-f="initial" type="number" min="0" max="99" value="1"><button class="btn sm danger" type="button" data-del="new">✕</button>';
          wrap.appendChild(div);
          div.querySelector('[data-del]').addEventListener('click', () => div.remove());
        });
        form.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => b.closest('[data-row]').remove()));
      },
      onSubmit: async (d, form) => {
        const list = [];
        form.querySelectorAll('[data-row]').forEach((row) => {
          const name = row.querySelector('[data-f=name]').value.trim();
          if (!name) return;
          const key = row.querySelector('[data-f=key]').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || U.slug(name).toUpperCase().slice(0, 4);
          list.push({ key, name, initial: U.int(row.querySelector('[data-f=initial]').value, 1), min: 0, max: 99 });
        });
        if (list.length < 3) throw new Error('Mantenha pelo menos 3 atributos.');
        if (new Set(list.map((a) => a.key)).size !== list.length) throw new Error('As siglas precisam ser únicas.');
        await API.updateCampaign(camp.id, { attributes: list });
        ui.toast('Atributos da campanha atualizados.', 'good'); C.render();
      }
    });
  });

  C.act('cfg-skills', () => {
    const c = cc();
    const camp = c.camp;
    ui.formModal({
      title: 'Perícias', subtitle: 'Crie, renomeie, exclua e mude o atributo associado.', size: 'wide', submitText: 'Salvar perícias',
      body: `<div id="cfg-skills">${camp.skills.map((s, i) => `<div class="skill-edit-row" data-skillrow="${i}"><input class="input sm" data-sf="name" value="${esc(s.name)}"><select class="select sm" data-sf="attr">${camp.attributes.map((a) => `<option value="${a.key}" ${a.key === s.attr ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select><button class="btn sm danger" type="button" data-del-skill="${i}">✕</button></div>`).join('')}</div>
        <button class="btn sm mt-s" type="button" id="cfg-add-skill">+ Perícia</button><div class="form-hint">Novas perícias começam como Destreinado nas fichas.</div>`,
      onMount: (form) => {
        form.querySelector('#cfg-add-skill').addEventListener('click', () => {
          const wrap = form.querySelector('#cfg-skills');
          const div = document.createElement('div');
          div.className = 'skill-edit-row';
          div.dataset.skillrow = 'new';
          div.innerHTML = `<input class="input sm" data-sf="name" placeholder="Nova perícia"><select class="select sm" data-sf="attr">${camp.attributes.map((a) => `<option value="${a.key}">${esc(a.name)}</option>`).join('')}</select><button class="btn sm danger" type="button" data-del-skill="new">✕</button>`;
          wrap.appendChild(div);
          div.querySelector('[data-del-skill]').addEventListener('click', () => div.remove());
        });
        form.querySelectorAll('[data-del-skill]').forEach((b) => b.addEventListener('click', () => b.closest('[data-skillrow]').remove()));
      },
      onSubmit: async (d, form) => {
        const list = [];
        const used = {};
        form.querySelectorAll('[data-skillrow]').forEach((row) => {
          const name = row.querySelector('[data-sf=name]').value.trim();
          if (!name) return;
          let key = U.slug(name);
          if (used[key]) key += '_2';
          used[key] = 1;
          list.push({ key, name, attr: row.querySelector('[data-sf=attr]').value });
        });
        if (!list.length) throw new Error('Mantenha ao menos uma perícia.');
        await API.updateCampaign(camp.id, { skills: list });
        ui.toast('Perícias atualizadas.', 'good'); C.render();
      }
    });
  });

  C.act('cfg-rules', () => {
    const c = cc();
    const camp = c.camp;
    const r = camp.rules || {};
    ui.formModal({
      title: 'Regras de jogo', subtitle: 'Fórmulas de PV, energia, defesa e modo de rolagem.', size: 'wide', submitText: 'Salvar regras',
      body: `<div class="grid two"><label class="field"><span>Modo de rolagem padrão</span><select class="select" name="diceMode"><option value="op" ${r.diceMode === 'op' ? 'selected' : ''}>Por atributo (múltiplos d20)</option><option value="formula" ${r.diceMode === 'formula' ? 'selected' : ''}>Aditivo / fórmula</option></select></label><label class="field"><span>Crítico a partir de</span><input class="input" type="number" name="critRange" min="1" max="20" value="${r.critRange || 20}"></label></div>
        <div class="grid three"><label class="field"><span>PV base</span><input class="input" type="number" name="hpBase" value="${r.hpBase}"></label><label class="field"><span>PV por CON</span><input class="input" type="number" name="hpPerCon" value="${r.hpPerCon}"></label><label class="field"><span>PV por nível</span><input class="input" type="number" name="hpPerLevel" value="${r.hpPerLevel}"></label></div>
        <div class="grid three"><label class="field"><span>Energia base</span><input class="input" type="number" name="energyBase" value="${r.energyBase}"></label><label class="field"><span>Energia por atributo</span><input class="input" type="number" name="energyPerEnergy" value="${r.energyPerEnergy}"></label><label class="field"><span>Energia por nível</span><input class="input" type="number" name="energyPerLevel" value="${r.energyPerLevel}"></label></div>
        <div class="grid two"><label class="field"><span>Defesa base</span><input class="input" type="number" name="defenseBase" value="${r.defenseBase}"></label><label class="field"><span>Movimento base</span><input class="input" type="number" name="moveBase" value="${r.moveBase}"></label></div>`,
      onSubmit: async (d) => {
        await API.updateCampaign(camp.id, { rules: { diceMode: d.diceMode, critRange: U.int(d.critRange, 20), hpBase: U.int(d.hpBase, 20), hpPerCon: U.int(d.hpPerCon, 5), hpPerLevel: U.int(d.hpPerLevel, 5), energyBase: U.int(d.energyBase, 10), energyPerEnergy: U.int(d.energyPerEnergy, 5), energyPerLevel: U.int(d.energyPerLevel, 3), defenseBase: U.int(d.defenseBase, 10), moveBase: U.int(d.moveBase, 9) } });
        ui.toast('Regras atualizadas.', 'good'); C.render();
      }
    });
  });

  C.act('cfg-perms', () => {
    const c = cc();
    const camp = c.camp;
    const perms = camp.permissions || {};
    const list = Object.keys(PERM_INFO).map((k) => [k, PERM_INFO[k][0]]);
    ui.formModal({
      title: 'Permissões dos jogadores', subtitle: 'Verificadas no backend a cada operação.', submitText: 'Salvar permissões',
      body: list.map(([k, label]) => `<div class="perm-row"><div><strong>${label}</strong><small>${PERM_INFO[k][1]}</small></div><label class="switch"><input type="checkbox" name="perm_${k}" ${perms[k] ? 'checked' : ''}><span class="track"></span></label></div>`).join(''),
      onSubmit: async (d) => {
        const patch = {};
        list.forEach(([k]) => { patch[k] = !!d['perm_' + k]; });
        await API.updateCampaign(camp.id, { permissions: patch });
        ui.toast('Permissões salvas.', 'good'); C.render();
      }
    });
  });

  C.act('cfg-fields', () => {
    const c = cc();
    const camp = c.camp;
    const fields = camp.fields || [];
    ui.formModal({
      title: 'Campos personalizados', subtitle: 'Aparecem na ficha para todos os personagens desta campanha.', submitText: 'Salvar campos',
      body: `<div id="cfg-fields">${fields.map((f, i) => `<div class="skill-edit-row" data-fieldrow="${i}"><input class="input sm" data-ff="label" value="${esc(f.label)}"><select class="select sm" data-ff="type">${[['text', 'Texto'], ['number', 'Número'], ['long', 'Texto longo']].map(([k, v]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="btn sm danger" type="button" data-del-field="${i}">✕</button></div>`).join('')}</div>
        <button class="btn sm mt-s" type="button" id="cfg-add-field">+ Campo</button>
        <div class="form-hint">Exemplos: Clã, Nen, Patente, Facção, Dívida. Os valores ficam salvos na ficha.</div>`,
      onMount: (form) => {
        form.querySelector('#cfg-add-field').addEventListener('click', () => {
          const wrap = form.querySelector('#cfg-fields');
          const div = document.createElement('div');
          div.className = 'skill-edit-row';
          div.dataset.fieldrow = 'new';
          div.innerHTML = `<input class="input sm" data-ff="label" placeholder="Nome do campo"><select class="select sm" data-ff="type"><option value="text">Texto</option><option value="number">Número</option><option value="long">Texto longo</option></select><button class="btn sm danger" type="button" data-del-field="new">✕</button>`;
          wrap.appendChild(div);
          div.querySelector('[data-del-field]').addEventListener('click', () => div.remove());
        });
        form.querySelectorAll('[data-del-field]').forEach((b) => b.addEventListener('click', () => b.closest('[data-fieldrow]').remove()));
      },
      onSubmit: async (d, form) => {
        const list = [];
        form.querySelectorAll('[data-fieldrow]').forEach((row) => {
          const label = row.querySelector('[data-ff=label]').value.trim();
          if (!label) return;
          list.push({ key: U.slug(label), label, type: row.querySelector('[data-ff=type]').value });
        });
        await API.updateCampaign(camp.id, { fields: list });
        ui.toast('Campos personalizados salvos.', 'good'); C.render();
      }
    });
  });

  /* ---------------- NPCs ---------------- */
  function npcModal(npc) {
    const c = cc();
    const n = npc || {};
    ui.formModal({
      title: npc ? 'Editar criatura' : 'Nova criatura', size: 'wide', submitText: 'Salvar no bestiário',
      body: `<div class="grid two"><label class="field"><span>Nome *</span><input class="input" name="name" required value="${esc(n.name || '')}"></label><label class="field"><span>Tipo</span><select class="select" name="kind"><option value="npc" ${n.kind === 'npc' ? 'selected' : ''}>NPC</option><option value="inimigo" ${n.kind === 'inimigo' ? 'selected' : ''}>Inimigo</option></select></label></div>
        <div class="grid three"><label class="field"><span>PV</span><input class="input" type="number" name="hp" min="1" value="${n.hp || 10}"></label><label class="field"><span>PV máximo</span><input class="input" type="number" name="hpMax" min="1" value="${n.hpMax || n.hp || 10}"></label><label class="field"><span>Defesa</span><input class="input" type="number" name="defense" min="0" value="${n.defense || 10}"></label></div>
        <label class="field"><span>Ataque / fórmula</span><input class="input mono" name="attack" value="${esc(n.attack || '')}" placeholder="2d6 + 3"></label>
        <label class="field"><span>Descrição</span><textarea class="textarea" name="description">${esc(n.description || '')}</textarea></label>
        <label class="field"><span>Notas do mestre</span><textarea class="textarea" name="notes" rows="2">${esc(n.notes || '')}</textarea></label>
        <label class="switch"><input type="checkbox" name="visible" ${n.visible !== false ? 'checked' : ''}><span class="track"></span>Visível para os jogadores</label>`,
      onSubmit: async (d) => {
        await API.saveNpc(c.camp.id, Object.assign({}, n, d, { hp: U.int(d.hp, 10), hpMax: U.int(d.hpMax, d.hp || 10), defense: U.int(d.defense, 10), visible: !!d.visible }));
        ui.toast('Bestiário atualizado.', 'good'); C.render();
      }
    });
  }
  C.act('new-npc', () => npcModal(null));
  C.act('edit-npc', (el) => { const c = cc(); npcModal((c.npcs || []).find((n) => n.id === el.dataset.id)); });
  C.act('del-npc', async (el) => {
    if (!(await ui.confirm({ title: 'Remover criatura?', message: 'Ela sairá do bestiário, mas combates existentes não serão alterados.', confirmText: 'Remover', danger: true }))) return;
    await API.deleteNpc(el.dataset.id); ui.toast('Criatura removida.', 'good'); C.render();
  });

  /* ---------------- combate: criação ---------------- */
  C.act('new-combat', async (el) => {
    const cid = el.dataset.camp || cc().camp.id;
    const sheets = await API.listSheets(cid);
    const npcs = await API.listNpcs(cid);
    const approved = sheets.filter((s) => s.status === 'aprovada');
    if (!approved.length && !npcs.length) {
      ui.toast('Aprove ao menos uma ficha ou cadastre uma criatura para iniciar um combate.', 'warn');
      return;
    }
    ui.formModal({
      title: 'Novo combate', subtitle: 'A iniciativa é rolada automaticamente (1d20 + DES + Iniciativa).', size: 'wide', submitText: 'Iniciar combate',
      body: `<label class="field"><span>Nome do encontro</span><input class="input" name="name" value="Emboscada" required></label>
        <div class="divider"></div><div class="tag" style="margin-bottom:8px">Fichas</div>
        ${approved.length ? approved.map((s) => `<label class="switch" style="display:flex;padding:6px 0"><input type="checkbox" name="sheet_${s.id}" checked><span class="track"></span><span>${esc(s.name)} · Nv ${s.level} · ${esc(s.klass || 'sem classe')}</span></label>`).join('') : '<p class="xs muted-2">Nenhuma ficha aprovada.</p>'}
        <div class="divider"></div><div class="tag" style="margin-bottom:8px">Bestiário</div>
        ${npcs.length ? npcs.map((n) => `<label class="switch" style="display:flex;padding:6px 0"><input type="checkbox" name="npc_${n.id}"><span class="track"></span><span>${esc(n.name)} · ${n.hpMax || n.hp} PV · ${esc(n.kind)}</span></label>`).join('') : '<p class="xs muted-2">Nenhuma criatura cadastrada.</p>'}`,
      onSubmit: async (d) => {
        const sheetIds = approved.filter((s) => d['sheet_' + s.id]).map((s) => s.id);
        const npcIds = npcs.filter((n) => d['npc_' + n.id]).map((n) => n.id);
        if (!sheetIds.length && !npcIds.length) throw new Error('Selecione ao menos um participante.');
        const combat = await API.createCombat(cid, { name: d.name, sheetIds, npcIds });
        ui.toast('Combate iniciado.', 'good');
        location.hash = '#/combat/' + combat.id;
      }
    });
  });

  /* ---------------- combate: view ---------------- */
  C.views.combat = async function (params) {
    const id = params[0];
    const { combat, role } = await API.getCombat(id);
    const isGM = role === 'mestre';
    const camp = await API.getCampaign(combat.campaignId);
    C.combatCtx = { combat, isGM, camp: camp.campaign };
    if (camp.campaign.theme) document.documentElement.style.setProperty('--accent', camp.campaign.theme.accent);
    const active = combat.participants[combat.turn];
    const statusBadge = combat.status === 'ativo' ? 'good' : combat.status === 'pausado' ? 'warn' : '';
    return `<div class="sheet-top">
      <div class="sheet-id"><div style="width:56px;height:56px;border-radius:14px;background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 35%,var(--panel)),var(--panel));border:1px solid var(--line);display:grid;place-items:center;font-size:24px">⚔</div>
        <div><div class="row wrap" style="gap:8px"><h1>${esc(combat.name)}</h1><span class="badge ${statusBadge}">${esc(combat.status)}</span></div>
        <div class="sub"><a href="#/c/${combat.campaignId}/combate" style="color:var(--accent)">${esc(camp.campaign.name)}</a> · rodada ${combat.round} · turno ${combat.turn + 1} de ${combat.participants.length}</div></div>
      </div>
      <div class="sheet-actions">
        <a class="btn ghost" href="#/c/${combat.campaignId}/combate">← Combates</a>
        ${isGM ? `<button class="btn ${combat.status === 'ativo' ? 'primary' : 'ghost'}" style="white-space:nowrap" data-act="combat-next">Próximo turno →</button>` : ''}
        ${isGM ? `<button class="icon-btn" style="width:36px;height:36px;border:1px solid var(--line)" data-act="combat-menu">⋯</button>` : ''}
      </div>
    </div>
    ${active && combat.status !== 'finalizado' ? `<div class="turn-banner"><div class="c-init" style="width:42px;height:42px;border-radius:10px;background:var(--accent);color:#fff;display:grid;place-items:center;font-family:var(--display);font-size:18px">${active.initiative}</div><div><div class="tb-label">Turno atual</div><div class="tb-name">${esc(active.name)}</div></div><div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap">${(active.conditions || []).map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div></div>` : ''}
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 320px;align-items:start">
      <div>
        <div class="combat-head"><span class="round-pill">Rodada <b>${combat.round}</b></span><span class="xs muted-2">${isGM ? 'Você controla o turno e as condições.' : 'Acompanhe o combate em tempo real.'}</span></div>
        ${combat.participants.map((p, i) => `<div class="combatant ${i === combat.turn && combat.status === 'ativo' ? 'active' : ''} ${p.hp <= 0 ? 'down' : ''}" style="--accent:${esc(camp.campaign.theme.accent || '#7c5cff')}">
          <div class="c-init">${p.initiative}</div>
          <div class="c-main">
            <div class="c-name">${esc(p.name)} ${p.kind === 'npc' ? '<span class="badge" style="font-size:8px">NPC</span>' : ''} ${i === combat.turn && combat.status === 'ativo' ? '<span class="badge accent" style="font-size:8px">turno</span>' : ''}</div>
            <div class="c-bars">
              <div style="flex:1"><div class="stat-line" style="font-size:9.5px"><span>PV</span><span>${p.hp}/${p.hpMax}</span></div>${ui.bar(p.hp, p.hpMax, 'hp', 'sm')}</div>
              ${p.energyMax ? `<div style="flex:1"><div class="stat-line" style="font-size:9.5px"><span>EN</span><span>${p.energy}/${p.energyMax}</span></div>${ui.bar(p.energy, p.energyMax, 'energy', 'sm')}</div>` : ''}
            </div>
            ${(p.conditions || []).length ? `<div class="c-cond">${p.conditions.map((c) => `<span class="chip">${esc(c)} <b data-act="combat-remove-cond" data-pid="${p.id}" data-cond="${esc(c)}" style="cursor:pointer;color:var(--bad)">×</b></span>`).join('')}</div>` : ''}
          </div>
          <div class="c-actions">
            ${isGM ? `<button class="btn sm ghost" data-act="combat-damage" data-id="${p.id}">Dano</button><button class="btn sm ghost" data-act="combat-heal" data-id="${p.id}">Cura</button><button class="icon-btn" style="width:26px;height:26px" data-act="combat-participant-menu" data-id="${p.id}">⋯</button>` : ''}
          </div>
        </div>`).join('')}
      </div>
      <aside class="side-stack">
        <div class="card">
          <div class="panel-title"><h3>Registro do combate</h3><span class="tiny">${(combat.log || []).length}</span></div>
          <div class="combat-log">${(combat.log || []).map((l) => `<div class="cl"><time>${esc(U.date(l.at, true).split(' ').slice(-1)[0] || '')}</time><span>${esc(l.text)}</span></div>`).join('')}</div>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Ordem de iniciativa</h3></div>
          <div class="col" style="gap:4px">${combat.participants.map((p, i) => `<div class="between" style="font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--line)"><span class="truncate" style="color:${i === combat.turn ? 'var(--text)' : 'var(--muted)'}">${i + 1}. ${esc(p.name)}</span><b>${p.initiative}</b></div>`).join('')}</div>
        </div>
      </aside>
    </div>`;
  };

  C.act('combat-next', async () => {
    const c = C.combatCtx;
    await API.combatAction(c.combat.id, 'next');
    C.render();
  });
  C.act('combat-menu', (el) => {
    const c = C.combatCtx;
    const items = [
      { head: { title: c.combat.name, sub: 'Rodada ' + c.combat.round } },
      c.combat.status === 'ativo' && { label: 'Pausar combate', icon: '‖', onClick: () => API.combatAction(c.combat.id, 'pause').then(C.render) },
      c.combat.status === 'pausado' && { label: 'Retomar combate', icon: '▶', onClick: () => API.combatAction(c.combat.id, 'resume').then(C.render) },
      { label: 'Registrar nota no log', icon: '✎', onClick: async () => {
        const text = await ui.prompt({ title: 'Nota no combate', label: 'O que aconteceu?' });
        if (text) { await API.combatAction(c.combat.id, 'addConditionNote', { text }); C.render(); }
      } },
      { label: 'Finalizar combate', icon: '■', onClick: async () => {
        if (await ui.confirm({ title: 'Finalizar combate?', message: 'O histórico permanece salvo e os participantes podem ser reutilizados.', confirmText: 'Finalizar' })) {
          await API.combatAction(c.combat.id, 'finish'); C.render();
        }
      } },
      { sep: true },
      { label: 'Excluir combate', icon: '✕', danger: true, onClick: async () => {
        if (await ui.confirm({ title: 'Excluir combate?', message: 'O registro deste encontro será apagado.', confirmText: 'Excluir', danger: true })) {
          await API.deleteCombat(c.combat.id); location.hash = '#/c/' + c.combat.campaignId + '/combate'; C.render();
        }
      } }
    ].filter(Boolean);
    ui.menu(el, items);
  });
  C.act('combat-damage', async (el) => {
    const c = C.combatCtx;
    const v = await ui.prompt({ title: 'Aplicar dano', label: 'Quantidade de dano', type: 'number', submitText: 'Aplicar dano' });
    if (v == null) return;
    await API.combatAction(c.combat.id, 'damage', { participantId: el.dataset.id, amount: U.int(v, 0) });
    C.render();
  });
  C.act('combat-heal', async (el) => {
    const c = C.combatCtx;
    const v = await ui.prompt({ title: 'Aplicar cura', label: 'Quantidade de cura', type: 'number', submitText: 'Curar' });
    if (v == null) return;
    await API.combatAction(c.combat.id, 'heal', { participantId: el.dataset.id, amount: U.int(v, 0) });
    C.render();
  });
  C.act('combat-participant-menu', (el) => {
    const c = C.combatCtx;
    const p = c.combat.participants.find((x) => x.id === el.dataset.id);
    if (!p) return;
    ui.menu(el, [
      { head: { title: p.name, sub: p.hp + '/' + p.hpMax + ' PV' } },
      { label: 'Adicionar condição', icon: '◎', onClick: async () => {
        const cond = await ui.prompt({ title: 'Nova condição', label: 'Ex.: Atordoado, Sangrando, Caído' });
        if (cond) { await API.combatAction(c.combat.id, 'condition', { participantId: p.id, condition: cond }); C.render(); }
      } },
      { label: 'Ajustar energia', icon: '⚡', onClick: async () => {
        const v = await ui.prompt({ title: 'Ajustar energia', label: 'Valor (negativo gasta)', value: 0, type: 'number' });
        if (v == null) return;
        await API.combatAction(c.combat.id, 'energy', { participantId: p.id, amount: U.int(v, 0) }); C.render();
      } },
      { label: 'Ver ficha', icon: '☗', onClick: () => { if (p.kind === 'sheet') location.hash = '#/s/' + p.refId; } }
    ]);
  });
  C.act('combat-remove-cond', async (el) => {
    const c = C.combatCtx;
    await API.combatAction(c.combat.id, 'removeCondition', { participantId: el.dataset.pid, condition: el.dataset.cond });
    C.render();
  });

  /* campos personalizados na ficha */
  C.act('save-custom', async (el) => {
    const c = C.sheetCtx;
    if (!c || !c.canEdit) return;
    const custom = Object.assign({}, c.sheet.custom || {});
    document.querySelectorAll('[data-custom]').forEach((input) => { custom[input.dataset.custom] = input.value; });
    await API.updateSheet(c.sheet.id, { custom });
    ui.toast('Campos personalizados salvos.', 'good');
  });
})();
