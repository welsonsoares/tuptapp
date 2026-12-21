import { store } from '../store.js';
import { supabaseService } from '../services/supabase.service.js';
import { router } from '../router.js';
import { openModal, showToast } from '../components/shell.js';
import { icons } from '../utils/icons.js';
import { escapeHtml, formatDateBR } from '../utils/format.js';

let selectedSessionId = '';
let activeTab = 'fila';
let activeStatusFilter = 'todos';
let activeCanalFilter = 'todos';

export function selectFilaGiraSession(sessionId) {
  selectedSessionId = String(sessionId || '');
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getSessionsForUser(user) {
  const sessions = store.getFilaGiraSessoes();
  if (user?.perfil === 'admin') {
    return [...sessions].sort((a, b) => String(a.data).localeCompare(String(b.data)));
  }
  if (user?.role === 'medium') {
    return sessions
      .filter((session) => session.cambonoId === user.uid)
      .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  }
  return sessions
    .filter((session) => session.status === 'aberta' && String(session.data) >= localToday())
    .sort((a, b) => String(a.data).localeCompare(String(b.data)));
}

function getSelectedSession(sessions) {
  const selected = sessions.find((session) => session.id === selectedSessionId);
  const session =
    selected ||
    sessions.find((item) => item.status === 'aberta' && String(item.data) >= localToday()) ||
    sessions.find((item) => item.status === 'aberta') ||
    sessions[0] ||
    null;
  selectedSessionId = session?.id || '';
  return session;
}

function getSessionAvailability(session) {
  if (!session) return { label: 'Fila indisponível', open: false };
  if (session.status !== 'aberta') return { label: 'Fila encerrada', open: false };
  if (store.isFilaGiraSessionOpen(session)) return { label: 'Fila Aberta', open: true };
  if (String(session.data) > localToday()) return { label: 'Fila Agendada', open: false };
  if (String(session.data) === localToday()) {
    const opening = String(session.horaAbertura || '').slice(0, 5);
    if (opening) {
      const now = new Date();
      const current = now.getHours() * 60 + now.getMinutes();
      const [hours, minutes] = opening.split(':').map(Number);
      if (current < hours * 60 + minutes) return { label: 'Fila Agendada', open: false };
    }
  }
  return { label: 'Fila encerrada pelo horário', open: false };
}

function getSessionEntries(session, list) {
  return (list || []).filter(
    (item) =>
      item.sessaoId === session.id ||
      (!item.sessaoId && session.id === store.state.filaGira?.sessaoAtiva?.id)
  );
}

function getStatusBadge(status) {
  if (status === 'em_atendimento') {
    return `<span class="fila-status fila-status--service">${icons.clock} Em Atendimento</span>`;
  }
  if (status === 'finalizado') {
    return `<span class="fila-status fila-status--done">${icons.check} Finalizado</span>`;
  }
  return `<span class="fila-status fila-status--waiting">${icons.clock} Aguardando</span>`;
}

function renderQueueEntryForm({ session, entities, canJoin }) {
  if (!canJoin) {
    const availability = getSessionAvailability(session);
    return `<div class="card-soft fila-closed-note">
      ${availability.label === 'Fila Agendada'
        ? `A fila abre em ${escapeHtml(session.horaAbertura || '--:--')} no dia ${formatDateBR(session.data)}.`
        : 'As inscrições para esta fila estão encerradas.'}
    </div>`;
  }
  return `
    <section class="card fila-entry-card" aria-labelledby="fila-entry-title">
      <h2 id="fila-entry-title">${icons.userPlus}<span>Entrar na Fila de Atendimento</span></h2>
      <form id="form-entrar-fila">
        <div class="fila-entry-fields">
          <label class="fila-field">
            <span>Nome do Consulente *</span>
            <span class="input-box">${icons.user}<input id="fila-consulente-nome" type="text" placeholder="Seu nome completo" required /></span>
          </label>
          <label class="fila-field">
            <span>Assunto / Observação</span>
            <span class="input-box">${icons.message}<input id="fila-consulente-obs" type="text" placeholder="Ex.: consulta inicial" /></span>
          </label>
          <label class="fila-field">
            <span>Escolha a Entidade ${entities.length ? '*' : ''}</span>
            <span class="input-box">${icons.sparkles}
              <select id="fila-consulente-entidade" ${entities.length ? 'required' : ''}>
                <option value="">${entities.length ? 'Escolha a Entidade' : 'Sem preferência de entidade'}</option>
                ${entities.map((entity) => `<option value="${escapeHtml(entity.id)}">${escapeHtml(entity.nome)}</option>`).join('')}
              </select>
            </span>
          </label>
        </div>
        <button type="submit" class="btn-primary fila-entry-submit">${icons.plus}<span>Entrar na Fila</span></button>
      </form>
    </section>
  `;
}

function renderEntityQueue(entities, entries) {
  const activeEntries = entries.filter((entry) => entry.status !== 'finalizado');
  const entityCounts = entities.map((entity) => ({
    ...entity,
    count: activeEntries.filter((entry) => entry.entidadeId === entity.id).length
  }));
  const unassignedCount = activeEntries.filter((entry) => !entry.entidadeId).length;
  if (!entityCounts.length && !unassignedCount) {
    return '<div class="fila-empty-small">Nenhuma entidade cadastrada para este evento.</div>';
  }
  return `
    <div class="fila-entity-list">
      ${entityCounts.map((entity) => `
        <div class="fila-entity-item">
          <span>${icons.sparkles}<strong>${escapeHtml(entity.nome)}</strong></span>
          <b>${entity.count}</b>
          <span class="fila-entity-chevron">${icons.chevronRight}</span>
        </div>
      `).join('')}
      ${unassignedCount ? `
        <div class="fila-entity-item">
          <span>${icons.sparkles}<strong>Outras Entidades</strong></span>
          <b>${unassignedCount}</b>
          <span class="fila-entity-chevron">${icons.chevronRight}</span>
        </div>
      ` : ''}
    </div>
  `;
}

function renderQueueEntries({ entries, entities, canManage }) {
  const entityMap = Object.fromEntries(entities.map((entity) => [entity.id, entity]));
  const filtered = entries
    .filter((entry) => activeStatusFilter === 'todos' || entry.status === activeStatusFilter)
    .filter((entry) => activeCanalFilter === 'todos' || entry.canal === activeCanalFilter)
    .sort((a, b) => Number(a.ordem || 0) - Number(b.ordem || 0));
  if (!filtered.length) {
    return '<div class="card fila-empty-state">Nenhum consulente encontrado para os filtros selecionados.</div>';
  }
  return filtered.map((entry) => {
    const entity = entry.entidadeId ? entityMap[entry.entidadeId] : null;
    return `
      <article class="card fila-person-card">
        <span class="fila-order">#${escapeHtml(String(entry.ordem))}</span>
        <div class="fila-person-content">
          <div class="fila-person-top">
            <div class="fila-person-info">
              <h3>${escapeHtml(entry.consulenteNome)}</h3>
              <div class="fila-person-meta">
                ${entry.canal === 'online' ? icons.monitor || icons.user : icons.usersGroup}
                <span>${entry.canal === 'online' ? 'Online' : 'Presencial'}</span>
                ${icons.clock}<span>Entrada: ${escapeHtml(entry.criadoEm || '--:--')}</span>
                ${icons.sparkles}<strong>${escapeHtml(entity?.nome || 'Aguardando alocação')}</strong>
              </div>
              ${entry.observacao ? `<p>${icons.message}${escapeHtml(entry.observacao)}</p>` : ''}
            </div>
            ${getStatusBadge(entry.status)}
          </div>
          ${
            canManage
              ? `<div class="fila-person-actions">
                  <select aria-label="Alocar entidade para ${escapeHtml(entry.consulenteNome)}" data-fila-assign="${escapeHtml(entry.id)}">
                    <option value="">Alocar / Remanejar Guia...</option>
                    ${entities.map((item) => `<option value="${escapeHtml(item.id)}" ${entry.entidadeId === item.id ? 'selected' : ''}>${escapeHtml(item.nome)}</option>`).join('')}
                  </select>
                  ${entry.status !== 'em_atendimento' ? `<button type="button" class="btn-secondary" data-fila-act="${escapeHtml(entry.id)}:em_atendimento">${icons.phone || icons.check}<span>Chamar</span></button>` : ''}
                  ${entry.status !== 'finalizado' ? `<button type="button" class="btn-secondary" data-fila-act="${escapeHtml(entry.id)}:finalizado">${icons.check}<span>Finalizar</span></button>` : `<button type="button" class="btn-secondary" data-fila-act="${escapeHtml(entry.id)}:aguardando"><span>Retornar à Fila</span></button>`}
                </div>`
              : ''
          }
        </div>
      </article>
    `;
  }).join('');
}

function renderEntitiesTab({ entities, entries, canManage }) {
  return `
    <section class="fila-entities-panel">
      <div class="fila-section-heading">
        <div><h2>${icons.sparkles} Entidades em Terra</h2><p>Guias disponíveis para os atendimentos desta gira.</p></div>
        ${canManage ? `<button type="button" class="btn-primary" id="btn-nova-entidade-fila">${icons.plus}<span>Adicionar Entidade</span></button>` : ''}
      </div>
      ${entities.length ? `
        <div class="fila-entities-grid">
          ${entities.map((entity) => `
            <article class="card fila-entity-card">
              <span class="fila-entity-card-icon">${icons.sparkles}</span>
              <div><h3>${escapeHtml(entity.nome)}</h3><p>${escapeHtml(entity.linha || 'Linha não informada')}</p>
                ${entity.mediumResponsavel ? `<small>Responsável: ${escapeHtml(entity.mediumResponsavel)}</small>` : ''}
              </div>
              <b>${entries.filter((entry) => entry.entidadeId === entity.id && entry.status !== 'finalizado').length}</b>
            </article>
          `).join('')}
        </div>
      ` : '<div class="card fila-empty-state">Nenhuma entidade foi cadastrada para esta fila.</div>'}
    </section>
  `;
}

function renderSessionSelector(sessions, session) {
  if (sessions.length < 2) return '';
  return `
    <label class="fila-session-select">
      <span>Evento/Fila</span>
      <select id="fila-session-selector">
        ${sessions.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === session.id ? 'selected' : ''}>${escapeHtml(item.titulo)} · ${formatDateBR(item.data)}</option>`).join('')}
      </select>
    </label>
  `;
}

export function renderFilaGiraView() {
  const user = store.state.user;
  const isAdmin = user?.perfil === 'admin';
  const sessions = getSessionsForUser(user);
  const session = getSelectedSession(sessions);
  const isPublicRoute = !user;

  if (!session) {
    return `
      <div class="page-pad fila-page" id="fila-gira-root">
        ${isPublicRoute ? `<button type="button" class="btn-secondary fila-back-public" id="btn-fila-back">${icons.back}<span>Voltar aos eventos</span></button>` : ''}
        <header class="fila-page-heading">
          <div><h1>${icons.queue} Fila de Consulentes &amp; Cambono</h1><p>Organização dos atendimentos da Gira</p></div>
        </header>
        <div class="card fila-empty-state">
          ${isAdmin
            ? 'Ainda não há uma fila criada. Crie uma fila ao cadastrar um evento no calendário.'
            : user?.role === 'medium'
              ? 'Nenhuma fila de evento foi atribuída ao seu perfil.'
              : 'Não há fila disponível para inscrição neste momento.'}
        </div>
      </div>
    `;
  }

  const availability = getSessionAvailability(session);
  const canManage =
    isAdmin ||
    (user?.role === 'medium' && user.uid === session.cambonoId && user.status === 'ativo');
  const canJoin = availability.open;
  const allEntries = getSessionEntries(session, store.state.filaGira.atendimentos);
  const entities = getSessionEntries(session, store.state.filaGira.entidades).filter((entity) => entity.ativa);
  const waiting = allEntries.filter((entry) => entry.status === 'aguardando').length;
  const inService = allEntries.filter((entry) => entry.status === 'em_atendimento').length;
  const finished = allEntries.filter((entry) => entry.status === 'finalizado').length;
  const cambono = store.state.mediums.find((medium) => medium.id === session.cambonoId);
  const cambonoName = cambono?.nome || (user?.uid === session.cambonoId ? user.nome : 'Não informado');
  const actionButtons = canManage
    ? `<button type="button" class="btn-secondary" id="btn-add-presencial-fila">${icons.userPlus}<span>Consulente Presencial</span></button>`
    : '';

  return `
    <div class="page-pad fila-page" id="fila-gira-root">
      ${isPublicRoute ? `<button type="button" class="btn-secondary fila-back-public" id="btn-fila-back">${icons.back}<span>Voltar aos eventos</span></button>` : ''}
      <header class="fila-page-heading">
        <div><h1>${icons.queue} Fila de Consulentes &amp; Cambono</h1><p>Organização dos atendimentos da Gira</p></div>
        <div class="fila-heading-actions">
          ${renderSessionSelector(sessions, session)}
          ${actionButtons}
          ${isAdmin && session.status === 'aberta' ? `<button type="button" class="btn-secondary fila-close-button" id="btn-encerrar-fila">${icons.close}<span>Encerrar Fila</span></button>` : ''}
          ${isAdmin && session.status !== 'aberta' ? `<button type="button" class="btn-primary" id="btn-reabrir-fila">${icons.check}<span>Reabrir Fila</span></button>` : ''}
        </div>
      </header>

      <section class="fila-event-banner">
        <span class="fila-event-icon">${icons.calendar}</span>
        <div class="fila-event-copy">
          <h2>${escapeHtml(session.titulo)}</h2>
          <div>
            <span>${icons.calendar}${formatDateBR(session.data)}</span>
            ${session.horaAbertura ? `<span>${icons.clock}Abertura: ${escapeHtml(session.horaAbertura)}</span>` : ''}
            ${session.horaFechamento ? `<span>${icons.usersGroup}Fechamento: ${escapeHtml(session.horaFechamento)}</span>` : ''}
            <span>${icons.user}Cambono: ${escapeHtml(cambonoName)}</span>
          </div>
        </div>
        <span class="fila-session-status ${availability.open ? 'is-open' : ''}">${escapeHtml(availability.label)}</span>
      </section>

      <section class="fila-stats-grid" aria-label="Resumo da fila">
        <article class="fila-stat-card"><span>${icons.usersGroup}</span><div><small>Total na Fila</small><strong>${allEntries.length}</strong></div></article>
        <article class="fila-stat-card"><span>${icons.clock}</span><div><small>Aguardando</small><strong class="fila-stat-waiting">${waiting}</strong></div></article>
        <article class="fila-stat-card"><span>${icons.users}</span><div><small>Em Atendimento</small><strong class="fila-stat-service">${inService}</strong></div></article>
        <article class="fila-stat-card"><span>${icons.check}</span><div><small>Finalizados</small><strong class="fila-stat-done">${finished}</strong></div></article>
      </section>

      <div class="fila-tabs" role="tablist" aria-label="Seções da fila">
        <button type="button" role="tab" aria-selected="${activeTab === 'fila'}" class="${activeTab === 'fila' ? 'is-active' : ''}" data-fila-tab="fila">${icons.usersGroup}<span>Fila de Consulentes</span></button>
        <button type="button" role="tab" aria-selected="${activeTab === 'entidades'}" class="${activeTab === 'entidades' ? 'is-active' : ''}" data-fila-tab="entidades">${icons.sparkles}<span>Entidades em Terra</span></button>
      </div>

      ${
        activeTab === 'entidades'
          ? renderEntitiesTab({ entities, entries: allEntries, canManage })
          : `
            <div class="fila-workspace">
              <div class="fila-workspace-grid">
                ${renderQueueEntryForm({ session, entities, canJoin })}
                <section class="card fila-entity-queue-card">
                  <h2>${icons.sparkles}<span>Fila por Entidade</span></h2>
                  ${renderEntityQueue(entities, allEntries)}
                </section>
              </div>

              <section class="fila-attendees-section">
                <div class="fila-section-heading">
                  <div><h2>${icons.note} Consulentes da Fila (${allEntries.length})</h2><p>Acompanhe a ordem e o andamento dos atendimentos.</p></div>
                  <label class="fila-filter-select">
                    <span class="sr-only">Filtrar por status</span>
                    <select id="fila-status-filter">
                      <option value="todos" ${activeStatusFilter === 'todos' ? 'selected' : ''}>Todos os Status</option>
                      <option value="aguardando" ${activeStatusFilter === 'aguardando' ? 'selected' : ''}>Aguardando</option>
                      <option value="em_atendimento" ${activeStatusFilter === 'em_atendimento' ? 'selected' : ''}>Em Atendimento</option>
                      <option value="finalizado" ${activeStatusFilter === 'finalizado' ? 'selected' : ''}>Finalizados</option>
                    </select>
                  </label>
                </div>
                <div class="fila-channel-filters" role="tablist" aria-label="Filtrar por canal">
                  <button type="button" class="${activeCanalFilter === 'todos' ? 'is-active' : ''}" data-fila-canal="todos">Todos</button>
                  <button type="button" class="${activeCanalFilter === 'online' ? 'is-active' : ''}" data-fila-canal="online">Online</button>
                  <button type="button" class="${activeCanalFilter === 'presencial' ? 'is-active' : ''}" data-fila-canal="presencial">Presencial</button>
                </div>
                <div class="fila-attendees-list">
                  ${renderQueueEntries({ entries: allEntries, entities, canManage })}
                </div>
              </section>
            </div>
          `
      }
    </div>
  `;
}

function openEntityForm(sessionId) {
  openModal({
    title: 'Adicionar Entidade em Terra',
    bodyHtml: `
      <form id="form-nova-entidade-fila" class="login-form">
        <div class="input-group">
          <label class="input-label" for="ent-nome">Nome da Entidade / Guia</label>
          <div class="input-box"><input id="ent-nome" type="text" required placeholder="Ex.: Caboclo Tupinambá" /></div>
        </div>
        <div class="input-group">
          <label class="input-label" for="ent-linha">Linha de Trabalho</label>
          <div class="input-box"><input id="ent-linha" type="text" placeholder="Ex.: Caboclos, Pretos Velhos" /></div>
        </div>
        <div class="input-group">
          <label class="input-label" for="ent-medium">Médium Responsável</label>
          <div class="input-box"><input id="ent-medium" type="text" placeholder="Nome do médium em trabalho" /></div>
        </div>
        <button type="submit" class="btn-primary">Adicionar Entidade à Gira</button>
      </form>
    `,
    onMount: (root, close) => {
      root.querySelector('#form-nova-entidade-fila')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const result = await supabaseService.addFilaGiraEntidade({
          sessaoId: sessionId,
          nome: root.querySelector('#ent-nome')?.value || '',
          linha: root.querySelector('#ent-linha')?.value || '',
          mediumResponsavel: root.querySelector('#ent-medium')?.value || ''
        });
        if (!result.ok) {
          showToast(result.error);
          return;
        }
        close();
        router.render();
        showToast(result.localOnlyWarning ? 'Entidade adicionada neste dispositivo.' : 'Entidade adicionada à fila.');
      });
    }
  });
}

function openAddPresentialForm(sessionId, entities) {
  openModal({
    title: 'Adicionar Consulente Presencial',
    bodyHtml: `
      <form id="form-fila-presencial" class="login-form">
        <div class="input-group">
          <label class="input-label" for="pres-nome">Nome do Consulente *</label>
          <div class="input-box"><input id="pres-nome" type="text" required placeholder="Nome completo" /></div>
        </div>
        <div class="input-group">
          <label class="input-label" for="pres-entidade">Entidade</label>
          <div class="input-box"><select id="pres-entidade"><option value="">Aguardando alocação</option>
            ${entities.map((entity) => `<option value="${escapeHtml(entity.id)}">${escapeHtml(entity.nome)}</option>`).join('')}
          </select></div>
        </div>
        <div class="input-group">
          <label class="input-label" for="pres-obs">Assunto / Observação</label>
          <div class="input-box"><input id="pres-obs" type="text" placeholder="Ex.: senha presencial" /></div>
        </div>
        <button type="submit" class="btn-primary">Registrar na Fila</button>
      </form>
    `,
    onMount: (root, close) => {
      root.querySelector('#form-fila-presencial')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const result = await supabaseService.enqueueConsulenteFilaGira({
          sessaoId: sessionId,
          consulenteNome: root.querySelector('#pres-nome')?.value || '',
          canal: 'presencial',
          entidadeId: root.querySelector('#pres-entidade')?.value || null,
          observacao: root.querySelector('#pres-obs')?.value || ''
        });
        if (!result.ok) {
          showToast(result.error);
          return;
        }
        close();
        router.render();
        showToast('Consulente presencial adicionado à fila.');
      });
    }
  });
}

export function bindFilaGiraEvents(container) {
  const user = store.state.user;
  const sessions = getSessionsForUser(user);
  const session = getSelectedSession(sessions);
  if (container.querySelector('#btn-fila-back')) {
    container.querySelector('#btn-fila-back').addEventListener('click', () => {
      router.navigate('public-area', { resetHistory: true });
    });
  }
  container.querySelector('#fila-session-selector')?.addEventListener('change', (event) => {
    selectFilaGiraSession(event.target.value);
    router.render();
  });
  container.querySelectorAll('[data-fila-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      activeTab = button.dataset.filaTab;
      router.render();
    });
  });
  container.querySelectorAll('[data-fila-canal]').forEach((button) => {
    button.addEventListener('click', () => {
      activeCanalFilter = button.dataset.filaCanal;
      router.render();
    });
  });
  container.querySelector('#fila-status-filter')?.addEventListener('change', (event) => {
    activeStatusFilter = event.target.value;
    router.render();
  });

  if (!session) {
    return;
  }

  const canManage =
    user?.perfil === 'admin' ||
    (user?.role === 'medium' && user.uid === session.cambonoId && user.status === 'ativo');
  const entities = getSessionEntries(session, store.state.filaGira.entidades).filter((entity) => entity.ativa);

  container.querySelector('#form-entrar-fila')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('[type="submit"]');
    button.disabled = true;
    const result = await supabaseService.enqueueConsulenteFilaGira({
      sessaoId: session.id,
      consulenteNome: container.querySelector('#fila-consulente-nome')?.value || '',
      canal: 'online',
      observacao: container.querySelector('#fila-consulente-obs')?.value || '',
      entidadeId: container.querySelector('#fila-consulente-entidade')?.value || null
    });
    if (!result.ok) {
      button.disabled = false;
      showToast(result.error);
      return;
    }
    router.render();
    showToast('Você entrou na fila de atendimento da gira.');
  });

  container.querySelector('#btn-add-presencial-fila')?.addEventListener('click', () => {
    openAddPresentialForm(session.id, entities);
  });
  container.querySelector('#btn-nova-entidade-fila')?.addEventListener('click', () => {
    openEntityForm(session.id);
  });
  container.querySelector('#btn-encerrar-fila')?.addEventListener('click', async () => {
    const result = await supabaseService.setFilaGiraSessionStatus(session.id, 'encerrada');
    if (!result.ok) {
      showToast(result.error);
      return;
    }
    router.render();
    showToast('Fila da gira encerrada.');
  });
  container.querySelector('#btn-reabrir-fila')?.addEventListener('click', async () => {
    const result = await supabaseService.setFilaGiraSessionStatus(session.id, 'aberta');
    if (!result.ok) {
      showToast(result.error);
      return;
    }
    router.render();
    showToast('Fila da gira reaberta.');
  });

  container.querySelectorAll('[data-fila-assign]').forEach((select) => {
    select.addEventListener('change', async () => {
      const result = await supabaseService.updateFilaGiraAttendance(select.dataset.filaAssign, {
        entidadeId: select.value || null
      });
      if (!result.ok) {
        showToast(result.error);
        return;
      }
      showToast(select.value ? 'Entidade alocada ao atendimento.' : 'Entidade removida do atendimento.');
      router.render();
    });
  });
  container.querySelectorAll('[data-fila-act]').forEach((button) => {
    button.addEventListener('click', async () => {
      const [id, status] = button.dataset.filaAct.split(':');
      const result = await supabaseService.updateFilaGiraAttendance(id, { status });
      if (!result.ok) {
        showToast(result.error);
        return;
      }
      showToast(status === 'finalizado' ? 'Atendimento finalizado.' : status === 'em_atendimento' ? 'Consulente chamado.' : 'Consulente retornou à fila.');
      router.render();
    });
  });
  if (!canManage) return;
}
