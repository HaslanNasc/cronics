/* =========================================================
   CRÔNICAS · Ficha de personagem
   Atributos, perícias, habilidades, transformações, itens,
   diário e ferramentas do mestre.
   ========================================================= */
(function () {
  'use strict';
  const C = window.Cronicas;
  const U = C.util, ui = C.ui, esc = U.esc, API = C.api;
  C.views = C.views || {};
  C.sheetCtx = null;

  function attrOptions(camp, selected) {
    return (camp.attributes || []).map((a) => `<option value="${esc(a.key)}" ${a.key === selected ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  }
  function attrLabel(camp, key) {
    const a = (camp.attributes || []).find((x) => x.key === key);
    return a ? a.name : key;
  }
  function gradeSelect(camp, key, current, disabled) {
    return `<select class="select" data-change="sheet-skill" data-skill="${esc(key)}" ${disabled ? 'disabled' : ''}>${Object.keys(camp.grades || {}).map((g) => `<option value="${g}" ${g === current ? 'selected' : ''}>${esc(C.PRESETS.GRADE_LABEL[g] || g)} +${camp.grades[g]}</option>`).join('')}</select>`;
  }

  C.views.sheet = async function (params) {
    const id = params[0];
    let tab = params[1] || 'ficha';
    if (['ficha', 'habilidades', 'transformacoes', 'inventario', 'diario'].indexOf(tab) < 0) tab = 'ficha';
    const ctx = await API.getSheet(id);
    const sheet = ctx.sheet, camp = ctx.campaign;
    const isGM = ctx.role === 'mestre';
    const isOwner = sheet.userId === API.currentUser().id;
    const perms = camp.permissions || {};
    const comp = C.computeSheet(sheet, camp);
    const locked = (k) => !isGM && ((sheet.lockedFields || []).indexOf(k) >= 0 || (camp.lockedFields || []).indexOf(k) >= 0);
    const canEdit = isGM || (isOwner && perms.playerEditSheet);
    const canAttrs = isGM || (isOwner && perms.playerEditAttributes);
    const canAbilities = isGM || (isOwner && perms.playerAddAbilities);
    const canItems = isGM || (isOwner && perms.playerAddItems);
    const canVitals = isGM || (isOwner && perms.playerEditVitals);
    const canNotes = isGM || isOwner;
    C.sheetCtx = { sheet, camp, isGM, isOwner, comp, canEdit, canAttrs, canAbilities, canItems, canVitals, canNotes, locked };

    const hpPct = comp.hpMax ? U.clamp((comp.hp / comp.hpMax) * 100, 0, 100) : 0;
    const enPct = comp.energyMax ? U.clamp((comp.energy / comp.energyMax) * 100, 0, 100) : 0;
    const xpNeed = Math.max(100, (sheet.level || 1) * 100);
    const xpPct = U.clamp(((sheet.xp || 0) % xpNeed) / xpNeed * 100, 0, 100);
    const activeTrans = (sheet.transformations || []).filter((t) => t.active);
    const equipped = (sheet.items || []).filter((i) => i.equipped);

    const tabs = [
      ['ficha', 'Ficha', (camp.attributes || []).length + ' atributos'],
      ['habilidades', 'Habilidades', (sheet.abilities || []).length],
      ['transformacoes', 'Transformações', (sheet.transformations || []).length],
      ['inventario', 'Inventário', (sheet.items || []).length],
      ['diario', 'Diário', '']
    ];
    const tabBar = `<div class="tabs">${tabs.map(([k, label, count]) => `<button class="tab ${tab === k ? 'active' : ''}" data-act="sheet-tab" data-tab="${k}">${label}${count ? `<span class="count">${count}</span>` : ''}</button>`).join('')}</div>`;

    function attrCards() {
      return `<div class="attr-grid">${(camp.attributes || []).map((a) => {
        const at = comp.attrs[a.key];
        const mods = at.add - at.pen;
        const src = at.sources.filter((s) => s.mode !== 'mult').slice(0, 4);
        return `<div class="attr-card" title="Base ${at.base}${mods ? ' · ajustes ' + (mods > 0 ? '+' : '') + mods : ''}${at.mult !== 1 ? ' · ×' + at.mult : ''}">
          <div class="a-name"><span>${esc(a.name)}</span><span class="xs muted-2">${esc(a.key)}</span></div>
          <div class="a-val">${at.total}</div>
          <div class="a-base">base ${at.base}${mods ? ` · <span class="a-bonus">${mods > 0 ? '+' : ''}${mods}</span>` : ''}${at.mult !== 1 ? ` · <span class="a-bonus">×${at.mult}</span>` : ''}</div>
          ${src.length ? `<div class="attr-derive truncate" title="${esc(src.map((s) => s.label + ' ' + (s.value > 0 ? '+' : '') + s.value).join(' · '))}">${esc(src.map((s) => s.label).join(' · '))}</div>` : '<div class="attr-derive">sem bônus externos</div>'}
          ${canAttrs ? `<button class="icon-btn attr-edit" style="width:22px;height:22px;font-size:11px" data-act="edit-attributes" title="Editar atributos">✎</button>` : ''}
        </div>`;
      }).join('')}</div>`;
    }

    function skillsHTML() {
      const groups = {};
      (camp.skills || []).forEach((sk) => { (groups[sk.attr] = groups[sk.attr] || []).push(sk); });
      return (camp.attributes || []).filter((a) => groups[a.key]).map((a) => `<div class="skill-group">
        <div class="skill-group-head"><span class="sg-name">${esc(a.name)}</span><span class="tag">${comp.attrs[a.key] ? comp.attrs[a.key].total : 0}</span></div>
        ${(groups[a.key] || []).map((sk) => {
          const s = comp.skills.find((x) => x.key === sk.key) || { gradeKey: 'destreinado', total: 0, grade: 0 };
          return `<div class="skill-row">
            <div class="sk-name" title="${esc(sk.name)}"><span>${esc(sk.name)}</span></div>
            ${gradeSelect(camp, sk.key, s.gradeKey, !canEdit || locked('skills'))}
            <div class="sk-val"><b>${s.total}</b></div>
            <button class="roll-btn" data-act="roll-skill" data-skill="${esc(sk.key)}" title="Rolar ${esc(sk.name)}">⬢</button>
          </div>`;
        }).join('')}
      </div>`).join('');
    }

    function vitals() {
      return `<div class="vitals">
        <div class="vital">
          <div class="v-head"><span>Pontos de Vida</span><span>${Math.round(hpPct)}%</span></div>
          <div class="v-num">${comp.hp} <small>/ ${comp.hpMax}</small></div>
          ${ui.bar(comp.hp, comp.hpMax, 'hp', 'lg')}
          <div class="v-btns">${canVitals ? '<button class="btn sm" data-act="adjust-vitals">Ajustar</button><button class="btn sm" data-act="rest-sheet" title="Descanso completo">Descanso</button>' : ''}</div>
        </div>
        <div class="vital">
          <div class="v-head"><span>Energia</span><span>${Math.round(enPct)}%</span></div>
          <div class="v-num">${comp.energy} <small>/ ${comp.energyMax}</small></div>
          ${ui.bar(comp.energy, comp.energyMax, 'energy', 'lg')}
          <div class="v-btns">${activeTrans.length ? `<span class="chip" style="font-size:10px">✦ ${activeTrans.length} transformação ativa</span>` : '<span class="chip" style="font-size:10px">Sem transformações ativas</span>'}</div>
        </div>
        <div class="vital">
          <div class="v-head"><span>Defesa</span><span>10 + DES</span></div>
          <div class="v-num">${comp.defense}</div>
          <div class="v-foot"><span>Movimento</span><b>${comp.movement} m</b></div>
        </div>
        <div class="vital">
          <div class="v-head"><span>Experiência</span><span>Nível ${sheet.level}</span></div>
          <div class="v-num">${sheet.xp || 0} <small>XP</small></div>
          ${ui.bar((sheet.xp || 0) % xpNeed, xpNeed, 'xp', 'sm')}
          <div class="v-foot"><span>Próximo nível</span><b>${xpNeed - ((sheet.xp || 0) % xpNeed)} XP</b></div>
        </div>
      </div>`;
    }

    /* ---------- aba ficha ---------- */
    function tabFicha() {
      return `<div class="card">
        <div class="panel-title">
          <div><h3>Atributos</h3><div class="xs muted-2">Base + equipamentos + transformações + passivas</div></div>
          ${canAttrs ? '<button class="btn sm ghost" data-act="edit-attributes">Editar / bônus</button>' : ''}
        </div>
        ${attrCards()}
        ${!canAttrs ? '<p class="xs muted-2" style="margin:10px 0 0">O mestre controla os atributos base desta campanha.</p>' : ''}
      </div>
      <div class="card" style="margin-top:14px">
        <div class="panel-title"><div><h3>Perícias</h3><div class="xs muted-2">Grau + atributo = total. Clique no dado para rolar.</div></div><span class="badge">${(camp.skills || []).length} perícias</span></div>
        ${skillsHTML() || '<p class="muted sm">Nenhuma perícia configurada.</p>'}
      </div>
      ${(camp.fields || []).length ? `<div class="card" style="margin-top:14px">
        <div class="panel-title"><div><h3>Campos do universo</h3><div class="xs muted-2">Definidos pelo mestre para esta campanha.</div></div>${canEdit ? '<button class="btn sm ghost" data-act="save-custom">Salvar</button>' : ''}</div>
        <div class="grid two">${(camp.fields || []).map((f) => `<label class="field"><span>${esc(f.label)}</span>${f.type === 'long' ? `<textarea class="textarea" data-custom="${esc(f.key)}" rows="2" ${!canEdit || locked('custom') ? 'readonly' : ''}>${esc((sheet.custom || {})[f.key] || '')}</textarea>` : `<input class="input" data-custom="${esc(f.key)}" type="${f.type === 'number' ? 'number' : 'text'}" value="${esc((sheet.custom || {})[f.key] || '')}" ${!canEdit || locked('custom') ? 'readonly' : ''}>`}</label>`).join('')}</div>
      </div>` : ''}`;
    }

    /* ---------- habilidades ---------- */
    function tabAbilities() {
      return `<div class="between" style="margin-bottom:12px">
        <div><h3 style="font-family:var(--display);font-size:16px">Habilidades e técnicas</h3><div class="xs muted-2">Custos em energia, dano seguro e recarga por rodada.</div></div>
        ${canAbilities ? '<button class="btn primary sm" data-act="add-ability">+ Nova habilidade</button>' : ''}
      </div>
      ${(sheet.abilities || []).length ? `<div class="grid two">${sheet.abilities.map((ab) => `<div class="ability-card ${ab.active ? 'active' : ''}">
        <div class="ab-head"><div class="grow"><div class="ab-name">${esc(ab.name)} ${ab.secret ? '<span class="badge bad" style="font-size:8px">secreta</span>' : ''}</div><div class="ab-type">${esc(ab.type || 'ativa')}${ab.passive ? ' · passiva' : ''}${ab.cooldown ? ' · recarga ' + ab.cooldown : ''}</div></div><span class="badge ${U.int(ab.cost, 0) > 0 ? 'accent' : ''}">${ab.cost ? ab.cost + ' EN' : 'grátis'}</span></div>
        <p class="ab-desc" title="${esc(ab.description || '')}">${esc(ab.description || 'Sem descrição.')}</p>
        <div class="ab-meta">
          ${ab.damage ? `<span class="chip">⬢ ${esc(ab.damage)}</span>` : ''}
          ${ab.range ? `<span class="chip">◎ ${esc(ab.range)}</span>` : ''}
          ${ab.duration ? `<span class="chip">◷ ${esc(ab.duration)}</span>` : ''}
          ${ab.cooldownLeft ? `<span class="chip" style="color:var(--warn)">recarga ${ab.cooldownLeft}</span>` : ''}
          ${ab.uses ? `<span class="chip">${ab.uses} usos</span>` : ''}
        </div>
        ${ab.effects ? `<div class="xs muted-2">${esc(ab.effects)}</div>` : ''}
        <div class="ab-foot">
          ${!ab.passive ? `<button class="btn sm primary" data-act="use-ability" data-id="${ab.id}" ${ab.cooldownLeft > 0 || U.int(ab.cost, 0) > (comp.energy || 0) ? 'disabled title="Sem energia ou em recarga"' : ''}>Usar</button>` : '<span class="badge good">Passiva ativa</span>'}
          ${canAbilities ? `<button class="btn sm ghost" data-act="edit-ability" data-id="${ab.id}">Editar</button><button class="btn sm danger" data-act="del-ability" data-id="${ab.id}">✕</button>` : ''}
        </div>
      </div>`).join('')}</div>` : `<div class="empty"><div class="glyph">✦</div><h3>Nenhuma habilidade</h3><p>${canAbilities ? 'Crie técnicas, passivas e golpes especiais com custo de energia e fórmula de dano.' : 'O mestre ainda não adicionou habilidades a esta ficha.'}</p>${canAbilities ? '<button class="btn primary" data-act="add-ability">Criar primeira habilidade</button>' : ''}</div>`}`;
    }

    /* ---------- transformações ---------- */
    function tabTrans() {
      return `<div class="between" style="margin-bottom:12px">
        <div><h3 style="font-family:var(--display);font-size:16px">Transformações</h3><div class="xs muted-2">Ativar recalcula atributos; desativar remove os bônus.</div></div>
        ${canAbilities ? '<button class="btn primary sm" data-act="add-trans">+ Nova transformação</button>' : ''}
      </div>
      ${(sheet.transformations || []).length ? `<div class="grid two">${sheet.transformations.map((t) => `<div class="ability-card ${t.active ? 'active' : ''}">
        <div class="ab-head"><div class="grow"><div class="ab-name">${esc(t.name)}</div><div class="ab-type">${t.active ? 'ativa agora' : 'inativa'}${t.roundsLeft ? ' · ' + t.roundsLeft + ' rodada(s)' : ''}</div></div><span class="badge ${t.active ? 'gold' : ''}">${t.active ? '✦ Ativa' : 'Dormente'}</span></div>
        <p class="ab-desc">${esc(t.description || 'Sem descrição.')}</p>
        <div class="ab-meta">
          ${(t.bonuses || []).map((b) => `<span class="chip">${esc(attrLabel(camp, b.attr))} ${b.mode === 'pct' ? '+' + b.value + '%' : (b.value > 0 ? '+' : '') + b.value}</span>`).join('')}
          ${(t.multipliers || []).map((b) => `<span class="chip">${esc(attrLabel(camp, b.attr))} ×${b.value}</span>`).join('')}
          ${t.energyCost ? `<span class="chip">custo ${t.energyCost}</span>` : ''}
          ${t.energyPerRound ? `<span class="chip">${t.energyPerRound}/rodada</span>` : ''}
          ${t.duration ? `<span class="chip">${t.duration} rodadas</span>` : ''}
        </div>
        ${t.consequences ? `<div class="xs muted-2">Consequência: ${esc(t.consequences)}</div>` : ''}
        <div class="ab-foot">
          <button class="btn sm ${t.active ? 'danger' : 'primary'}" data-act="toggle-trans" data-id="${t.id}" ${!canEdit ? 'disabled' : ''}>${t.active ? 'Desativar' : 'Ativar'}</button>
          ${canAbilities ? `<button class="btn sm ghost" data-act="edit-trans" data-id="${t.id}">Editar</button><button class="btn sm danger" data-act="del-trans" data-id="${t.id}">✕</button>` : ''}
        </div>
      </div>`).join('')}</div>` : `<div class="empty"><div class="glyph">✧</div><h3>Nenhuma transformação</h3><p>${canAbilities ? 'Crie formas, despertares e estados com bônus, multiplicadores e custo por rodada.' : 'Esta ficha ainda não possui transformações.'}</p>${canAbilities ? '<button class="btn primary" data-act="add-trans">Criar transformação</button>' : ''}</div>`}`;
    }

    /* ---------- inventário ---------- */
    function tabItems() {
      const total = (sheet.items || []).reduce((a, i) => a + U.int(i.qty, 1), 0);
      return `<div class="between" style="margin-bottom:12px">
        <div><h3 style="font-family:var(--display);font-size:16px">Inventário e equipamentos</h3><div class="xs muted-2">${total} item(ns) · bônus aplicados apenas quando equipados.</div></div>
        ${canItems ? '<button class="btn primary sm" data-act="add-item">+ Novo item</button>' : ''}
      </div>
      <div class="card" style="padding:6px 16px">
        ${(sheet.items || []).length ? sheet.items.map((it) => `<div class="item-row">
          <div class="item-icon" style="font-size:16px">${esc(it.image || '◆')}</div>
          <div style="min-width:0">
            <div class="it-name">${esc(it.name)} ${it.equipped ? '<span class="eq-tag">equipado</span>' : ''} ${it.secret ? '<span class="badge bad" style="font-size:8px">secreto</span>' : ''}</div>
            <div class="it-sub">${ui.badges.rarity(it.rarity)} · ${it.qty || 1}× ${(it.bonuses || []).length ? ' · ' + it.bonuses.map((b) => attrLabel(camp, b.attr) + ' +' + b.value).join(', ') : ''}${it.defense ? ' · Defesa +' + it.defense : ''}${it.damage ? ' · ' + it.damage : ''}</div>
          </div>
          <div class="row" style="gap:4px">
            <button class="btn sm ${it.equipped ? 'primary' : 'ghost'}" data-act="toggle-equip" data-id="${it.id}">${it.equipped ? 'Desequipar' : 'Equipar'}</button>
            ${canItems ? `<button class="icon-btn" style="width:28px;height:28px" data-act="item-menu" data-id="${it.id}" title="Editar item">⋯</button>` : ''}
          </div>
        </div>`).join('') : `<div class="empty" style="border:none;background:none"><div class="glyph">▣</div><h3>Inventário vazio</h3><p>${canItems ? 'Adicione armas, armaduras, consumíveis e relíquias. Bônus de itens equipados entram automaticamente nos atributos.' : 'Nenhum item nesta ficha.'}</p>${canItems ? '<button class="btn primary sm" data-act="add-item">Adicionar item</button>' : ''}</div>`}
      </div>`;
    }

    /* ---------- diário ---------- */
    function tabDiary() {
      return `<div class="card">
        <div class="panel-title"><h3>Anotações da ficha</h3>${canNotes ? `<button class="btn sm ghost" data-act="save-notes">Salvar</button>` : ''}</div>
        <textarea class="textarea" id="sheet-notes" rows="7" ${canNotes ? '' : 'readonly'} placeholder="Objetivos, pistas, dívidas, promessas...">${esc(sheet.notes || '')}</textarea>
        <div class="form-hint">Visível para você${isGM ? ' e para o jogador' : ' e para o mestre'}.</div>
      </div>
      ${isGM ? `<div class="note-block" style="margin-top:14px">
        <div class="nb-head">✦ Anotações secretas do mestre</div>
        <textarea class="textarea" id="gm-notes" rows="5" style="background:transparent;border-color:rgba(232,185,98,.25);color:#f0e2c4" placeholder="Segredos, planos e informações que os jogadores nunca devem ver...">${esc(sheet.gmNotes || '')}</textarea>
        <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn sm gold" data-act="save-gm-notes">Salvar segredo</button></div>
      </div>` : ''}
      <div class="card" style="margin-top:14px">
        <div class="panel-title"><h3>Histórico da ficha</h3><span class="tiny">${(sheet.log || []).length} eventos</span></div>
        ${(sheet.log || []).length ? (sheet.log || []).slice(0, 20).map((l) => `<div class="audit-row"><span class="a-time">${esc(U.date(l.at, true))}</span><span style="color:var(--muted)">${esc(l.text)}</span></div>`).join('') : '<p class="muted sm">Habilidades usadas, transformações e descansos aparecem aqui.</p>'}
      </div>`;
    }

    let body = '';
    if (tab === 'ficha') body = tabFicha();
    else if (tab === 'habilidades') body = tabAbilities();
    else if (tab === 'transformacoes') body = tabTrans();
    else if (tab === 'inventario') body = tabItems();
    else body = tabDiary();

    /* aside */
    const bonuses = [];
    equipped.forEach((it) => (it.bonuses || []).forEach((b) => bonuses.push({ src: it.name, attr: b.attr, value: b.value })));
    activeTrans.forEach((t) => (t.bonuses || []).forEach((b) => bonuses.push({ src: t.name, attr: b.attr, value: b.value })));
    (sheet.abilities || []).filter((a) => a.passive && !a.disabled).forEach((a) => (a.passiveBonuses || []).forEach((b) => bonuses.push({ src: a.name, attr: b.attr, value: b.value })));

    const aside = `<aside class="side-stack">
      <div class="card">
        <div class="panel-title"><h3>Identidade</h3><span class="badge role ${isGM ? 'gold' : ''}">${isGM ? 'Mestre' : 'Jogador'}</span></div>
        <div class="col" style="gap:7px;font-size:12px">
          ${[['Idade', sheet.age], ['Raça', sheet.race], ['Classe', sheet.klass], ['Origem', sheet.origin], ['Altura', sheet.height], ['Peso', sheet.weight]].map(([k, v]) => `<div class="between"><span class="muted-2">${k}</span><b style="font-weight:500;text-align:right">${esc(v || '—')}</b></div>`).join('')}
        </div>
        ${sheet.personality ? `<div class="divider"></div><div class="tag" style="margin-bottom:4px">Personalidade</div><p class="sm muted" style="margin:0;line-height:1.6">${esc(sheet.personality)}</p>` : ''}
        ${sheet.story ? `<div class="divider"></div><div class="tag" style="margin-bottom:4px">História</div><p class="sm muted" style="margin:0;line-height:1.65;max-height:140px;overflow:auto">${esc(sheet.story)}</p>` : ''}
      </div>
      <div class="card">
        <div class="panel-title"><h3>Bônus ativos</h3><span class="tiny">${bonuses.length}</span></div>
        ${bonuses.length ? bonuses.slice(0, 8).map((b) => `<div class="between" style="font-size:11.5px;padding:5px 0;border-bottom:1px solid var(--line)"><span class="muted truncate" style="max-width:60%">${esc(b.src)}</span><b style="color:var(--good)">${esc(attrLabel(camp, b.attr))} +${b.value}</b></div>`).join('') : '<p class="xs muted-2" style="margin:0">Equipe itens ou ative transformações para somar bônus.</p>'}
        ${activeTrans.length ? `<div class="mt-s">${activeTrans.map((t) => `<span class="chip on">✦ ${esc(t.name)}</span> `).join('')}</div>` : ''}
      </div>
      <div class="card">
        <div class="panel-title"><h3>Rolagens rápidas</h3></div>
        <div class="col" style="gap:6px">
          <button class="btn sm" data-act="roll-skill" data-skill="iniciativa">⬢ Iniciativa</button>
          <button class="btn sm" data-act="roll-skill" data-skill="percepcao">⬢ Percepção</button>
          <button class="btn sm" data-act="roll-skill" data-skill="vontade">⬢ Vontade</button>
          <a class="btn sm ghost" href="#/dice/${camp.id}/${sheet.id}">Abrir mesa completa</a>
        </div>
      </div>
      ${sheet.status === 'pendente' ? `<div class="note-block"><div class="nb-head">⏳ Aguardando aprovação</div><p class="xs" style="margin:0;color:#d9cba9">O mestre precisa aprovar esta ficha para que ela participe das rolagens públicas e do combate.</p>${isGM ? `<button class="btn sm gold mt-s" data-act="approve-sheet" data-status="aprovada">Aprovar agora</button>` : ''}</div>` : ''}
    </aside>`;

    return `<div class="sheet-top">
      <div class="sheet-id">
        ${ui.avatar(sheet, 'xl')}
        <div style="min-width:0">
          <div class="row wrap" style="gap:8px"><h1>${esc(sheet.name)}</h1>${ui.badges.status(sheet.status)}${sheet.hp <= 0 ? '<span class="badge bad">Caído</span>' : ''}</div>
          <div class="sub">${esc([sheet.race, sheet.klass, sheet.origin].filter(Boolean).join(' · ') || 'Personagem sem origem definida')} · <a href="#/c/${camp.id}" style="color:var(--accent)">${esc(camp.name)}</a></div>
          <div class="chips">
            <span class="chip">Nível ${sheet.level}</span>
            <span class="chip">${esc(camp.universe)}</span>
            ${sheet.userId === API.currentUser().id ? '<span class="chip on">Sua ficha</span>' : ''}
            ${isGM && !isOwner ? '<span class="chip on">Visão do mestre</span>' : ''}
          </div>
        </div>
      </div>
      <div class="sheet-actions">
        <a class="btn ghost" href="#/c/${camp.id}/fichas">← Campanha</a>
        ${canEdit ? '<button class="btn ghost" data-act="rest-sheet" title="Restaura PV, energia e recargas">☾ Descanso</button>' : ''}
        ${canEdit ? '<button class="btn primary" data-act="edit-sheet">✎ Editar ficha</button>' : ''}
        <button class="icon-btn" style="width:36px;height:36px;border:1px solid var(--line)" data-act="sheet-menu" title="Mais opções">⋯</button>
      </div>
    </div>
    ${sheet.status === 'pendente' && isGM ? `<div class="card" style="margin-bottom:14px;border-color:rgba(251,191,36,.35);background:linear-gradient(100deg,rgba(251,191,36,.08),transparent)"><div class="between"><div class="row"><span class="badge warn">Pendente</span><div><strong style="font-size:13px">Ficha aguardando sua aprovação</strong><div class="xs muted">Revise atributos e habilidades antes de liberar.</div></div></div><div class="row"><button class="btn sm danger" data-act="approve-sheet" data-status="reprovada">Reprovar</button><button class="btn sm primary" data-act="approve-sheet" data-status="aprovada">Aprovar ficha</button></div></div></div>` : ''}
    ${vitals()}
    <div class="sheet-grid-layout" style="margin-top:16px">
      <div>
        <div class="card" style="padding:0;overflow:hidden">
          <div style="padding:0 14px">${tabBar}</div>
          <div style="padding:16px">${body}</div>
        </div>
      </div>
      ${aside}
    </div>`;
  };

  /* =====================================================
     AÇÕES
     ===================================================== */
  function ctx() {
    if (!C.sheetCtx) throw new Error('Ficha não carregada.');
    return C.sheetCtx;
  }

  C.act('sheet-tab', (el) => {
    const c = ctx();
    location.hash = '#/s/' + c.sheet.id + '/' + el.dataset.tab;
  });

  C.act('sheet-menu', (el) => {
    const c = ctx();
    const items = [
      { head: { title: c.sheet.name, sub: 'Nível ' + c.sheet.level + ' · ' + c.camp.name } },
      { label: 'Editar ficha', icon: '✎', onClick: () => C.actions['edit-sheet']() },
      { label: 'Descanso completo', icon: '☾', onClick: () => C.actions['rest-sheet']() },
      { label: 'Ir para campanha', icon: '◈', onClick: () => (location.hash = '#/c/' + c.camp.id) }
    ];
    if (c.isGM) {
      items.push({ sep: true });
      items.push({ label: 'Bloquear campos', icon: '⊘', onClick: () => lockFields() });
      items.push({ label: 'Anotação secreta', icon: '✦', onClick: () => { location.hash = '#/s/' + c.sheet.id + '/diario'; setTimeout(() => { const t = document.getElementById('gm-notes'); if (t) t.focus(); }, 350); } });
      if (c.sheet.status !== 'aprovada') items.push({ label: 'Aprovar ficha', icon: '✓', onClick: () => C.actions['approve-sheet']({ dataset: { status: 'aprovada' } }) });
      items.push({ label: 'Excluir ficha', icon: '✕', danger: true, onClick: async () => {
        if (await ui.confirm({ title: 'Excluir ficha?', message: 'A ficha de "' + c.sheet.name + '" nesta campanha será removida. O personagem base continua existindo.', confirmText: 'Excluir', danger: true })) {
          await API.deleteSheet(c.sheet.id); ui.toast('Ficha excluída.', 'good'); location.hash = '#/c/' + c.camp.id + '/fichas'; C.render();
        }
      } });
    } else if (c.isOwner) {
      items.push({ sep: true });
      items.push({ label: 'Excluir minha ficha', icon: '✕', danger: true, onClick: async () => {
        if (await ui.confirm({ title: 'Excluir ficha?', message: 'Você perderá o progresso desta ficha nesta campanha. O personagem base continua.', confirmText: 'Excluir', danger: true })) {
          await API.deleteSheet(c.sheet.id); ui.toast('Ficha excluída.', 'good'); location.hash = '#/c/' + c.camp.id + '/fichas'; C.render();
        }
      } });
    }
    ui.menu(el, items);
  });

  C.act('approve-sheet', async (el) => {
    const c = ctx();
    await API.approveSheet(c.sheet.id, el.dataset.status);
    ui.toast('Ficha marcada como ' + el.dataset.status + '.', 'good');
    C.render();
  });

  /* ---------- vitais ---------- */
  C.act('adjust-vitals', () => {
    const c = ctx();
    if (!c.canVitals) return;
    ui.formModal({
      title: 'Ajustar vitais', subtitle: 'Aplicar dano, cura ou gasto de energia.',
      submitText: 'Aplicar',
      body: `<div class="grid two"><div class="rule-tile"><div class="k">PV atual</div><div class="v">${c.sheet.hp} / ${c.comp.hpMax}</div></div><div class="rule-tile"><div class="k">Energia atual</div><div class="v">${c.sheet.energy} / ${c.comp.energyMax}</div></div></div>
        <div class="grid two" style="margin-top:12px"><label class="field"><span>Dano</span><input class="input" type="number" name="damage" min="0" value="0"></label><label class="field"><span>Cura</span><input class="input" type="number" name="heal" min="0" value="0"></label></div>
        <label class="field"><span>Ajuste de energia (use negativo para gastar)</span><input class="input" type="number" name="energy" value="0"></label>
        <label class="field"><span>Condição temporária (opcional)</span><input class="input" name="condition" placeholder="Ex.: Atordoado"></label>`,
      onSubmit: async (d) => {
        let hp = U.int(c.sheet.hp, 0) - U.int(d.damage, 0) + U.int(d.heal, 0);
        hp = U.clamp(hp, 0, c.comp.hpMax);
        let en = U.clamp(U.int(c.sheet.energy, 0) + U.int(d.energy, 0), 0, c.comp.energyMax);
        const patch = { hp, energy: en };
        if (d.condition && d.condition.trim()) {
          patch.effects = (c.sheet.effects || []).concat([{ id: U.uid('eff'), name: d.condition.trim(), value: 0 }]);
        }
        await API.updateSheet(c.sheet.id, patch);
        ui.toast('Vitais atualizados.', 'good');
        C.render();
      }
    });
  });

  C.act('rest-sheet', async () => {
    const c = ctx();
    if (!c.canEdit) return;
    if (!(await ui.confirm({ title: 'Descanso completo?', message: 'PV e energia voltam ao máximo; recargas e transformações são reiniciadas.', confirmText: 'Descansar' }))) return;
    await API.restSheet(c.sheet.id);
    ui.toast('A ficha respira aliviada. Tudo restaurado.', 'good');
    C.render();
  });

  /* ---------- edição básica ---------- */
  C.act('edit-sheet', () => {
    const c = ctx();
    if (!c.canEdit) return;
    const s = c.sheet;
    ui.formModal({
      title: 'Editar ficha', subtitle: 'Dados narrativos e identidade visual.', size: 'wide', submitText: 'Salvar ficha',
      body: `<div class="grid two"><label class="field"><span>Nome</span><input class="input" name="name" required value="${esc(s.name)}"></label><label class="field"><span>URL da foto</span><input class="input" name="avatar" value="${esc(s.avatar || '')}" placeholder="https://..."></label></div>
        <div class="grid three"><label class="field"><span>Idade</span><input class="input" name="age" value="${esc(s.age || '')}"></label><label class="field"><span>Raça</span><input class="input" name="race" value="${esc(s.race || '')}"></label><label class="field"><span>Classe</span><input class="input" name="klass" value="${esc(s.klass || '')}"></label></div>
        <div class="grid three"><label class="field"><span>Origem</span><input class="input" name="origin" value="${esc(s.origin || '')}"></label><label class="field"><span>Altura</span><input class="input" name="height" value="${esc(s.height || '')}"></label><label class="field"><span>Peso</span><input class="input" name="weight" value="${esc(s.weight || '')}"></label></div>
        ${c.isGM ? `<div class="grid three"><label class="field"><span>Nível</span><input class="input" type="number" name="level" min="1" max="99" value="${s.level}"></label><label class="field"><span>XP</span><input class="input" type="number" name="xp" min="0" value="${s.xp || 0}"></label><label class="field"><span>Status</span><select class="select" name="status">${['pendente', 'aprovada', 'reprovada'].map((x) => `<option value="${x}" ${s.status === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
        <div class="grid two"><label class="field"><span>PV máximo (vazio = automático)</span><input class="input" type="number" name="hpMaxOverride" value="${esc(s.hpMaxOverride || '')}"></label><label class="field"><span>Energia máxima (vazio = automático)</span><input class="input" type="number" name="energyMaxOverride" value="${esc(s.energyMaxOverride || '')}"></label></div>` : ''}
        <label class="field"><span>Personalidade</span><textarea class="textarea" name="personality">${esc(s.personality || '')}</textarea></label>
        <label class="field"><span>História</span><textarea class="textarea" name="story" rows="4">${esc(s.story || '')}</textarea></label>`,
      onSubmit: async (d) => {
        if (!c.isGM) { delete d.level; delete d.xp; delete d.status; delete d.hpMaxOverride; delete d.energyMaxOverride; }
        await API.updateSheet(s.id, d);
        ui.toast('Ficha atualizada.', 'good');
        C.render();
      }
    });
  });

  C.act('save-notes', async () => {
    const c = ctx();
    const el = document.getElementById('sheet-notes');
    if (!el) return;
    await API.updateSheet(c.sheet.id, { notes: el.value });
    ui.toast('Anotações salvas.', 'good');
  });

  C.act('save-gm-notes', async () => {
    const c = ctx();
    if (!c.isGM) return;
    const el = document.getElementById('gm-notes');
    if (!el) return;
    await API.updateSheet(c.sheet.id, { gmNotes: el.value });
    ui.toast('Segredo do mestre salvo. Visível apenas para você.', 'good');
  });

  /* ---------- atributos ---------- */
  C.act('edit-attributes', () => {
    const c = ctx();
    if (!c.canAttrs) return;
    const s = c.sheet;
    const bonuses = s.attrBonuses || [];
    ui.formModal({
      title: 'Atributos e bônus', subtitle: 'Base, ajustes manuais e remoção de duplicidades.', size: 'wide', submitText: 'Salvar atributos',
      body: `<div class="grid two">${(c.camp.attributes || []).map((a) => `<label class="field"><span>${esc(a.name)} · base</span><input class="input" type="number" name="attr_${esc(a.key)}" min="${a.min != null ? a.min : 0}" max="${a.max != null ? a.max : 99}" value="${s.baseAttributes && s.baseAttributes[a.key] != null ? s.baseAttributes[a.key] : a.initial}"></label>`).join('')}</div>
        <div class="divider"></div>
        <div class="between" style="margin-bottom:8px"><div><strong style="font-size:12.5px">Bônus manuais</strong><div class="xs muted-2">Cada linha tem uma fonte única — nada é aplicado duas vezes.</div></div><button class="btn sm" type="button" id="add-manual-bonus">+ Bônus</button></div>
        <div id="manual-bonuses">${bonuses.map((b, i) => `<div class="skill-edit-row" data-bonus="${i}"><input class="input sm" data-bf="label" value="${esc(b.label || 'Ajuste')}" placeholder="Fonte"><select class="select sm" data-bf="attr">${attrOptions(c.camp, b.attr)}</select><input class="input sm" data-bf="value" type="number" value="${b.value}" style="max-width:64px"></div>`).join('')}</div>
        <p class="form-hint">Para remover um bônus, deixe o valor 0 ou exclua a linha abaixo.</p>
        <button class="btn sm danger" type="button" id="clear-manual">Limpar todos os bônus manuais</button>`,
      onMount: (form, m) => {
        let extra = 0;
        form.querySelector('#add-manual-bonus').addEventListener('click', () => {
          const wrap = form.querySelector('#manual-bonuses');
          const div = document.createElement('div');
          div.className = 'skill-edit-row';
          div.dataset.bonus = 'new' + extra++;
          div.innerHTML = `<input class="input sm" data-bf="label" placeholder="Fonte" value="Novo bônus"><select class="select sm" data-bf="attr">${attrOptions(c.camp, (c.camp.attributes[0] || {}).key)}</select><input class="input sm" data-bf="value" type="number" value="1" style="max-width:64px">`;
          wrap.appendChild(div);
        });
        form.querySelector('#clear-manual').addEventListener('click', () => { form.querySelector('#manual-bonuses').innerHTML = ''; });
      },
      onSubmit: async (d, form) => {
        const baseAttributes = Object.assign({}, s.baseAttributes);
        (c.camp.attributes || []).forEach((a) => { baseAttributes[a.key] = U.int(d['attr_' + a.key], 0); });
        const list = [];
        form.querySelectorAll('[data-bonus]').forEach((row) => {
          const value = U.num(row.querySelector('[data-bf=value]').value, 0);
          if (!value) return;
          list.push({ id: U.uid('bon'), label: row.querySelector('[data-bf=label]').value || 'Ajuste', attr: row.querySelector('[data-bf=attr]').value, value });
        });
        await API.updateSheet(s.id, { baseAttributes, attrBonuses: list });
        ui.toast('Atributos recalculados.', 'good');
        C.render();
      }
    });
  });

  C.act('sheet-skill', async (el) => {
    const c = ctx();
    if (!c.canEdit || c.locked('skills')) return;
    const skills = Object.assign({}, c.sheet.skills);
    skills[el.dataset.skill] = el.value;
    try {
      await API.updateSheet(c.sheet.id, { skills });
      C.render();
    } catch (e) { ui.error(e); C.render(); }
  });

  C.act('roll-skill', async (el) => {
    const c = ctx();
    const skill = (c.comp.skills || []).find((s) => s.key === el.dataset.skill);
    if (!skill) return;
    const mode = (c.camp.rules || {}).diceMode === 'formula' ? 'formula' : 'op';
    el.disabled = true;
    try {
      let payload;
      if (mode === 'formula') payload = { mode: 'formula', sheetId: c.sheet.id, formula: '1d20 + @' + skill.attr + ' + ' + skill.grade, title: skill.name };
      else payload = { mode: 'op', sheetId: c.sheet.id, attr: skill.attr, skill: skill.key, title: skill.name };
      const roll = await API.roll(c.camp.id, payload);
      await ui.rollFx();
      ui.showRoll(roll);
      C.render();
    } catch (e) { ui.error(e); }
    finally { el.disabled = false; }
  });

  C.act('roll-attr', async (el) => {
    const c = ctx();
    const key = el.dataset.attr;
    el.disabled = true;
    try {
      const roll = await API.roll(c.camp.id, { mode: 'op', sheetId: c.sheet.id, attr: key, title: attrLabel(c.camp, key) });
      await ui.rollFx();
      ui.showRoll(roll);
      C.render();
    } catch (e) { ui.error(e); }
    finally { el.disabled = false; }
  });

  /* ---------- habilidades ---------- */
  function abilityModal(ab) {
    const c = ctx();
    const a = ab || {};
    const pb = (a.passiveBonuses || [])[0] || {};
    ui.formModal({
      title: ab ? 'Editar habilidade' : 'Nova habilidade', subtitle: 'Fórmulas usam @ATRIBUTO, ex.: 2d8 + @FOR.', size: 'wide', submitText: ab ? 'Salvar' : 'Criar habilidade',
      body: `<div class="grid two"><label class="field"><span>Nome *</span><input class="input" name="name" required value="${esc(a.name || '')}"></label><label class="field"><span>Tipo</span><select class="select" name="type">${['ativa', 'passiva', 'reação', 'especial'].map((t) => `<option value="${t}" ${(a.type || 'ativa') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
        <label class="field"><span>Descrição</span><textarea class="textarea" name="description">${esc(a.description || '')}</textarea></label>
        <div class="grid three"><label class="field"><span>Custo de energia</span><input class="input" type="number" name="cost" min="0" value="${a.cost || 0}"></label><label class="field"><span>Recarga (rodadas)</span><input class="input" type="number" name="cooldown" min="0" value="${a.cooldown || 0}"></label><label class="field"><span>Duração</span><input class="input" name="duration" value="${esc(a.duration || '')}" placeholder="Instantâneo"></label></div>
        <div class="grid two"><label class="field"><span>Fórmula de dano</span><input class="input mono" name="damage" value="${esc(a.damage || '')}" placeholder="2d8 + @FOR"></label><label class="field"><span>Alcance</span><input class="input" name="range" value="${esc(a.range || '')}" placeholder="Corpo a corpo"></label></div>
        <label class="field"><span>Efeitos adicionais</span><input class="input" name="effects" value="${esc(a.effects || '')}" placeholder="Ex.: aplica Sangramento por 2 rodadas"></label>
        <div class="grid three"><label class="field"><span>Bônus passivo · atributo</span><select class="select" name="passiveAttr"><option value="">—</option>${attrOptions(c.camp, pb.attr)}</select></label><label class="field"><span>Valor</span><input class="input" type="number" name="passiveValue" value="${pb.value || 0}"></label><label class="field"><span>Visibilidade</span><select class="select" name="secret"><option value="">Pública</option><option value="1" ${a.secret ? 'selected' : ''}>Secreta (só mestre)</option></select></label></div>`,
      onSubmit: async (d) => {
        const passive = d.type === 'passiva';
        const passiveBonuses = d.passiveAttr && U.num(d.passiveValue, 0) ? [{ attr: d.passiveAttr, value: U.num(d.passiveValue, 0) }] : [];
        const payload = { name: d.name, description: d.description, type: d.type, cost: U.int(d.cost, 0), damage: d.damage, range: d.range, duration: d.duration, cooldown: U.int(d.cooldown, 0), effects: d.effects, passive, passiveBonuses, secret: d.secret === '1' };
        if (ab) await API.updateAbility(c.sheet.id, ab.id, payload);
        else await API.addAbility(c.sheet.id, payload);
        ui.toast(ab ? 'Habilidade atualizada.' : 'Habilidade criada.', 'good');
        C.render();
      }
    });
  }
  C.act('add-ability', () => abilityModal(null));
  C.act('edit-ability', (el) => { const c = ctx(); abilityModal((c.sheet.abilities || []).find((a) => a.id === el.dataset.id)); });
  C.act('del-ability', async (el) => {
    const c = ctx();
    if (!(await ui.confirm({ title: 'Excluir habilidade?', message: 'A habilidade será removida da ficha.', confirmText: 'Excluir', danger: true }))) return;
    await API.removeAbility(c.sheet.id, el.dataset.id);
    ui.toast('Habilidade removida.', 'good'); C.render();
  });

  C.act('use-ability', async (el) => {
    const c = ctx();
    const ab = (c.sheet.abilities || []).find((a) => a.id === el.dataset.id);
    if (!ab) return;
    el.disabled = true;
    try {
      const res = await API.useAbility(c.sheet.id, ab.id);
      await ui.rollFx();
      if (res.roll) {
        ui.showRoll(Object.assign({}, res.roll, { title: ab.name + ' · ' + c.sheet.name, sheetName: c.sheet.name, campaignId: c.camp.id, createdAt: new Date().toISOString() }));
      } else {
        ui.toast(ab.name + ' usada. Energia −' + res.cost + '.', 'good');
      }
      C.render();
    } catch (e) { ui.error(e); }
    finally { el.disabled = false; }
  });

  /* ---------- transformações ---------- */
  function transModal(t) {
    const c = ctx();
    const x = t || {};
    const b = (x.bonuses || [])[0] || {};
    const m = (x.multipliers || [])[0] || {};
    ui.formModal({
      title: t ? 'Editar transformação' : 'Nova transformação', subtitle: 'Bônus fixos, multiplicadores e consumo por rodada.', size: 'wide', submitText: t ? 'Salvar' : 'Criar transformação',
      body: `<label class="field"><span>Nome *</span><input class="input" name="name" required value="${esc(x.name || '')}"></label>
        <label class="field"><span>Descrição</span><textarea class="textarea" name="description">${esc(x.description || '')}</textarea></label>
        <div class="grid four"><label class="field"><span>Custo ao ativar</span><input class="input" type="number" name="energyCost" min="0" value="${x.energyCost || 0}"></label><label class="field"><span>Energia / rodada</span><input class="input" type="number" name="energyPerRound" min="0" value="${x.energyPerRound || 0}"></label><label class="field"><span>Duração (rodadas)</span><input class="input" type="number" name="duration" min="0" value="${x.duration || 0}"></label><label class="field"><span>Bônus fixo</span><input class="input" type="number" name="bonusValue" value="${b.value || 0}"></label></div>
        <div class="grid two"><label class="field"><span>Atributo do bônus</span><select class="select" name="bonusAttr"><option value="">—</option>${attrOptions(c.camp, b.attr)}</select></label><label class="field"><span>Multiplicador (ex.: 1.5)</span><input class="input" type="number" step="0.1" name="mult" value="${m.value || ''}"></label></div>
        <label class="field"><span>Requisitos</span><input class="input" name="requirements" value="${esc(x.requirements || '')}" placeholder="Nível 3, energia 10..."></label>
        <label class="field"><span>Consequências</span><input class="input" name="consequences" value="${esc(x.consequences || '')}" placeholder="Exaustão ao desativar..."></label>`,
      onSubmit: async (d) => {
        const bonuses = d.bonusAttr && U.num(d.bonusValue, 0) ? [{ attr: d.bonusAttr, value: U.num(d.bonusValue, 0), mode: 'add' }] : [];
        const multipliers = d.bonusAttr && U.num(d.mult, 0) ? [{ attr: d.bonusAttr, value: U.num(d.mult, 1) }] : [];
        const payload = { name: d.name, description: d.description, energyCost: U.int(d.energyCost, 0), energyPerRound: U.int(d.energyPerRound, 0), duration: U.int(d.duration, 0), bonuses, multipliers, requirements: d.requirements, consequences: d.consequences };
        if (t) await API.updateTransformation(c.sheet.id, t.id, payload);
        else await API.addTransformation(c.sheet.id, payload);
        ui.toast(t ? 'Transformação atualizada.' : 'Transformação criada.', 'good'); C.render();
      }
    });
  }
  C.act('add-trans', () => transModal(null));
  C.act('edit-trans', (el) => { const c = ctx(); transModal((c.sheet.transformations || []).find((t) => t.id === el.dataset.id)); });
  C.act('del-trans', async (el) => {
    const c = ctx();
    if (!(await ui.confirm({ title: 'Excluir transformação?', message: 'A configuração será removida da ficha.', confirmText: 'Excluir', danger: true }))) return;
    await API.removeTransformation(c.sheet.id, el.dataset.id);
    ui.toast('Transformação removida.', 'good'); C.render();
  });
  C.act('toggle-trans', async (el) => {
    const c = ctx();
    try { await API.toggleTransformation(c.sheet.id, el.dataset.id); C.render(); }
    catch (e) { ui.error(e); }
  });

  /* ---------- inventário ---------- */
  function itemModal(it) {
    const c = ctx();
    const x = it || {};
    const b = (x.bonuses || [])[0] || {};
    ui.formModal({
      title: it ? 'Editar item' : 'Novo item', subtitle: 'Bônus só são aplicados quando o item está equipado.', size: 'wide', submitText: it ? 'Salvar item' : 'Adicionar ao inventário',
      body: `<div class="grid two"><label class="field"><span>Nome *</span><input class="input" name="name" required value="${esc(x.name || '')}"></label><label class="field"><span>Ícone (emoji) ou URL da imagem</span><input class="input" name="image" value="${esc(x.image || '')}" placeholder="🗡️"></label></div>
        <div class="grid three"><label class="field"><span>Raridade</span><select class="select" name="rarity">${[['comum', 'Comum'], ['incomum', 'Incomum'], ['raro', 'Raro'], ['epico', 'Épico'], ['lendario', 'Lendário'], ['unico', 'Único']].map(([k, v]) => `<option value="${k}" ${(x.rarity || 'comum') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="field"><span>Quantidade</span><input class="input" type="number" name="qty" min="1" value="${x.qty || 1}"></label><label class="field"><span>Defesa</span><input class="input" type="number" name="defense" value="${x.defense || 0}"></label></div>
        <div class="grid two"><label class="field"><span>Bônus de atributo</span><select class="select" name="bonusAttr"><option value="">—</option>${attrOptions(c.camp, b.attr)}</select></label><label class="field"><span>Valor do bônus</span><input class="input" type="number" name="bonusValue" value="${b.value || 0}"></label></div>
        <label class="field"><span>Fórmula de dano</span><input class="input mono" name="damage" value="${esc(x.damage || '')}" placeholder="1d8 + @FOR"></label>
        <label class="field"><span>Habilidade especial</span><input class="input" name="abilityText" value="${esc(x.abilityText || '')}"></label>
        <label class="field"><span>Descrição</span><textarea class="textarea" name="description">${esc(x.description || '')}</textarea></label>
        <div class="grid two"><label class="switch"><input type="checkbox" name="equipped" ${x.equipped ? 'checked' : ''}><span class="track"></span>Já entra equipado</label><label class="field" style="margin:0"><span>Visibilidade</span><select class="select" name="secret"><option value="">Pública</option><option value="1" ${x.secret ? 'selected' : ''}>Secreta</option></select></label></div>`,
      onSubmit: async (d) => {
        const bonuses = d.bonusAttr && U.num(d.bonusValue, 0) ? [{ attr: d.bonusAttr, value: U.num(d.bonusValue, 0) }] : [];
        const payload = { name: d.name, image: d.image, rarity: d.rarity, qty: U.int(d.qty, 1), defense: U.int(d.defense, 0), bonuses, damage: d.damage, abilityText: d.abilityText, description: d.description, equipped: !!d.equipped, secret: d.secret === '1' };
        if (it) await API.updateItem(c.sheet.id, it.id, payload);
        else await API.addItem(c.sheet.id, payload);
        ui.toast(it ? 'Item atualizado.' : 'Item adicionado.', 'good'); C.render();
      }
    });
  }
  C.act('add-item', () => itemModal(null));
  C.act('item-menu', (el) => {
    const c = ctx();
    const it = (c.sheet.items || []).find((x) => x.id === el.dataset.id);
    if (!it) return;
    ui.menu(el, [
      { head: { title: it.name, sub: (it.rarity || 'comum') + ' · ' + (it.qty || 1) + 'x' } },
      { label: it.equipped ? 'Desequipar' : 'Equipar', icon: '⚔', onClick: () => C.actions['toggle-equip']({ dataset: { id: it.id } }) },
      { label: 'Alterar quantidade', icon: '№', onClick: async () => {
        const v = await ui.prompt({ title: 'Quantidade', label: 'Unidades', value: it.qty || 1, type: 'number' });
        if (v == null) return;
        await API.updateItem(c.sheet.id, it.id, { qty: Math.max(1, U.int(v, 1)) }); C.render();
      } },
      { label: 'Editar item', icon: '✎', onClick: () => itemModal(it) },
      { sep: true },
      { label: 'Excluir item', icon: '✕', danger: true, onClick: async () => {
        if (await ui.confirm({ title: 'Excluir item?', message: '"' + it.name + '" será removido do inventário.', confirmText: 'Excluir', danger: true })) {
          await API.removeItem(c.sheet.id, it.id); ui.toast('Item removido.', 'good'); C.render();
        }
      } }
    ]);
  });
  C.act('toggle-equip', async (el) => {
    const c = ctx();
    try { await API.toggleEquip(c.sheet.id, el.dataset.id); C.render(); }
    catch (e) { ui.error(e); }
  });

  /* ---------- bloqueio de campos ---------- */
  function lockFields() {
    const c = ctx();
    if (!c.isGM) return;
    const fields = [['name', 'Nome e identidade'], ['avatar', 'Fotografia'], ['vitals', 'PV e energia'], ['baseAttributes', 'Atributos base'], ['skills', 'Perícias'], ['abilities', 'Habilidades'], ['items', 'Inventário'], ['level', 'Nível e XP'], ['notes', 'Anotações do jogador'], ['story', 'História']];
    const current = c.sheet.lockedFields || [];
    ui.formModal({
      title: 'Bloquear campos', subtitle: 'Campos bloqueados ficam somente leitura para o jogador.', submitText: 'Salvar bloqueios',
      body: fields.map(([k, label]) => `<div class="perm-row"><div><strong>${esc(label)}</strong><small>${current.indexOf(k) >= 0 ? 'Bloqueado' : 'Editável pelo jogador'}</small></div><label class="switch"><input type="checkbox" name="lock_${k}" ${current.indexOf(k) >= 0 ? 'checked' : ''}><span class="track"></span></label></div>`).join(''),
      onSubmit: async (d) => {
        const locked = fields.filter(([k]) => d['lock_' + k]).map(([k]) => k);
        await API.updateSheet(c.sheet.id, { lockedFields: locked });
        ui.toast('Bloqueios atualizados.', 'good'); C.render();
      }
    });
  }
})();
