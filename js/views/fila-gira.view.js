import { store } from '../store.js';
import { supabaseService } from '../services/supabase.service.js';
import { router } from '../router.js';
import { openModal, showToast } from '../components/shell.js';
import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';

let activeCanalFilter = 'todos';
let activeStatusFilter = 'todos';

function getEntidadeMap() {
  const map = {};
  (store.state.filaGira?.entidades || []).forEach((e) => {
    map[e.id] = e;
  });
  return map;
}

function getStatusBadge(status) {
  if (status === 'em_atendimento') {
    return '<span class="badge badge--blue">Em atendimento</span>';
  }
  if (status === 'finalizado') {
    return '<span class="badge badge--green">Finalizado</span>';
  }
  return '<span class="badge badge--gold">Aguardando</span>';
}

export function renderFilaGiraView() {
  const user = store.state.user;
  const isStaff = user && ['admin', 'medium', 'pre_medium'].includes(user.perfil);
  const fila = store.state.filaGira || { sessaoAtiva: null, entidades: [], atendimentos: [] };
  const sessao = fila.sessaoAtiva;
  const entidades = fila.entidades || [];
  const entMap = getEntidadeMap();

  const allAtend = fila.atendimentos || [];
  const countAguardando = allAtend.filter((a) => a.status === 'aguardando').length;
  const countEmAtend = allAtend.filter((a) => a.status === 'em_atendimento').length;
  const countFinalizado = allAtend.filter((a) => a.status === 'finalizado').length;

  const filtered = allAtend.filter((a) => {
    if (activeCanalFilter !== 'todos' && a.canal !== activeCanalFilter) return false;
    if (activeStatusFilter !== 'todos' && a.status !== activeStatusFilter) return false;
    return true;
  });

  return `
    <div class="page-pad" id="fila-gira-root">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <h1 class="screen-heading" style="margin:0">
          <span style="color:var(--brand-brown);display:inline-flex">${icons.queue}</span>
          <span>Fila de Consulentes &amp; Quadro do Cambono</span>
        </h1>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${
            isStaff
              ? `<button type="button" class="btn-chip" id="btn-nova-entidade-fila">${icons.plus} Entidade em Terra</button>
                 <button type="button" class="btn-chip btn-chip--primary" id="btn-add-presencial-fila">${icons.plus} Consulente Presencial</button>`
              : ''
          }
        </div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
          <div>
            <div style="font-weight:700;font-size:1rem;color:var(--brand-brown-dark)">${escapeHtml(sessao?.titulo || 'Gira da Casa')}</div>
            <div class="text-muted" style="font-size:0.8rem">
              Data: ${escapeHtml(sessao?.data || '-')} • Limite Online: ${escapeHtml(sessao?.limiteOnline || '19:30')} • Presencial (Cambono): ${escapeHtml(sessao?.limitePresencial || '20:00')}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${
              sessao?.status === 'aberta'
                ? '<span class="badge badge--green">Fila Aberta</span>'
                : '<span class="badge badge--red">Fila Encerrada</span>'
            }
            ${
              user?.perfil === 'admin'
                ? sessao?.status === 'aberta'
                  ? `<button type="button" class="btn-chip btn-chip--danger" id="btn-encerrar-fila">Encerrar Fila</button>`
                  : `<button type="button" class="btn-chip btn-chip--primary" id="btn-reabrir-fila">Abrir Fila da Gira</button>`
                : ''
            }
          </div>
        </div>
      </div>

      <div class="grid-3">
        <div class="card kpi-card">
          <span class="text-muted" style="font-size:0.75rem">Aguardando</span>
          <strong class="kpi-value" style="color:var(--brand-gold)">${countAguardando}</strong>
        </div>
        <div class="card kpi-card">
          <span class="text-muted" style="font-size:0.75rem">Em Atendimento</span>
          <strong class="kpi-value" style="color:var(--brand-blue)">${countEmAtend}</strong>
        </div>
        <div class="card kpi-card">
          <span class="text-muted" style="font-size:0.75rem">Finalizados</span>
          <strong class="kpi-value" style="color:var(--success)">${countFinalizado}</strong>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <strong style="font-size:0.9rem">Entidades em Trabalho na Gira (${entidades.length})</strong>
          <span class="text-muted" style="font-size:0.75rem">Alocação dinâmica em tempo real</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${
            entidades.length > 0
              ? entidades
                  .map((ent) => {
                    const qtd = allAtend.filter((a) => a.entidadeId === ent.id && a.status !== 'finalizado').length;
                    return `<span class="badge badge--brown">${escapeHtml(ent.nome)}${ent.mediumResponsavel ? ` (${escapeHtml(ent.mediumResponsavel)})` : ''} • ${qtd} na fila</span>`;
                  })
                  .join('')
              : '<span class="text-muted" style="font-size:0.82rem">Nenhuma entidade cadastrada nesta gira ainda.</span>'
          }
        </div>
      </div>

      ${
        sessao?.status === 'aberta'
          ? `<div class="card">
              <strong style="font-size:0.92rem;display:block;margin-bottom:8px">Entrar na Fila de Atendimento (Online)</strong>
              <form id="form-entrar-fila" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;align-items:end">
                <div class="input-group" style="margin:0">
                  <label class="input-label" for="fila-consulente-nome">Nome do Consulente</label>
                  <div class="input-box"><input id="fila-consulente-nome" type="text" placeholder="Seu nome completo" required /></div>
                </div>
                <div class="input-group" style="margin:0">
                  <label class="input-label" for="fila-consulente-obs">Assunto / Observação</label>
                  <div class="input-box"><input id="fila-consulente-obs" type="text" placeholder="Ex.: Orientação / Passe" /></div>
                </div>
                <button type="submit" class="btn-primary" style="height:44px">Entrar na Fila</button>
              </form>
            </div>`
          : ''
      }

      <div class="filter-tabs" role="tablist" aria-label="Filtrar fila por status">
        <button type="button" class="filter-tab ${activeStatusFilter === 'todos' ? 'is-active' : ''}" data-fila-status="todos">Todos (${allAtend.length})</button>
        <button type="button" class="filter-tab ${activeStatusFilter === 'aguardando' ? 'is-active' : ''}" data-fila-status="aguardando">Aguardando (${countAguardando})</button>
        <button type="button" class="filter-tab ${activeStatusFilter === 'em_atendimento' ? 'is-active' : ''}" data-fila-status="em_atendimento">Em Atendimento (${countEmAtend})</button>
        <button type="button" class="filter-tab ${activeStatusFilter === 'finalizado' ? 'is-active' : ''}" data-fila-status="finalizado">Finalizados (${countFinalizado})</button>
      </div>

      <div class="filter-tabs" role="tablist" aria-label="Filtrar fila por canal">
        <button type="button" class="filter-tab ${activeCanalFilter === 'todos' ? 'is-active' : ''}" data-fila-canal="todos">Todos Canais</button>
        <button type="button" class="filter-tab ${activeCanalFilter === 'online' ? 'is-active' : ''}" data-fila-canal="online">Online</button>
        <button type="button" class="filter-tab ${activeCanalFilter === 'presencial' ? 'is-active' : ''}" data-fila-canal="presencial">Presencial (Cambono)</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px">
        ${
          filtered.length > 0
            ? filtered
                .map((item) => {
                  const ent = item.entidadeId ? entMap[item.entidadeId] : null;
                  return `
                    <div class="card" style="display:flex;flex-direction:column;gap:8px">
                      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap">
                        <div>
                          <div style="font-weight:700;font-size:0.95rem">#${escapeHtml(String(item.ordem))} — ${escapeHtml(item.consulenteNome)}</div>
                          <div class="text-muted" style="font-size:0.78rem">
                            Canal: <strong>${item.canal === 'online' ? 'Online' : 'Presencial'}</strong> • Entrada: ${escapeHtml(item.criadoEm || '-')}
                            ${ent ? ` • Guia: <strong>${escapeHtml(ent.nome)}</strong>` : ' • <em>Sem guia alocado</em>'}
                          </div>
                          ${item.observacao ? `<div style="font-size:0.82rem;margin-top:4px">${escapeHtml(item.observacao)}</div>` : ''}
                        </div>
                        <div>${getStatusBadge(item.status)}</div>
                      </div>
                      ${
                        isStaff
                          ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding-top:6px;border-top:1px solid var(--border-soft)">
                              <select class="input-box" style="padding:6px 10px;min-height:34px;width:auto" data-fila-assign="${escapeHtml(item.id)}">
                                <option value="">Alocar / Remanejar Guia...</option>
                                ${entidades
                                  .map(
                                    (e) =>
                                      `<option value="${escapeHtml(e.id)}" ${item.entidadeId === e.id ? 'selected' : ''}>${escapeHtml(e.nome)}</option>`
                                  )
                                  .join('')}
                              </select>
                              ${
                                item.status !== 'em_atendimento'
                                  ? `<button type="button" class="btn-chip btn-chip--primary" data-fila-act="${escapeHtml(item.id)}:em_atendimento">Chamar / Atender</button>`
                                  : ''
                              }
                              ${
                                item.status !== 'finalizado'
                                  ? `<button type="button" class="btn-chip btn-chip--success" data-fila-act="${escapeHtml(item.id)}:finalizado">Finalizar</button>`
                                  : `<button type="button" class="btn-chip" data-fila-act="${escapeHtml(item.id)}:aguardando">Retornar à Fila</button>`
                              }
                            </div>`
                          : ''
                      }
                    </div>
                  `;
                })
                .join('')
            : `<div class="card"><span class="text-muted">Nenhum consulente encontrado para o filtro selecionado.</span></div>`
        }
      </div>
    </div>
  `;
}

export function bindFilaGiraEvents(container) {
  container.querySelectorAll('[data-fila-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStatusFilter = btn.dataset.filaStatus;
      router.render();
    });
  });

  container.querySelectorAll('[data-fila-canal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCanalFilter = btn.dataset.filaCanal;
      router.render();
    });
  });

  container.querySelector('#form-entrar-fila')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nome = container.querySelector('#fila-consulente-nome')?.value || '';
    const obs = container.querySelector('#fila-consulente-obs')?.value || '';
    const res = await supabaseService.enqueueConsulenteFilaGira({
      consulenteNome: nome,
      canal: 'online',
      observacao: obs
    });
    if (!res.ok) {
      showToast(res.error || 'Não foi possível entrar na fila.');
      return;
    }
    showToast('Você entrou na fila de atendimento da gira.');
    router.render();
  });

  container.querySelector('#btn-add-presencial-fila')?.addEventListener('click', () => {
    const ents = store.state.filaGira?.entidades || [];
    openModal({
      title: 'Adicionar Consulente Presencial (Cambono)',
      bodyHtml: `
        <form id="form-fila-presencial" style="display:flex;flex-direction:column;gap:12px">
          <div class="input-group">
            <label class="input-label" for="pres-nome">Nome do Consulente</label>
            <div class="input-box"><input id="pres-nome" type="text" required placeholder="Nome completo" /></div>
          </div>
          <div class="input-group">
            <label class="input-label" for="pres-entidade">Guia / Entidade Inicial</label>
            <div class="input-box">
              <select id="pres-entidade">
                <option value="">Aguardando alocação</option>
                ${ents.map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.nome)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label" for="pres-obs">Observação do Cambono</label>
            <div class="input-box"><input id="pres-obs" type="text" placeholder="Ex.: Prioridade / Acompanhante" /></div>
          </div>
          <button type="submit" class="btn-primary">Registrar na Fila Presencial</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#form-fila-presencial')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const nome = root.querySelector('#pres-nome')?.value || '';
          const entidadeId = root.querySelector('#pres-entidade')?.value || null;
          const observacao = root.querySelector('#pres-obs')?.value || '';
          const res = await supabaseService.enqueueConsulenteFilaGira({
            consulenteNome: nome,
            canal: 'presencial',
            entidadeId: entidadeId || null,
            observacao
          });
          if (!res.ok) {
            showToast(res.error || 'Erro ao adicionar.');
            return;
          }
          close();
          showToast('Consulente presencial adicionado à fila.');
          router.render();
        });
      }
    });
  });

  container.querySelector('#btn-nova-entidade-fila')?.addEventListener('click', () => {
    openModal({
      title: 'Cadastrar Entidade em Terra na Gira',
      bodyHtml: `
        <form id="form-nova-entidade-fila" style="display:flex;flex-direction:column;gap:12px">
          <div class="input-group">
            <label class="input-label" for="ent-nome">Nome da Entidade / Guia</label>
            <div class="input-box"><input id="ent-nome" type="text" required placeholder="Ex.: Caboclo Tupinambá / Preto Velho Pai Tomé" /></div>
          </div>
          <div class="input-group">
            <label class="input-label" for="ent-linha">Linha de Trabalho</label>
            <div class="input-box"><input id="ent-linha" type="text" placeholder="Ex.: Caboclos, Pretos Velhos, Baianos..." /></div>
          </div>
          <div class="input-group">
            <label class="input-label" for="ent-medium">Médium Responsável</label>
            <div class="input-box"><input id="ent-medium" type="text" placeholder="Nome do médium em trabalho" /></div>
          </div>
          <button type="submit" class="btn-primary">Adicionar Entidade à Gira</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#form-nova-entidade-fila')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const nome = root.querySelector('#ent-nome')?.value || '';
          const linha = root.querySelector('#ent-linha')?.value || '';
          const mediumResponsavel = root.querySelector('#ent-medium')?.value || '';
          const res = await supabaseService.addFilaGiraEntidade({ nome, linha, mediumResponsavel });
          if (!res.ok) {
            showToast(res.error || 'Informe o nome da entidade.');
            return;
          }
          close();
          showToast('Entidade disponibilizada no quadro da gira.');
          router.render();
        });
      }
    });
  });

  container.querySelector('#btn-encerrar-fila')?.addEventListener('click', () => {
    store.encerrarSessaoFilaGira();
    showToast('Fila da gira encerrada.');
    router.render();
  });

  container.querySelector('#btn-reabrir-fila')?.addEventListener('click', () => {
    openModal({
      title: 'Abrir Nova Fila de Atendimento da Gira',
      bodyHtml: `
        <form id="form-abrir-fila" style="display:flex;flex-direction:column;gap:12px">
          <div class="input-group">
            <label class="input-label" for="sess-titulo">Título da Gira</label>
            <div class="input-box"><input id="sess-titulo" type="text" required value="Gira de Pretos Velhos e Almas" /></div>
          </div>
          <div class="input-group">
            <label class="input-label" for="sess-lim-on">Limite Fila Online</label>
            <div class="input-box"><input id="sess-lim-on" type="text" value="19:30" /></div>
          </div>
          <div class="input-group">
            <label class="input-label" for="sess-lim-pres">Limite Fila Presencial (Cambono)</label>
            <div class="input-box"><input id="sess-lim-pres" type="text" value="20:00" /></div>
          </div>
          <button type="submit" class="btn-primary">Abrir Fila</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#form-abrir-fila')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          await supabaseService.saveFilaGiraSession({
            titulo: root.querySelector('#sess-titulo')?.value || 'Gira da Casa',
            limiteOnline: root.querySelector('#sess-lim-on')?.value || '19:30',
            limitePresencial: root.querySelector('#sess-lim-pres')?.value || '20:00'
          });
          close();
          showToast('Fila da gira aberta.');
          router.render();
        });
      }
    });
  });

  container.querySelectorAll('[data-fila-assign]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const id = sel.dataset.filaAssign;
      const entidadeId = sel.value || null;
      store.atualizarAtendimentoFilaGira(id, { entidadeId });
      showToast(entidadeId ? 'Guia alocado / remanejado em tempo real.' : 'Guia removido do atendimento.');
      router.render();
    });
  });

  container.querySelectorAll('[data-fila-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [id, status] = btn.dataset.filaAct.split(':');
      store.atualizarAtendimentoFilaGira(id, { status });
      showToast('Status do atendimento atualizado.');
      router.render();
    });
  });
}
