/* =========================================================
   CRÔNICAS · Views principais
   Painel, campanhas, personagens, mesa de dados e perfil.
   ========================================================= */
(function () {
  'use strict';
  const C = window.Cronicas;
  const U = C.util, ui = C.ui, esc = U.esc, API = C.api;
  C.views = C.views || {};
  C.rollCache = {};

  function cacheRolls(list) {
    (list || []).forEach((r) => { C.rollCache[r.id] = r; });
    return list;
  }
  C.cacheRolls = cacheRolls;

  function emptyState(opts) {
    return `<div class="empty"><div class="glyph">${opts.icon || '✦'}</div><h3>${esc(opts.title)}</h3><p>${esc(opts.text || '')}</p>${opts.action || ''}</div>`;
  }

  function campaignCard(c) {
    const isGM = c.role === 'mestre';
    return `<article class="camp-card" data-act="open-campaign" data-id="${c.id}" role="button" tabindex="0">
      <div class="camp-cover">
        ${ui.cover(c)}
        <div class="cover-top">
          <span class="badge ${isGM ? 'gold' : 'accent'}">${isGM ? '✦ Mestre' : 'Jogador'}</span>
          <div class="cover-actions">
            <button class="icon-btn" data-act="campaign-menu" data-id="${c.id}" title="Opções" aria-label="Opções da campanha">⋯</button>
          </div>
        </div>
        <div class="cover-role">
          <span class="univ">${esc(c.universe || 'Universo Original')}</span>
          ${c.memberStatus === 'pendente' ? '<span class="badge warn">Aguardando</span>' : ''}
        </div>
      </div>
      <div class="camp-body">
        <h3 class="truncate">${esc(c.name)}</h3>
        <p class="desc">${esc(c.description || 'Uma nova crônica aguardando seus heróis.')}</p>
        <div class="camp-foot">
          <div class="meta"><span>◈ ${(c.attributes || []).length} atributos</span><span>☗ até ${c.maxPlayers}</span></div>
          <span class="xs muted-2">${U.ago(c.updatedAt)}</span>
        </div>
      </div>
    </article>`;
  }
  C.campaignCard = campaignCard;

  function rollRow(r, compact) {
    return `<div class="roll-row" data-act="show-roll" data-id="${r.id}" role="button" tabindex="0">
      ${ui.avatar({ name: r.sheetName || r.userName, avatar: '' }, 'xs')}
      <div style="min-width:0">
        <div class="truncate" style="font-size:11.5px;font-weight:600">${esc(r.title || 'Rolagem')}</div>
        <div class="rf truncate">${esc(r.formula)}</div>
      </div>
      ${r.visibility === 'secreta' ? '<span class="badge" title="Rolagem secreta">✦</span>' : ''}
      <span class="rt">${r.total}</span>
    </div>`;
  }
  C.rollRow = rollRow;

  /* =====================================================
     PAINEL
     ===================================================== */
  C.views.dashboard = async function () {
    const user = API.currentUser();
    const [camps, chars, stats] = await Promise.all([API.listCampaigns(), API.listCharacters(), API.stats()]);
    const active = camps.filter((c) => c.memberStatus === 'ativo');
    const recent = [];
    for (const c of active.slice(0, 4)) {
      try { const rs = await API.listRolls(c.id, 4); rs.forEach((r) => recent.push(r)); } catch (e) {}
    }
    recent.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    cacheRolls(recent);
    const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

    return `<div class="page-head">
      <div class="hello">
        ${ui.avatar(user, 'lg')}
        <div>
          <div class="eyebrow">${esc(today)}</div>
          <h1>Olá, ${esc(user.name.split(' ')[0])}.</h1>
          <p>${active.length ? `Você tem ${active.length} campanha${active.length > 1 ? 's' : ''} em andamento.` : 'Sua primeira crônica começa agora.'}</p>
        </div>
      </div>
      <div class="row wrap page-actions">
        <button class="btn ghost" data-act="join-campaign">Entrar com código</button>
        <button class="btn primary" data-act="new-campaign">✦ Nova campanha</button>
      </div>
    </div>

    <div class="quick-grid">
      <button class="quick" data-act="new-campaign"><span class="q-ico">◈</span><div><strong>Nova campanha</strong><small>Escolha um universo</small></div></button>
      <button class="quick" data-act="new-character"><span class="q-ico">☗</span><div><strong>Novo personagem</strong><small>${stats.characters} criado${stats.characters === 1 ? '' : 's'}</small></div></button>
      <a class="quick" href="#/dice"><span class="q-ico">⬢</span><div><strong>Mesa de dados</strong><small>${stats.rolls} rolagem${stats.rolls === 1 ? '' : 's'}</small></div></a>
      <a class="quick" href="#/profile"><span class="q-ico">◉</span><div><strong>Meu perfil</strong><small>Conta e dados</small></div></a>
    </div>

    <div class="section-head">
      <div><h2>Suas campanhas</h2><div class="sub">Cada universo com suas próprias regras e fichas.</div></div>
      <a class="btn sm ghost" href="#/campaigns">Ver todas</a>
    </div>
    ${active.length ? `<div class="camp-grid">${active.slice(0, 6).map(campaignCard).join('')}</div>` : emptyState({
      icon: '◈', title: 'Nenhuma campanha por aqui', text: 'Crie seu universo ou entre na campanha de um amigo com o código de convite.',
      action: '<button class="btn primary" data-act="new-campaign">Criar minha primeira campanha</button>'
    })}

    <div class="grid two" style="margin-top:26px">
      <div class="card">
        <div class="panel-title"><h3>Seus personagens</h3><button class="mini-plus" data-act="new-character" title="Novo personagem">+</button></div>
        ${chars.length ? chars.slice(0, 5).map((ch) => `<div class="char-row" data-act="character-menu" data-id="${ch.id}" role="button" tabindex="0">
          ${ui.avatar(ch, 'sm')}
          <div class="grow"><div class="cr-name truncate">${esc(ch.name)}</div><div class="cr-sub truncate">${esc([ch.race, ch.klass].filter(Boolean).join(' · ') || 'Sem classe definida')}</div></div>
          <span class="badge">${ch.sheetCount} ficha${ch.sheetCount === 1 ? '' : 's'}</span>
        </div>`).join('') : `<p class="muted sm" style="margin:4px 0 10px">Você ainda não criou personagens.</p><button class="btn sm" data-act="new-character">Criar personagem</button>`}
      </div>
      <div class="card">
        <div class="panel-title"><h3>Últimas rolagens</h3><a class="tiny" href="#/dice">Mesa de dados →</a></div>
        ${recent.length ? recent.slice(0, 6).map((r) => rollRow(r)).join('') : `<p class="muted sm" style="margin:4px 0">Nenhuma rolagem registrada. Abra a mesa de dados e teste sua sorte.</p><a class="btn sm" href="#/dice">Abrir mesa</a>`}
      </div>
    </div>

    <div class="section-head"><div><h2>Como funciona</h2><div class="sub">Três passos para colocar a mesa de pé.</div></div></div>
    <div class="grid three">
      <div class="card flat"><span class="badge accent">01</span><h3 style="margin:9px 0 5px;font-size:14px">Crie a campanha</h3><p class="muted sm" style="margin:0">Defina universo, capa, atributos, perícias e regras próprias.</p></div>
      <div class="card flat"><span class="badge accent">02</span><h3 style="margin:9px 0 5px;font-size:14px">Convide a mesa</h3><p class="muted sm" style="margin:0">Compartilhe o código. O mestre aprova cada participante e ficha.</p></div>
      <div class="card flat"><span class="badge accent">03</span><h3 style="margin:9px 0 5px;font-size:14px">Jogue</h3><p class="muted sm" style="margin:0">Role dados, use habilidades, controle energia e acompanhe o combate.</p></div>
    </div>`;
  };

  /* =====================================================
     CAMPANHAS (lista)
     ===================================================== */
  C.views.campaigns = async function () {
    const camps = await API.listCampaigns();
    return `<div class="page-head">
      <div><div class="eyebrow">Seus universos</div><h1>Campanhas</h1><p>${camps.length} campanha${camps.length === 1 ? '' : 's'} no seu registro.</p></div>
      <div class="row wrap page-actions"><button class="btn ghost" data-act="join-campaign">Entrar com código</button><button class="btn primary" data-act="new-campaign">✦ Nova campanha</button></div>
    </div>
    ${camps.length ? `<div class="camp-grid">${camps.map(campaignCard).join('')}</div>` : emptyState({
      icon: '◈', title: 'Nenhuma campanha ainda', text: 'Crie um universo do zero ou peça o código de convite ao seu mestre.',
      action: '<div class="row" style="justify-content:center"><button class="btn ghost" data-act="join-campaign">Tenho um código</button><button class="btn primary" data-act="new-campaign">Criar campanha</button></div>'
    })}`;
  };

  /* =====================================================
     PERSONAGENS
     ===================================================== */
  C.views.characters = async function () {
    const chars = await API.listCharacters();
    return `<div class="page-head">
      <div><div class="eyebrow">Reutilizáveis</div><h1>Personagens</h1><p>Um personagem, várias fichas — uma por campanha.</p></div>
      <button class="btn primary" data-act="new-character">✦ Novo personagem</button>
    </div>
    ${chars.length ? `<div class="sheet-grid">${chars.map((ch) => `<article class="card" data-act="character-menu" data-id="${ch.id}" style="cursor:pointer">
      <div class="row" style="gap:12px;align-items:flex-start">
        ${ui.avatar(ch, 'lg')}
        <div class="grow" style="min-width:0">
          <h3 class="truncate" style="font-family:var(--display);font-size:15px">${esc(ch.name)}</h3>
          <div class="xs muted" style="margin-top:3px">${esc([ch.race, ch.klass].filter(Boolean).join(' · ') || 'Sem classe')}</div>
          <div class="xs muted-2" style="margin-top:2px">Nível ${ch.level || 1}${ch.origin ? ' · ' + esc(ch.origin) : ''}</div>
        </div>
      </div>
      ${ch.personality ? `<p class="sm muted" style="margin:10px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(ch.personality)}</p>` : ''}
      <div class="camp-foot" style="margin-top:11px"><span class="badge">${ch.sheetCount} ficha${ch.sheetCount === 1 ? '' : 's'}</span><span class="xs muted-2">${U.date(ch.createdAt)}</span></div>
    </article>`).join('')}</div>` : emptyState({
      icon: '☗', title: 'Nenhum personagem criado', text: 'Crie um personagem original e leve-o para quantas campanhas quiser. Cada campanha terá uma ficha independente.',
      action: '<button class="btn primary" data-act="new-character">Criar personagem</button>'
    })}`;
  };

  /* =====================================================
     MESA DE DADOS
     ===================================================== */
  C.views.dice = async function (params) {
    const camps = await API.listCampaigns();
    const active = camps.filter((c) => c.memberStatus === 'ativo');
    const mode = (C.uiState && C.uiState.diceMode) || 'op';
    if (!active.length) {
      return `<div class="page-head"><div><div class="eyebrow">Rolagens</div><h1>Mesa de dados</h1><p>Role dados mesmo sem campanha — fórmulas livres, sem histórico.</p></div></div>
        <div class="dice-layout" style="grid-template-columns:minmax(0,1fr)">
          <div class="dice-stage">
            <div class="between"><span class="uppercase">Rolagem livre</span><span class="badge">D4 · D100</span></div>
            <div class="dice-picker">${[4, 6, 8, 10, 12, 20, 100, 7, 15, 30, 40].map((s) => `<button class="die-btn" data-act="insert-die" data-die="d${s}">d${s}</button>`).join('')}</div>
            <label class="field"><span>Fórmula</span><input class="input mono" id="formula-input" placeholder="ex.: 2d20 + 3" value="1d20"></label>
            <button class="btn primary block lg" data-act="do-roll" data-camp="" data-mode="formula">Rolar dados</button>
            <p class="xs muted-2 center" style="margin:12px 0 0">Crie uma campanha para salvar histórico e usar atributos da ficha.</p>
          </div>
        </div>`;
    }

    let camp = active.find((c) => c.id === params[0]) || active[0];
    const sheets = await API.listSheets(camp.id);
    let sheet = sheets.find((s) => s.id === params[1]) || sheets[0] || null;
    const rolls = await API.listRolls(camp.id, 60);
    cacheRolls(rolls);
    const comp = sheet ? C.computeSheet(sheet, camp) : null;
    const attrs = camp.attributes || [];
    const selAttr = (C.uiState && C.uiState.diceAttr) || (attrs[0] && attrs[0].key) || '';
    const selSkill = (C.uiState && C.uiState.diceSkill) || '';
    const advantage = (C.uiState && C.uiState.diceAdv) || 'none';
    const skillOpts = ['<option value="">Sem perícia (+0)</option>'].concat(
      (camp.skills || []).map((s) => `<option value="${esc(s.key)}" ${selSkill === s.key ? 'selected' : ''}>${esc(s.name)} (${esc(ui.attrName(camp, s.attr))})</option>`)
    ).join('');
    const attrChips = attrs.map((a) => `<option value="${esc(a.key)}" ${selAttr === a.key ? 'selected' : ''}>${esc(a.name)}${comp ? ' · ' + comp.attrs[a.key].total : ''}</option>`).join('');

    return `<div class="page-head">
      <div><div class="eyebrow">Rolagens</div><h1>Mesa de dados</h1><p>Fórmulas seguras, vantagem, críticos e histórico por campanha.</p></div>
      <div class="row wrap">
        <select class="select sm" data-change="dice-camp" style="width:auto">${active.map((c) => `<option value="${c.id}" ${c.id === camp.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <select class="select sm" data-change="dice-sheet" data-camp="${camp.id}" style="width:auto">
          ${sheets.length ? sheets.map((s) => `<option value="${s.id}" ${sheet && s.id === sheet.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('') : '<option value="">Sem fichas aprovadas</option>'}
        </select>
      </div>
    </div>
    <div class="dice-layout">
      <div class="dice-stage">
        <div class="between" style="position:relative;z-index:2">
          <span class="uppercase">Modo de rolagem</span>
          <div class="mode-switch">
            <button class="${mode === 'op' ? 'on' : ''}" data-act="dice-mode" data-mode="op">Por atributo</button>
            <button class="${mode === 'formula' ? 'on' : ''}" data-act="dice-mode" data-mode="formula">Aditivo / fórmula</button>
          </div>
        </div>

        <div style="position:relative;z-index:2;margin-top:16px">
          ${mode === 'op' ? `
            <div class="grid two">
              <label class="field"><span>Atributo (quantidade de d20)</span><select class="select" id="op-attr">${attrChips}</select></label>
              <label class="field"><span>Perícia (bônus fixo)</span><select class="select" id="op-skill">${skillOpts}</select></label>
            </div>
            <div class="grid two">
              <label class="field"><span>Vantagem</span><select class="select" id="op-adv">
                <option value="none" ${advantage === 'none' ? 'selected' : ''}>Normal</option>
                <option value="vantagem" ${advantage === 'vantagem' ? 'selected' : ''}>Vantagem (melhor d20)</option>
                <option value="desvantagem" ${advantage === 'desvantagem' ? 'selected' : ''}>Desvantagem (pior d20)</option>
              </select></label>
              <label class="field"><span>Visibilidade</span><select class="select" id="roll-vis"><option value="publica">Pública</option><option value="secreta">Secreta (mestre)</option></select></label>
            </div>
            <div class="formula-preview"><span class="muted">Prévia:</span> <b id="op-preview">${comp ? Math.max(0, Math.round((comp.attrs[selAttr] || {}).total || 0)) : 0}d20 (maior)</b> <span class="muted">+ bônus da perícia</span></div>
          ` : `
            <label class="field"><span>Fórmula</span><input class="input mono" id="formula-input" value="1d20 + ${selAttr ? '@' + selAttr : '0'}" placeholder="ex.: 1d20 + @FOR + 2"></label>
            <div class="dice-picker">${[4, 6, 8, 10, 12, 20, 100, 7, 15, 30, 40].map((s) => `<button class="die-btn" data-act="insert-die" data-die="d${s}">d${s}</button>`).join('')}</div>
            <div class="row wrap" style="margin-bottom:12px">${attrs.map((a) => `<button class="chip" data-act="insert-var" data-var="@${esc(a.key)}">@${esc(a.key)} · ${esc(a.name)}</button>`).join('')}</div>
            <div class="grid two">
              <label class="field"><span>Vantagem</span><select class="select" id="op-adv">
                <option value="none" ${advantage === 'none' ? 'selected' : ''}>Normal</option>
                <option value="vantagem" ${advantage === 'vantagem' ? 'selected' : ''}>Vantagem</option>
                <option value="desvantagem" ${advantage === 'desvantagem' ? 'selected' : ''}>Desvantagem</option>
              </select></label>
              <label class="field"><span>Visibilidade</span><select class="select" id="roll-vis"><option value="publica">Pública</option><option value="secreta">Secreta (mestre)</option></select></label>
            </div>
          `}

          <button class="btn primary block lg" data-act="do-roll" data-camp="${camp.id}" data-sheet="${sheet ? sheet.id : ''}" data-mode="${mode}">⬢ Rolar dados</button>
          ${!sheet ? '<p class="xs muted-2 center" style="margin:10px 0 0">Nenhuma ficha aprovada nesta campanha. Crie uma ficha para usar atributos.</p>' : ''}
        </div>

        <div id="dice-result" style="margin-top:10px"></div>
      </div>

      <aside class="card">
        <div class="panel-title"><h3>Histórico</h3><span class="tiny">${rolls.length} rolagens</span></div>
        <div class="history-list" id="roll-history">
          ${rolls.length ? rolls.map((r) => `<div class="hist-item" data-act="show-roll" data-id="${r.id}" style="cursor:pointer">
            <div class="hist-top"><span class="who">${esc(r.sheetName || r.userName)}</span>${r.visibility === 'secreta' ? '<span class="badge">✦</span>' : ''}<span class="when">${U.ago(r.createdAt)}</span></div>
            <div class="between"><div class="hist-formula">${esc(r.formula)}</div><div class="hist-val" style="color:${r.crit ? 'var(--gold)' : r.fumble ? 'var(--bad)' : 'var(--text)'}">${r.total}</div></div>
          </div>`).join('') : '<p class="muted sm" style="margin:0">Nenhuma rolagem ainda. A sorte aguarda.</p>'}
        </div>
      </aside>
    </div>`;
  };

  /* =====================================================
     PERFIL
     ===================================================== */
  C.views.profile = async function () {
    const user = API.currentUser();
    const [stats, camps, chars] = await Promise.all([API.stats(), API.listCampaigns(), API.listCharacters()]);
    const gmCount = camps.filter((c) => c.role === 'mestre').length;
    return `<div class="page-head"><div><div class="eyebrow">Conta</div><h1>Perfil</h1><p>Identidade, preferências e dados salvos.</p></div></div>
      <div class="card profile-card">
        ${ui.avatar(user, 'xl')}
        <div class="p-meta">
          <h1>${esc(user.name)}</h1>
          <div class="sm muted">${esc(user.email)} · desde ${U.date(user.createdAt)}</div>
          <p class="p-desc">${esc(user.bio || 'Sem descrição. Conte um pouco sobre você e seus universos.')}</p>
          <div class="profile-stats">
            <div class="ps"><b>${stats.campaigns}</b><span>Campanhas</span></div>
            <div class="ps"><b>${stats.characters}</b><span>Personagens</span></div>
            <div class="ps"><b>${stats.sheets}</b><span>Fichas</span></div>
            <div class="ps"><b>${gmCount}</b><span>Como mestre</span></div>
          </div>
        </div>
        <div class="col" style="min-width:180px">
          <button class="btn primary" data-act="edit-profile">Editar perfil</button>
          <button class="btn ghost" data-act="toggle-theme">Alternar tema</button>
          <button class="btn ghost" data-act="logout">Sair da conta</button>
        </div>
      </div>

      <div class="grid two" style="margin-top:18px">
        <div class="card">
          <div class="panel-title"><h3>Preferências</h3></div>
          <div class="perm-row"><div><strong>Tema da interface</strong><small>Claro ou escuro, por dispositivo.</small></div><button class="btn sm" data-act="toggle-theme">Alternar</button></div>
          <div class="perm-row"><div><strong>Notificações</strong><small>Aprovações, convites e fichas.</small></div><button class="btn sm" data-act="toggle-notifs">Abrir</button></div>
          <div class="perm-row"><div><strong>Exportar meus dados</strong><small>Backup em JSON de campanhas e fichas.</small></div><button class="btn sm" data-act="export-data">Exportar</button></div>
          <div class="perm-row"><div><strong>Sair da conta</strong><small>Os dados permanecem salvos neste dispositivo.</small></div><button class="btn sm danger" data-act="logout">Sair</button></div>
        </div>
        <div class="card">
          <div class="panel-title"><h3>Seus personagens</h3><span class="tiny">${chars.length}</span></div>
          ${chars.length ? chars.slice(0, 4).map((ch) => `<div class="char-row" data-act="character-menu" data-id="${ch.id}"><div class="grow"><div class="cr-name">${esc(ch.name)}</div><div class="cr-sub">${ch.sheetCount} ficha${ch.sheetCount === 1 ? '' : 's'} · ${esc(ch.klass || 'sem classe')}</div></div><span class="badge">Nv ${ch.level || 1}</span></div>`).join('') : '<p class="muted sm">Nenhum personagem.</p>'}
          <button class="btn sm mt-s" data-act="new-character">Novo personagem</button>
        </div>
      </div>

      <div class="card flat" style="margin-top:18px">
        <div class="panel-title"><h3>Sobre esta instalação</h3></div>
        <p class="sm muted" style="margin:0;line-height:1.7">Crônicas roda com banco local persistente neste navegador. Para uso em equipe, conecte o Supabase descrito no README: as migrações criam tabelas, políticas de acesso por campanha e funções de permissão. As chaves privadas nunca vão para o frontend.</p>
      </div>`;
  };

  /* =====================================================
     MODAIS E AÇÕES
     ===================================================== */
  C.act('open-campaign', (el) => { location.hash = '#/c/' + el.dataset.id; });
  C.act('show-roll', (el) => { const r = C.rollCache[el.dataset.id]; if (r) ui.showRoll(r); });

  C.act('campaign-menu', (el, e) => {
    e.stopPropagation();
    const c = C.state.campaigns.find((x) => x.id === el.dataset.id);
    if (!c) return;
    const isGM = c.role === 'mestre';
    ui.menu(el, [
      { head: { title: c.name, sub: c.universe || 'Campanha' } },
      { label: 'Abrir campanha', icon: '◈', onClick: () => (location.hash = '#/c/' + c.id) },
      isGM && { label: 'Painel do mestre', icon: '✦', onClick: () => (location.hash = '#/c/' + c.id + '/mestre') },
      isGM && { label: 'Configurações', icon: '⚙', onClick: () => (location.hash = '#/c/' + c.id + '/config') },
      { label: 'Copiar código de convite', icon: '⧉', onClick: () => U.copy(c.inviteCode).then(() => ui.toast('Código ' + c.inviteCode + ' copiado.', 'good')) },
      { sep: true },
      isGM ? { label: 'Excluir campanha', icon: '✕', danger: true, onClick: async () => {
        if (await ui.confirm({ title: 'Excluir campanha?', message: 'Isso remove fichas, rolagens, combates e membros de "' + c.name + '". Não é possível desfazer.', confirmText: 'Excluir definitivamente', danger: true })) {
          await API.deleteCampaign(c.id); ui.toast('Campanha excluída.', 'good'); location.hash = '#/campaigns'; C.render();
        }
      } } : null
    ].filter(Boolean));
  });

  C.act('join-campaign', () => {
    ui.formModal({
      title: 'Entrar em uma campanha', subtitle: 'Use o código de 6 caracteres compartilhado pelo mestre.',
      submitText: 'Pedir entrada',
      body: `<label class="field"><span>Código de convite</span><input class="input mono" name="code" required maxlength="6" placeholder="ABC123" style="text-transform:uppercase;letter-spacing:.25em;font-size:18px;text-align:center" autocomplete="off"></label>
        <p class="form-hint">O mestre precisa aprovar sua entrada antes de você acessar as fichas.</p>`,
      onSubmit: async (d) => {
        const camp = await API.joinByCode(d.code);
        ui.toast('Pedido enviado para "' + camp.name + '". Aguarde a aprovação do mestre.', 'good', 'Convite enviado');
        C.render();
      }
    });
  });

  C.act('new-character', () => {
    ui.formModal({
      title: 'Novo personagem', subtitle: 'O mesmo personagem pode ter fichas diferentes em cada campanha.',
      size: '', submitText: 'Criar personagem',
      body: `<div class="grid two">
          <label class="field"><span>Nome *</span><input class="input" name="name" required maxlength="60" placeholder="Ex.: Kael Draven"></label>
          <label class="field"><span>URL da foto</span><input class="input" name="avatar" placeholder="https://..."></label>
        </div>
        <div class="grid three">
          <label class="field"><span>Idade</span><input class="input" name="age" placeholder="24"></label>
          <label class="field"><span>Raça / espécie</span><input class="input" name="race" placeholder="Meio-elfo"></label>
          <label class="field"><span>Classe</span><input class="input" name="klass" placeholder="Cavaleiro"></label>
        </div>
        <div class="grid two">
          <label class="field"><span>Origem</span><input class="input" name="origin" placeholder="Órfão de Vharen"></label>
          <label class="field"><span>Nível inicial</span><input class="input" type="number" name="level" min="1" max="99" value="1"></label>
        </div>
        <label class="field"><span>Personalidade</span><textarea class="textarea" name="personality" placeholder="Como ele age, fala e pensa..."></textarea></label>
        <label class="field"><span>História</span><textarea class="textarea" name="story" placeholder="De onde veio? O que busca?"></textarea></label>`,
      onSubmit: async (d) => {
        await API.createCharacter(d);
        ui.toast('Personagem criado.', 'good');
        C.render();
      }
    });
  });

  C.act('character-menu', (el) => {
    const id = el.dataset.id;
    API.listCharacters().then((chars) => {
      const ch = chars.find((x) => x.id === id);
      if (!ch) return;
      ui.menu(el, [
        { head: { title: ch.name, sub: (ch.klass || 'Personagem') + ' · Nv ' + (ch.level || 1) } },
        { label: 'Editar personagem', icon: '✎', onClick: () => editCharacter(ch) },
        { label: 'Ver fichas nas campanhas', icon: '☗', onClick: () => { location.hash = '#/characters'; } },
        { sep: true },
        { label: 'Excluir personagem', icon: '✕', danger: true, onClick: async () => {
          if (await ui.confirm({ title: 'Excluir personagem?', message: 'As fichas deste personagem em todas as campanhas também serão removidas.', confirmText: 'Excluir', danger: true })) {
            await API.deleteCharacter(id); ui.toast('Personagem removido.', 'good'); C.render();
          }
        } }
      ]);
    }).catch(ui.error);
  });

  async function editCharacter(ch) {
    ui.formModal({
      title: 'Editar personagem', submitText: 'Salvar alterações',
      body: `<div class="grid two">
          <label class="field"><span>Nome *</span><input class="input" name="name" required value="${esc(ch.name)}"></label>
          <label class="field"><span>URL da foto</span><input class="input" name="avatar" value="${esc(ch.avatar || '')}"></label>
        </div>
        <div class="grid three">
          <label class="field"><span>Idade</span><input class="input" name="age" value="${esc(ch.age || '')}"></label>
          <label class="field"><span>Raça</span><input class="input" name="race" value="${esc(ch.race || '')}"></label>
          <label class="field"><span>Classe</span><input class="input" name="klass" value="${esc(ch.klass || '')}"></label>
        </div>
        <div class="grid two">
          <label class="field"><span>Origem</span><input class="input" name="origin" value="${esc(ch.origin || '')}"></label>
          <label class="field"><span>Nível</span><input class="input" type="number" name="level" min="1" max="99" value="${ch.level || 1}"></label>
        </div>
        <label class="field"><span>Personalidade</span><textarea class="textarea" name="personality">${esc(ch.personality || '')}</textarea></label>
        <label class="field"><span>História</span><textarea class="textarea" name="story">${esc(ch.story || '')}</textarea></label>`,
      onSubmit: async (d) => { await API.updateCharacter(ch.id, d); ui.toast('Personagem atualizado.', 'good'); C.render(); }
    });
  }

  C.act('edit-profile', () => {
    const u = API.currentUser();
    ui.formModal({
      title: 'Editar perfil', submitText: 'Salvar',
      body: `<label class="field"><span>Nome</span><input class="input" name="name" required value="${esc(u.name)}"></label>
        <label class="field"><span>E-mail</span><input class="input" type="email" name="email" required value="${esc(u.email)}"></label>
        <label class="field"><span>URL da foto</span><input class="input" name="avatar" value="${esc(u.avatar || '')}" placeholder="https://..."></label>
        <label class="field"><span>Descrição</span><textarea class="textarea" name="bio" maxlength="500">${esc(u.bio || '')}</textarea></label>`,
      onSubmit: async (d) => { await API.updateProfile(d); ui.toast('Perfil atualizado.', 'good'); C.render(); }
    });
  });

  C.act('logout', async () => {
    if (!(await ui.confirm({ title: 'Sair da conta?', message: 'Seus dados permanecem salvos neste dispositivo.', confirmText: 'Sair' }))) return;
    await API.logout();
    C.render();
  });

  C.act('export-data', async () => {
    try {
      const data = await API.exportAll();
      U.download('cronicas-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(data, null, 2), 'application/json');
      ui.toast('Backup gerado com suas campanhas e fichas.', 'good');
    } catch (e) { ui.error(e); }
  });

  /* ---------- tema ---------- */
  C.act('toggle-theme', () => C.toggleTheme());
  C.act('open-sidebar', () => document.body.classList.add('sidebar-open'));
  C.act('close-sidebar', () => document.body.classList.remove('sidebar-open'));

  C.act('user-menu', (el) => {
    const u = API.currentUser();
    if (!u) return;
    ui.menu(el, [
      { head: { title: u.name, sub: u.email } },
      { label: 'Meu perfil', icon: '◉', onClick: () => (location.hash = '#/profile') },
      { label: 'Meus personagens', icon: '☗', onClick: () => (location.hash = '#/characters') },
      { sep: true },
      { label: 'Alternar tema', icon: '☾', onClick: () => C.toggleTheme() },
      { label: 'Exportar dados', icon: '↓', onClick: () => C.actions['export-data']() },
      { label: 'Sair', icon: '⏻', danger: true, onClick: () => C.actions['logout']() }
    ]);
  });

  C.act('toggle-notifs', async (el) => {
    const list = await API.listNotifications();
    await API.markNotificationsRead();
    const dot = document.getElementById('notifDot');
    if (dot) dot.classList.add('hidden');
    ui.menu(el, list.length ? [{ head: { title: 'Notificações', sub: 'Aprovações, convites e fichas' } }].concat(list.map((n) => ({
      label: n.text + ' · ' + U.ago(n.at), icon: n.read ? '·' : '●',
      onClick: () => { if (n.campaignId) location.hash = '#/c/' + n.campaignId; }
    }))) : [{ head: { title: 'Notificações', sub: 'Nada por aqui' } }, { label: 'Tudo em dia.', icon: '✓' }]);
  });

  C.act('quick-roll', () => {
    const m = ui.modal({
      title: 'Rolagem rápida', subtitle: 'Dados livres, sem ficha.',
      body: `<div class="dice-picker" style="justify-content:center">${[4, 6, 8, 10, 12, 20, 100].map((s) => `<button class="die-btn" data-quick="${s}">d${s}</button>`).join('')}</div>
        <div id="quick-out" class="center" style="min-height:70px;display:grid;place-items:center"><span class="muted sm">Toque em um dado.</span></div>`,
      footer: `<button class="btn ghost" data-close>Fechar</button><a class="btn primary" href="#/dice" data-close>Mesa completa</a>`
    });
    m.el.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
      const sides = parseInt(b.dataset.quick, 10);
      const v = C.Roller.rnd(sides);
      m.el.querySelector('#quick-out').innerHTML = `<div><div class="roll-big" style="font-size:56px;margin:0">${v}</div><div class="muted xs uppercase">d${sides}</div></div>`;
    }));
  });

  /* ---------- dados: ações ---------- */
  C.act('dice-mode', (el) => {
    C.uiState = C.uiState || {};
    C.uiState.diceMode = el.dataset.mode;
    C.render();
  });

  C.act('dice-camp', (el) => {
    const cid = el.value;
    C.uiState = C.uiState || {};
    C.uiState.diceAttr = null; C.uiState.diceSkill = null;
    location.hash = '#/dice/' + cid;
  });

  C.act('dice-sheet', (el) => {
    location.hash = '#/dice/' + el.dataset.camp + '/' + el.value;
  });

  C.act('insert-die', (el) => {
    const input = document.getElementById('formula-input');
    if (!input) return;
    const token = el.dataset.die;
    input.value = (input.value.trim() ? input.value.trim() + ' + ' : '') + token;
    input.focus();
  });

  C.act('insert-var', (el) => {
    const input = document.getElementById('formula-input');
    if (!input) return;
    input.value = (input.value.trim() ? input.value.trim() + ' + ' : '') + el.dataset.var;
    input.focus();
  });

  C.act('do-roll', async (el) => {
    const campId = el.dataset.camp;
    const sheetId = el.dataset.sheet;
    const mode = el.dataset.mode;
    const advantage = (document.getElementById('op-adv') || {}).value || 'none';
    const vis = (document.getElementById('roll-vis') || {}).value || 'publica';
    let payload;
    if (mode === 'op') {
      const attr = (document.getElementById('op-attr') || {}).value;
      const skill = (document.getElementById('op-skill') || {}).value;
      if (!sheetId) { ui.toast('Selecione uma ficha para rolar por atributo.', 'warn'); return; }
      payload = { mode: 'op', sheetId, attr, skill, advantage, visibility: vis };
    } else {
      const input = document.getElementById('formula-input');
      const formula = input ? input.value.trim() : '';
      if (!formula) { ui.toast('Informe a fórmula.', 'warn'); return; }
      payload = { mode: 'formula', sheetId: sheetId || null, formula, advantage, visibility: vis };
    }
    el.disabled = true;
    try {
      if (!campId) {
        let result;
        if (payload.mode === 'op') throw new Error('Abra uma campanha para usar este modo.');
        result = C.Roller.evaluate(payload.formula, {}, { advantage });
        await ui.rollFx();
        ui.showRoll(Object.assign({ title: 'Rolagem livre', sheetName: 'Visitante', createdAt: new Date().toISOString() }, result));
        return;
      }
      const roll = await API.roll(campId, payload);
      await ui.rollFx();
      ui.showRoll(roll);
      C.render();
    } catch (e) { ui.error(e); }
    finally { el.disabled = false; }
  });

  /* ---------- campanha: wizard ---------- */
  function openCampaignWizard() {
    const P = C.PRESETS;
    const st = {
      step: 1,
      name: '', universe: 'Fantasia Medieval', coverPreset: 'fantasy', description: '', story: '', maxPlayers: 8,
      attributes: U.clone(P.PRESET_ATTRS), energyName: 'Controle de Energia',
      rules: { diceMode: 'op', hpBase: 20, hpPerCon: 5, hpPerLevel: 5, energyBase: 10, energyPerEnergy: 5, energyPerLevel: 3, defenseBase: 10, moveBase: 9 },
      permissions: { playerEditAttributes: false, playerAddAbilities: true, playerAddItems: true, playerSeeOthers: false, autoApproveSheets: false, playerEditSheet: true },
      accent: '#7c5cff'
    };
    const m = ui.modal({
      title: 'Nova campanha', subtitle: 'Um universo, suas regras, sua mesa.', size: 'wide', autofocus: false,
      body: '<div id="wiz"></div>',
      footer: '<button class="btn ghost" type="button" id="wiz-back">Cancelar</button><span style="flex:1"></span><button class="btn primary" type="button" id="wiz-next">Continuar</button>'
    });
    const wiz = m.el.querySelector('#wiz');
    const back = m.el.querySelector('#wiz-back');
    const next = m.el.querySelector('#wiz-next');

    const stepsBar = () => `<div class="steps">${[['1', 'Identidade'], ['2', 'Sistema'], ['3', 'Regras']].map(([n, l], i) => `<div class="step ${st.step === i + 1 ? 'on' : st.step > i + 1 ? 'done' : ''}"><span class="n">${st.step > i + 1 ? '✓' : n}</span>${l}</div>`).join('')}</div>`;

    function render() {
      if (st.step === 1) {
        wiz.innerHTML = stepsBar() + `
          <label class="field"><span>Nome da campanha *</span><input class="input" id="w-name" value="${esc(st.name)}" placeholder="Ex.: Lendas de Aethermoor" maxlength="70"></label>
          <div class="grid two">
            <label class="field"><span>Universo</span><select class="select" id="w-universe">${P.UNIVERSES.map((u) => `<option ${u.name === st.universe ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
            <label class="field"><span>Limite de participantes</span><input class="input" type="number" id="w-max" min="1" max="30" value="${st.maxPlayers}"></label>
          </div>
          <div class="field"><span>Capa da campanha</span><div class="cover-picker">${P.COVERS.map((c) => `<button type="button" class="cover-opt ${st.coverPreset === c.id ? 'on' : ''}" data-cover="${c.id}" title="${esc(c.name)}"><img src="${c.src}" alt="${esc(c.name)}"></button>`).join('')}</div></div>
          <label class="field"><span>Descrição curta</span><textarea class="textarea" id="w-desc" maxlength="220" placeholder="Uma frase que resume o tom da campanha...">${esc(st.description)}</textarea></label>
          <label class="field"><span>História / premissa</span><textarea class="textarea" id="w-story" placeholder="O que aconteceu, o que está em jogo e por que os heróis importam...">${esc(st.story)}</textarea></label>`;
      } else if (st.step === 2) {
        wiz.innerHTML = stepsBar() + `
          <div class="between" style="margin-bottom:10px"><div><strong style="font-size:13px">Atributos</strong><div class="xs muted-2">Definem os dados e os bônus das perícias.</div></div><button class="btn sm" type="button" id="w-add-attr">+ Atributo</button></div>
          <div class="attr-edit-row" style="font-size:9px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted-2);font-weight:700"><span>Nome</span><span>Sigla</span><span>Inicial</span><span></span></div>
          <div id="w-attrs">${st.attributes.map((a, i) => `<div class="attr-edit-row" data-row="${i}">
            <input class="input sm" data-f="name" value="${esc(a.name)}" placeholder="Nome">
            <input class="input sm mono" data-f="key" value="${esc(a.key)}" maxlength="6" style="text-transform:uppercase">
            <input class="input sm" data-f="initial" type="number" min="0" max="99" value="${a.initial} ">
            <button class="btn sm danger" type="button" data-del-attr="${i}" title="Remover">✕</button>
          </div>`).join('')}</div>
          <div class="divider"></div>
          <label class="field"><span>Como chamar o atributo de energia?</span><input class="input" id="w-energy" value="${esc(st.energyName)}" placeholder="Ki, Mana, Energia Amaldiçoada..." maxlength="40"><div class="form-hint">Pode ser renomeado para Ki, Mana, Chakra, Energia Amaldiçoada ou qualquer outro nome do seu universo.</div></label>
          <div class="card flat" style="padding:12px"><div class="xs muted" style="line-height:1.6">As <b>33 perícias padrão</b> serão criadas automaticamente com graus Destreinado (+0), Treinado (+5), Veterano (+10) e Expert (+15). Você poderá criar, renomear e excluir perícias depois, na aba Configurações da campanha.</div></div>`;
      } else {
        wiz.innerHTML = stepsBar() + `
          <div class="grid three">
            <label class="field"><span>PV base</span><input class="input" type="number" id="r-hp" value="${st.rules.hpBase}"></label>
            <label class="field"><span>PV por CON</span><input class="input" type="number" id="r-hpcon" value="${st.rules.hpPerCon}"></label>
            <label class="field"><span>PV por nível</span><input class="input" type="number" id="r-hplv" value="${st.rules.hpPerLevel}"></label>
          </div>
          <div class="grid three">
            <label class="field"><span>Energia base</span><input class="input" type="number" id="r-en" value="${st.rules.energyBase}"></label>
            <label class="field"><span>Energia por atributo</span><input class="input" type="number" id="r-enattr" value="${st.rules.energyPerEnergy}"></label>
            <label class="field"><span>Energia por nível</span><input class="input" type="number" id="r-enlv" value="${st.rules.energyPerLevel}"></label>
          </div>
          <div class="grid two">
            <label class="field"><span>Modo de rolagem padrão</span><select class="select" id="r-mode"><option value="op" ${st.rules.diceMode === 'op' ? 'selected' : ''}>Por atributo (d20 múltiplos)</option><option value="formula" ${st.rules.diceMode === 'formula' ? 'selected' : ''}>Aditivo / fórmula</option></select></label>
            <label class="field"><span>Cor de destaque</span><input class="input" type="color" id="r-accent" value="${st.accent}" style="height:42px;padding:4px"></label>
          </div>
          <div class="divider"></div>
          <div class="perm-row"><div><strong>Jogador vê fichas aprovadas dos outros</strong><small>Transparência na mesa; anotações do mestre continuam privadas.</small></div><label class="switch"><input type="checkbox" id="p-see" ${st.permissions.playerSeeOthers ? 'checked' : ''}><span class="track"></span></label></div>
          <div class="perm-row"><div><strong>Aprovar fichas automaticamente</strong><small>Sem revisão do mestre antes de jogar.</small></div><label class="switch"><input type="checkbox" id="p-auto" ${st.permissions.autoApproveSheets ? 'checked' : ''}><span class="track"></span></label></div>
          <div class="perm-row"><div><strong>Jogador pode alterar atributos base</strong><small>Normalmente reservado ao mestre.</small></div><label class="switch"><input type="checkbox" id="p-attr" ${st.permissions.playerEditAttributes ? 'checked' : ''}><span class="track"></span></label></div>
          <div class="perm-row"><div><strong>Jogador pode criar habilidades e itens</strong><small>Itens e habilidades entram na ficha imediatamente.</small></div><label class="switch"><input type="checkbox" id="p-add" ${st.permissions.playerAddAbilities && st.permissions.playerAddItems ? 'checked' : ''}><span class="track"></span></label></div>
          <div class="card flat" style="padding:12px;margin-top:10px"><div class="xs muted" style="line-height:1.65"><b style="color:var(--text)">Resumo:</b> ${esc(st.name || 'Sua campanha')} · ${st.attributes.length} atributos · ${P.PRESET_SKILLS.length} perícias · até ${st.maxPlayers} participantes · convite por código.</div></div>`;
      }
      back.textContent = st.step === 1 ? 'Cancelar' : 'Voltar';
      next.textContent = st.step === 3 ? 'Criar campanha' : 'Continuar';

      wiz.querySelectorAll('[data-cover]').forEach((b) => b.addEventListener('click', () => {
        st.coverPreset = b.dataset.cover;
        wiz.querySelectorAll('.cover-opt').forEach((x) => x.classList.toggle('on', x === b));
        const u = P.UNIVERSES.find((x) => x.cover === st.coverPreset);
        if (u && !st.name) { /* mantém livre */ }
      }));
      const addBtn = wiz.querySelector('#w-add-attr');
      if (addBtn) addBtn.addEventListener('click', () => { collect(); st.attributes.push({ key: 'NOVO', name: 'Novo atributo', initial: 1, min: 0, max: 20 }); render(); });
      wiz.querySelectorAll('[data-del-attr]').forEach((b) => b.addEventListener('click', () => {
        collect();
        if (st.attributes.length <= 3) { ui.toast('Mantenha pelo menos 3 atributos.', 'warn'); return; }
        st.attributes.splice(parseInt(b.dataset.delAttr, 10), 1); render();
      }));
    }

    function collect() {
      const val = (id) => { const el = wiz.querySelector(id); return el ? el.value : ''; };
      if (st.step === 1) {
        st.name = val('#w-name'); st.universe = val('#w-universe'); st.description = val('#w-desc'); st.story = val('#w-story');
        st.maxPlayers = U.int(val('#w-max'), 8);
      } else if (st.step === 2) {
        st.attributes = Array.from(wiz.querySelectorAll('#w-attrs [data-row]')).map((row) => ({
          name: row.querySelector('[data-f=name]').value.trim(),
          key: row.querySelector('[data-f=key]').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'ATR',
          initial: U.int(row.querySelector('[data-f=initial]').value, 1),
          min: 0, max: 99
        }));
        st.energyName = val('#w-energy') || 'Controle de Energia';
      } else {
        st.rules = {
          diceMode: val('#r-mode'), hpBase: U.int(val('#r-hp'), 20), hpPerCon: U.int(val('#r-hpcon'), 5), hpPerLevel: U.int(val('#r-hplv'), 5),
          energyBase: U.int(val('#r-en'), 10), energyPerEnergy: U.int(val('#r-enattr'), 5), energyPerLevel: U.int(val('#r-enlv'), 3),
          defenseBase: 10, moveBase: 9
        };
        st.accent = val('#r-accent');
        st.permissions.playerSeeOthers = wiz.querySelector('#p-see').checked;
        st.permissions.autoApproveSheets = wiz.querySelector('#p-auto').checked;
        st.permissions.playerEditAttributes = wiz.querySelector('#p-attr').checked;
        const canAdd = wiz.querySelector('#p-add').checked;
        st.permissions.playerAddAbilities = canAdd; st.permissions.playerAddItems = canAdd;
      }
    }

    back.addEventListener('click', () => {
      if (st.step === 1) { m.close(); return; }
      collect(); st.step--; render();
    });

    next.addEventListener('click', async () => {
      collect();
      if (st.step === 1) {
        if (!st.name.trim()) { ui.toast('Dê um nome à campanha.', 'warn'); return; }
        st.step = 2; render(); return;
      }
      if (st.step === 2) {
        if (st.attributes.some((a) => !a.name)) { ui.toast('Todo atributo precisa de um nome.', 'warn'); return; }
        const keys = st.attributes.map((a) => a.key);
        if (new Set(keys).size !== keys.length) { ui.toast('As siglas dos atributos precisam ser únicas.', 'warn'); return; }
        if (st.energyName.trim() && st.attributes.find((a) => a.key === 'ENE')) st.attributes.find((a) => a.key === 'ENE').name = st.energyName.trim();
        st.step = 3; render(); return;
      }
      next.disabled = true; next.textContent = 'Criando…';
      try {
        const camp = await API.createCampaign({
          name: st.name, universe: st.universe, coverPreset: st.coverPreset, description: st.description, story: st.story,
          maxPlayers: st.maxPlayers, attributes: st.attributes, skills: P.PRESET_SKILLS, grades: P.GRADES,
          rules: st.rules, permissions: st.permissions, theme: { accent: st.accent, accent2: '#22d3ee' }
        });
        m.close();
        ui.toast('Campanha criada. Convide sua mesa!', 'good');
        location.hash = '#/c/' + camp.id;
        C.render();
      } catch (e) { ui.error(e); next.disabled = false; next.textContent = 'Criar campanha'; }
    });

    render();
  }

  C.act('new-campaign', () => openCampaignWizard());
})();
