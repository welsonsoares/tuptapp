import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, formatDateBR } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from '../components/shell.js';

const viewState = {
  mainTab: 'mediuns', // 'mediuns' | 'barcos' | 'interessados'
  statusFilter: 'ativos', // 'ativos' | 'inativos' | 'pre_mediuns' | 'todos'
  searchQuery: ''
};

const OBRIGACAO_LABELS = {
  buzios: 'Jogo de Búzios',
  anjo_guarda: 'Firmeza de Anjo da Guarda',
  batismo: 'Batismo na Umbanda',
  coroacao: 'Coroação',
  outro: 'Outra Obrigação'
};

function filterMediums(mediums) {
  const q = viewState.searchQuery.trim().toLowerCase();
  return mediums.filter((m) => {
    if (viewState.statusFilter === 'ativos' && (m.status !== 'ativo' || m.role === 'pre_medium')) {
      return false;
    }
    if (viewState.statusFilter === 'inativos' && m.status !== 'inativo') {
      return false;
    }
    if (viewState.statusFilter === 'pre_mediuns' && m.role !== 'pre_medium') {
      return false;
    }
    if (q) {
      const hay = `${m.nome} ${m.funcao} ${m.email}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderStatusBadge(m) {
  if (m.status === 'inativo') {
    return `<span class="badge badge--inativo">Inativo</span>`;
  }
  if (m.role === 'pre_medium') {
    return `<span class="badge badge--pre">Pré-Médium</span>`;
  }
  if (m.role === 'admin') {
    return `<span class="badge badge--pendente">Direção</span>`;
  }
  return `<span class="badge badge--pago">Ativo</span>`;
}

function renderMediunsTab() {
  const filtered = filterMediums(store.state.mediums);
  const countAtivos = store.state.mediums.filter((m) => m.status === 'ativo' && m.role !== 'pre_medium').length;
  const countInativos = store.state.mediums.filter((m) => m.status === 'inativo').length;
  const countPre = store.state.mediums.filter((m) => m.role === 'pre_medium').length;

  return `
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
      <div class="filter-tabs">
        <button type="button" class="filter-tab ${viewState.statusFilter === 'ativos' ? 'is-active' : ''}" data-med-filter="ativos">
          Ativos (${countAtivos})
        </button>
        <button type="button" class="filter-tab ${viewState.statusFilter === 'inativos' ? 'is-active' : ''}" data-med-filter="inativos">
          Inativos (${countInativos})
        </button>
        <button type="button" class="filter-tab ${viewState.statusFilter === 'pre_mediuns' ? 'is-active' : ''}" data-med-filter="pre_mediuns">
          Pré-Médiuns (${countPre})
        </button>
        <button type="button" class="filter-tab ${viewState.statusFilter === 'todos' ? 'is-active' : ''}" data-med-filter="todos">
          Todos (${store.state.mediums.length})
        </button>
      </div>

      <button type="button" class="btn-chip btn-chip--primary" id="btn-new-medium">
        ${icons.userPlus}
        <span>Novo Médium / Pré-Médium</span>
      </button>
    </div>

    <div class="input-box" style="max-width:420px">
      <span class="input-icon">${icons.search}</span>
      <input id="medium-search-input" type="search" placeholder="Buscar por nome, função ou e-mail..." value="${escapeHtml(viewState.searchQuery)}" />
    </div>

    <div class="card-soft" style="font-size:0.8rem;color:var(--text-secondary)">
      <strong>Regra de Preservação:</strong> Médiuns nunca são excluídos. Ao alternar para <strong>Inativo</strong>, o acesso à Apostila Digital e aos comunicados internos é bloqueado imediatamente, mantendo 100% do histórico espiritual e financeiro.
    </div>

    <div class="responsive-cards-grid">
      ${
        filtered.length > 0
          ? filtered
              .map(
                (m) => `
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
            <div style="display:flex;align-items:center;gap:12px;min-width:0">
              <span class="avatar-circle">${escapeHtml((m.nome || 'M').charAt(0))}</span>
              <div style="min-width:0">
                <div style="font-weight:800;font-size:0.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(m.nome)}</div>
                <div style="font-size:0.78rem;color:var(--text-secondary)">${escapeHtml(m.funcao)} · ${formatBRL(m.valorPadrao)} (dia ${m.vencimentoDia})</div>
              </div>
            </div>
            ${renderStatusBadge(m)}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="btn-chip btn-chip--primary" data-open-ficha="${escapeHtml(m.id)}">
              ${icons.note}
              <span>Ficha &amp; Obrigações</span>
            </button>
            ${
              m.role !== 'admin'
                ? `
              <button type="button" class="btn-chip ${m.status === 'ativo' ? 'btn-chip--danger' : 'btn-chip--success'}" data-toggle-status="${escapeHtml(m.id)}">
                <span>${m.status === 'ativo' ? 'Inativar' : 'Reativar'}</span>
              </button>
            `
                : ''
            }
          </div>
        </div>
      `
              )
              .join('')
          : `<div class="empty-state-box">Nenhum integrante encontrado neste filtro.</div>`
      }
    </div>
  `;
}

function renderBarcosTab() {
  const { barcos } = store.state;
  return `
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
      <p style="margin:0;font-size:0.86rem;color:var(--text-secondary)">
        Gerencie turmas de Búzios de entrada, lista de materiais e converta Pré-Médiuns para Médiuns Ativos.
      </p>
      <button type="button" class="btn-chip btn-chip--primary" id="btn-new-barco">
        ${icons.sparkles}
        <span>Novo Barco de Búzios</span>
      </button>
    </div>

    <div class="list-stack">
      ${
        barcos.length > 0
          ? barcos
              .map(
                (b) => `
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div>
              <strong style="font-size:1.02rem">${escapeHtml(b.nome_barco)}</strong>
              <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:2px">
                Jogo previsto: ${formatDateBR(b.data_jogo)} · Valor: <strong>${formatBRL(b.valor)}</strong>
              </div>
            </div>
            <span class="badge ${b.status === 'concluido' ? 'badge--pago' : 'badge--info'}">
              ${b.status === 'concluido' ? 'Concluído' : 'Aberto'}
            </span>
          </div>

          ${
            b.lista_materiais
              ? `<div class="obs-box"><strong>Lista de materiais:</strong> ${escapeHtml(b.lista_materiais)}</div>`
              : ''
          }

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <strong style="font-size:0.86rem">Participantes (${(b.participantes || []).length})</strong>
            <button type="button" class="btn-chip" data-add-participante="${escapeHtml(b.id)}">
              ${icons.userPlus}
              <span>Adicionar Participante</span>
            </button>
          </div>

          <div class="list-stack">
            ${
              (b.participantes || []).length > 0
                ? b.participantes
                    .map((p) => {
                      const med = p.profile_id ? store.state.mediums.find((m) => m.id === p.profile_id) : null;
                      const isAlreadyMedium = med?.role === 'medium' && med?.status === 'ativo';
                      return `
                <div class="row-item" style="flex-wrap:wrap">
                  <div>
                    <div style="font-weight:800;font-size:0.9rem">${escapeHtml(p.nome)}</div>
                    <div style="font-size:0.78rem;color:var(--text-secondary)">
                      Pago: ${formatBRL(p.valor_pago)} · ${p.confirmado ? 'Confirmado' : 'Aguardando confirmação'}
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px">
                    ${
                      isAlreadyMedium
                        ? `<span class="badge badge--pago">${icons.check} Médium Ativo</span>`
                        : `<button type="button" class="btn-chip btn-chip--success" data-convert-medium="${escapeHtml(b.id)}:${escapeHtml(p.id)}">
                            Converter Pré-Médium → Médium Ativo
                           </button>`
                    }
                  </div>
                </div>
              `;
                    })
                    .join('')
                : `<div class="empty-state-box">Nenhum participante vinculado a este barco ainda.</div>`
            }
          </div>
        </div>
      `
              )
              .join('')
          : `<div class="empty-state-box">Nenhum barco de búzios cadastrado.</div>`
      }
    </div>
  `;
}

function renderInteressadosTab() {
  const { preCadastros } = store.state;
  return `
    <p style="margin:0;font-size:0.86rem;color:var(--text-secondary)">
      Solicitações enviadas pelo formulário público <strong>"Quero entrar para a casa"</strong>.
    </p>
    <div class="responsive-cards-grid">
      ${
        preCadastros.length > 0
          ? preCadastros
              .map(
                (p) => `
        <div class="card" style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong>${escapeHtml(p.nome)}</strong>
            <span class="badge ${p.status === 'em_barco' ? 'badge--pago' : 'badge--pendente'}">
              ${p.status === 'em_barco' ? 'Em Barco' : p.status === 'arquivado' ? 'Arquivado' : 'Pendente'}
            </span>
          </div>
          <div style="font-size:0.82rem;color:var(--text-secondary)">
            <div><strong>Telefone:</strong> ${escapeHtml(p.telefone)}</div>
            ${p.email ? `<div><strong>E-mail:</strong> ${escapeHtml(p.email)}</div>` : ''}
            <div><strong>Enviado em:</strong> ${formatDateBR(p.created_at)}</div>
          </div>
          ${p.mensagem ? `<div class="card-soft" style="font-size:0.82rem">${escapeHtml(p.mensagem)}</div>` : ''}
        </div>
      `
              )
              .join('')
          : `<div class="empty-state-box">Nenhum pré-cadastro recebido ainda.</div>`
      }
    </div>
  `;
}


let presencaDataSelecionada = new Date().toISOString().slice(0, 10);
let presencaTituloSelecionado = 'Gira da Casa';

function renderFrequenciaTab() {
  const ativos = store.state.mediums.filter((m) => m.status === 'ativo' && m.role !== 'consulente');
  const registros = store.state.presencaGiras || [];
  const sessoesSet = new Set(registros.map((r) => `${r.dataGira}|${r.tituloGira}`));
  const totalSessoes = Math.max(1, sessoesSet.size);

  return `
    <div class="list-stack">
      <div class="card" style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <strong style="font-size:0.95rem">Chamada de Presença na Gira / Trabalho</strong>
            <div class="text-muted" style="font-size:0.78rem">Registre presença, falta justificada ou falta não justificada dos médiuns ativos.</div>
          </div>
          <span class="badge badge--info">${sessoesSet.size} gira(s) registrada(s)</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
          <div class="input-group" style="margin:0">
            <label class="input-label" for="pres-gira-data">Data da Gira</label>
            <div class="input-box"><input id="pres-gira-data" type="date" value="${escapeHtml(presencaDataSelecionada)}" /></div>
          </div>
          <div class="input-group" style="margin:0">
            <label class="input-label" for="pres-gira-titulo">Trabalho / Linha da Gira</label>
            <div class="input-box"><input id="pres-gira-titulo" type="text" value="${escapeHtml(presencaTituloSelecionado)}" placeholder="Ex.: Gira de Pretos Velhos" /></div>
          </div>
        </div>

        <div class="list-stack" style="gap:8px">
          ${ativos
            .map((m) => {
              const regAtual = registros.find(
                (r) =>
                  r.dataGira === presencaDataSelecionada &&
                  r.tituloGira === presencaTituloSelecionado &&
                  r.mediumId === m.id
              );
              const medRegs = registros.filter((r) => r.mediumId === m.id);
              const presCount = medRegs.filter((r) => r.status === 'presente').length;
              const pct = medRegs.length > 0 ? Math.round((presCount / medRegs.length) * 100) : 100;
              const statusAtual = regAtual?.status || '';

              return `
                <div class="card-soft" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                  <div>
                    <strong>${escapeHtml(m.nome)}</strong>
                    <div class="text-muted" style="font-size:0.76rem">
                      Frequência histórica: <strong>${pct}%</strong> (${presCount}/${Math.max(medRegs.length, 1)} giras)
                      ${regAtual?.justificativa ? ` • Justificativa: <em>${escapeHtml(regAtual.justificativa)}</em>` : ''}
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button type="button" class="btn-chip ${statusAtual === 'presente' ? 'btn-chip--success' : ''}" data-pres-mark="${escapeHtml(m.id)}:presente">Presente</button>
                    <button type="button" class="btn-chip ${statusAtual === 'justificado' ? 'btn-chip--primary' : ''}" data-pres-mark="${escapeHtml(m.id)}:justificado">Justificada</button>
                    <button type="button" class="btn-chip ${statusAtual === 'falta' ? 'btn-chip--danger' : ''}" data-pres-mark="${escapeHtml(m.id)}:falta">Falta</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}

export function renderMediunsView() {
  if (store.state.user?.perfil !== 'admin') {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Acesso Restrito</strong>
          <p style="margin:8px 0 0">A gestão de médiuns, obrigações espirituais e barcos de búzios é exclusiva da Direção.</p>
        </div>
      </div>
    `;
  }

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.users}</span>
        <span>Gestão de Médiuns, Obrigações e Barcos</span>
      </h1>

      <div class="filter-tabs">
        <button type="button" class="filter-tab ${viewState.mainTab === 'mediuns' ? 'is-active' : ''}" data-main-tab="mediuns">
          Médiuns (${store.state.mediums.length})
        </button>
        <button type="button" class="filter-tab ${viewState.mainTab === 'barcos' ? 'is-active' : ''}" data-main-tab="barcos">
          Barcos de Búzios (${store.state.barcos.length})
        </button>
        <button type="button" class="filter-tab ${viewState.mainTab === 'frequencia' ? 'is-active' : ''}" data-main-tab="frequencia">
          Frequência em Giras
        </button>
        <button type="button" class="filter-tab ${viewState.mainTab === 'interessados' ? 'is-active' : ''}" data-main-tab="interessados">
          Pré-Cadastros (${store.state.preCadastros.length})
        </button>
      </div>

      ${viewState.mainTab === 'mediuns' ? renderMediunsTab() : ''}
      ${viewState.mainTab === 'barcos' ? renderBarcosTab() : ''}
      ${viewState.mainTab === 'frequencia' ? renderFrequenciaTab() : ''}
      ${viewState.mainTab === 'interessados' ? renderInteressadosTab() : ''}
    </div>
  `;
}

function normalizePhoneWa(tel) {
  const digits = String(tel || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

function getAppPublicUrl() {
  try {
    return window.location.href.split('#')[0].split('?')[0];
  } catch {
    return 'https://tuptapp.netlify.app/';
  }
}

function showCredentialsModal(nome, creds) {
  const appUrl = getAppPublicUrl();
  const waDigits = normalizePhoneWa(creds.telefone || '');
  const shareMsg =
    `Axé, ${nome}! Seu acesso ao aplicativo TUPTAPP (Tenda de Umbanda Pai Tomé das Almas) foi criado.\n\n` +
    `🔗 Link de acesso: ${appUrl}\n` +
    `📧 Login (E-mail): ${creds.email}\n` +
    `🔑 Senha inicial: ${creds.password}\n\n` +
    `Recomendamos alterar ou guardar sua senha após o primeiro acesso.`;
  const emailSubject = 'Acesso ao TUPTAPP — Dados de Login';
  const mailtoHref = `mailto:${encodeURIComponent(creds.email)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(shareMsg)}`;
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(shareMsg)}`
    : `https://wa.me/?text=${encodeURIComponent(shareMsg)}`;

  openModal({
    title: 'Acesso do Médium Gerado ✓',
    bodyHtml: `
      <div class="list-stack">
        <p style="margin:0;font-size:0.86rem;color:var(--text-secondary)">
          Usuário e senha criados para <strong>${escapeHtml(nome)}</strong>. Envie os dados abaixo diretamente por <strong>WhatsApp</strong> ou <strong>E-mail</strong>:
        </p>
        <div class="card-soft" style="display:flex;flex-direction:column;gap:6px;font-size:0.86rem">
          <div><strong>Link do App:</strong> <span style="word-break:break-all">${escapeHtml(appUrl)}</span></div>
          <div><strong>E-mail (Login):</strong> ${escapeHtml(creds.email)}</div>
          <div><strong>Senha Inicial:</strong> <code style="font-size:0.95rem;font-weight:700">${escapeHtml(creds.password)}</code></div>
          ${waDigits ? `<div><strong>WhatsApp destino:</strong> +${escapeHtml(waDigits)}</div>` : ''}
        </div>
        ${
          creds.needsEmailConfirm
            ? `<div style="font-size:0.78rem;color:var(--brand-brown-dark)">
                Obs.: O Supabase Auth também enviou um e-mail automático de confirmação para <strong>${escapeHtml(creds.email)}</strong>. Caso a confirmação de e-mail esteja ativa no projeto, o médium deve clicar no link recebido antes do primeiro login.
              </div>`
            : ''
        }
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <a class="btn-chip btn-chip--primary" href="${waHref}" target="_blank" rel="noopener">
            Enviar por WhatsApp${waDigits ? '' : ' (Escolher Contato)'}
          </a>
          <a class="btn-chip btn-chip--primary" href="${mailtoHref}">
            Enviar por E-mail
          </a>
          <button type="button" class="btn-chip" id="btn-copy-creds">${icons.copy} Copiar Mensagem</button>
        </div>
      </div>
    `,
    onMount: (root) => {
      root.querySelector('#btn-copy-creds')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(shareMsg);
          showToast('Mensagem com link, login e senha copiada!');
        } catch {
          showToast('Copie manualmente os dados acima.');
        }
      });
    }
  });
}

function openMediumFichaModal(mediumId, activeTab = 'dados') {
  const m = store.state.mediums.find((item) => item.id === mediumId);
  if (!m) return;

  const obrigacoes = store.state.obrigacoes.filter((o) => o.medium_id === m.id);
  const termos = store.state.termosAssinados.filter((t) => t.profile_id === m.id);

  openModal({
    title: `Ficha: ${escapeHtml(m.nome)}`,
    bodyHtml: `
      <div class="list-stack">
        <div class="filter-tabs">
          <button type="button" class="filter-tab ${activeTab === 'dados' ? 'is-active' : ''}" data-ficha-tab="dados">Dados &amp; Orixás</button>
          <button type="button" class="filter-tab ${activeTab === 'apostilas' ? 'is-active' : ''}" data-ficha-tab="apostilas">Apostilas PDF</button>
          <button type="button" class="filter-tab ${activeTab === 'obrigacoes' ? 'is-active' : ''}" data-ficha-tab="obrigacoes">Obrigações (${obrigacoes.length})</button>
          <button type="button" class="filter-tab ${activeTab === 'termos' ? 'is-active' : ''}" data-ficha-tab="termos">Termos (${termos.length})</button>
        </div>

        <div data-ficha-panel="dados" style="${activeTab === 'dados' ? '' : 'display:none'}">
          <form id="ficha-dados-form" class="login-form">
            ${
              String(m.id).startsWith('med-')
                ? `<div class="card-soft" style="border-left:4px solid var(--brand-gold);font-size:0.8rem">
                    <strong>Cadastro sem login vinculado:</strong> Preencha o <strong>E-mail de Acesso</strong> e a <strong>Senha Inicial</strong> abaixo para gerar o usuário no Supabase e liberar o acesso ao perfil deste médium.
                  </div>`
                : ''
            }
            <div class="input-group">
              <label class="input-label">Nome</label>
              <div class="input-box"><input id="ficha-nome" type="text" value="${escapeHtml(m.nome)}" required /></div>
            </div>
            <div class="input-group">
              <label class="input-label">E-mail de Acesso (Login)</label>
              <div class="input-box"><input id="ficha-email" type="email" value="${escapeHtml(m.email || '')}" placeholder="email@dominio.com" /></div>
            </div>
            ${
              String(m.id).startsWith('med-')
                ? `<div class="input-group">
                    <label class="input-label">Senha Inicial de Acesso (mín. 6 caracteres)</label>
                    <div class="input-box"><input id="ficha-senha-inicial" type="text" value="Tupta@${Math.floor(1000 + Math.random() * 9000)}" placeholder="Ex.: Tupta@2026" /></div>
                  </div>`
                : ''
            }
            <div class="input-group">
              <label class="input-label">Telefone</label>
              <div class="input-box"><input id="ficha-tel" type="text" value="${escapeHtml(m.telefone || '')}" /></div>
            </div>
            <div class="input-group">
              <label class="input-label">Função na Casa</label>
              <div class="input-box"><input id="ficha-funcao" type="text" value="${escapeHtml(m.funcao || '')}" /></div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
              <div class="input-group">
                <label class="input-label">Mensalidade (R$)</label>
                <div class="input-box"><input id="ficha-valor" type="number" step="0.01" value="${Number(m.valorPadrao || 100)}" /></div>
              </div>
              <div class="input-group">
                <label class="input-label">Dia Vencimento</label>
                <div class="input-box"><input id="ficha-venc" type="number" min="1" max="31" value="${Number(m.vencimentoDia || 10)}" /></div>
              </div>
            </div>
            <div class="input-group">
              <label class="input-label">Orixá de Frente</label>
              <div class="input-box"><input id="ficha-frente" type="text" value="${escapeHtml(m.orixas_guias?.frente || '')}" /></div>
            </div>
            <div class="input-group">
              <label class="input-label">Guia Chefe / Mentor</label>
              <div class="input-box"><input id="ficha-guia" type="text" value="${escapeHtml(m.orixas_guias?.guiaChefe || '')}" /></div>
            </div>
            <button type="submit" class="btn-primary btn-primary--centered">Salvar Alterações</button>
            ${
              !String(m.id).startsWith('med-') && m.email
                ? `<button type="button" class="btn-chip" id="btn-ficha-enviar-acesso" style="width:100%;justify-content:center;margin-top:4px">
                    Enviar Dados de Acesso / Redefinição por WhatsApp ou E-mail
                  </button>`
                : ''
            }
          </form>
        </div>

        <div data-ficha-panel="apostilas" style="${activeTab === 'apostilas' ? '' : 'display:none'}">
          <div class="list-stack">
            <p style="margin:0;font-size:0.82rem;color:var(--text-secondary)">
              Marque quais apostilas oficiais da T.U.P.T.A. este médium está autorizado a ler e baixar:
            </p>
            ${(store.state.apostilasPdf || [])
              .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
              .map((ap) => {
                const isLib = store.hasApostilaAccess(ap.id, m.id);
                const signed = termos.find((t) => t.tipo_termo === `apostila_pdf_${ap.slug}` && t.aceito);
                return `
                  <div class="card-soft" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
                    <div style="flex:1;min-width:190px">
                      <strong style="font-size:0.88rem">${escapeHtml(ap.titulo)}</strong>
                      <div style="font-size:0.76rem;color:var(--text-secondary);margin-top:2px">
                        ${signed ? `Termo assinado em ${formatDateBR(signed.assinado_em)}` : 'Termo de download ainda não assinado'}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="btn-chip ${isLib ? 'btn-chip--danger' : 'btn-chip--primary'}"
                      data-ficha-toggle-ap="${escapeHtml(ap.id)}:${isLib ? '0' : '1'}"
                    >
                      <span>${isLib ? 'Revogar' : 'Liberar'}</span>
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>

        <div data-ficha-panel="obrigacoes" style="${activeTab === 'obrigacoes' ? '' : 'display:none'}">
          <div class="list-stack" style="margin-bottom:14px">
            ${
              obrigacoes.length > 0
                ? obrigacoes
                    .map(
                      (o) => `
                <div class="card-soft">
                  <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                    <strong>${escapeHtml(OBRIGACAO_LABELS[o.tipo] || o.tipo)}</strong>
                    <span class="badge badge--info">${formatDateBR(o.data_realizacao)}</span>
                  </div>
                  ${o.observacoes ? `<p style="margin:6px 0 0;font-size:0.82rem;color:var(--text-secondary)">${escapeHtml(o.observacoes)}</p>` : ''}
                </div>
              `
                    )
                    .join('')
                : `<div class="empty-state-box">Nenhuma obrigação registrada para este médium.</div>`
            }
          </div>

          <form id="ficha-obrigacao-form" class="login-form card-soft">
            <strong style="font-size:0.88rem">Lançar Nova Obrigação Espiritual</strong>
            <div class="input-group">
              <label class="input-label">Tipo</label>
              <div class="input-box">
                <select id="obr-tipo">
                  <option value="buzios">Jogo de Búzios</option>
                  <option value="anjo_guarda">Firmeza de Anjo da Guarda</option>
                  <option value="batismo">Batismo na Umbanda</option>
                  <option value="coroacao">Coroação</option>
                  <option value="outro">Outra Obrigação</option>
                </select>
              </div>
            </div>
            <div class="input-group">
              <label class="input-label">Data da realização</label>
              <div class="input-box">
                <input id="obr-data" type="date" value="${new Date().toISOString().slice(0, 10)}" required />
              </div>
            </div>
            <div class="input-group">
              <label class="input-label">Observações</label>
              <div class="input-box input-box--textarea">
                <textarea id="obr-obs" placeholder="Detalhes espirituais, confirmações ou recomendações..."></textarea>
              </div>
            </div>
            <button type="submit" class="btn-primary btn-primary--centered">Registrar Obrigação</button>
          </form>
        </div>

        <div data-ficha-panel="termos" style="${activeTab === 'termos' ? '' : 'display:none'}">
          <div class="list-stack">
            ${
              termos.length > 0
                ? termos
                    .map(
                      (t) => `
                <div class="card-soft">
                  <strong>Termo: ${escapeHtml(t.tipo_termo)}</strong>
                  <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px">
                    Assinado em ${formatDateBR(t.assinado_em)}
                  </div>
                </div>
              `
                    )
                    .join('')
                : `<div class="empty-state-box">Nenhum termo assinado registrado para este perfil.</div>`
            }
          </div>
        </div>
      </div>
    `,
    onMount: (root, close) => {
      root.querySelectorAll('[data-ficha-tab]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          const target = tabBtn.dataset.fichaTab;
          root.querySelectorAll('[data-ficha-tab]').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
          root.querySelectorAll('[data-ficha-panel]').forEach((panel) => {
            panel.style.display = panel.dataset.fichaPanel === target ? '' : 'none';
          });
        });
      });

      root.querySelectorAll('[data-ficha-toggle-ap]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const [apostilaId, flag] = btn.dataset.fichaToggleAp.split(':');
          const liberar = flag === '1';
          btn.disabled = true;
          const res = await supabaseService.toggleApostilaLiberacao(m.id, apostilaId, liberar);
          btn.disabled = false;
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          showToast(liberar ? 'Apostila liberada!' : 'Acesso revogado.');
          openMediumFichaModal(m.id, 'apostilas');
        });
      });

      root.querySelector('#ficha-dados-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = e.target.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        const res = await supabaseService.saveMediumDetails(m.id, {
          nome: root.querySelector('#ficha-nome').value.trim(),
          email: root.querySelector('#ficha-email')?.value.trim() || '',
          senhaInicial: root.querySelector('#ficha-senha-inicial')?.value.trim() || '',
          telefone: root.querySelector('#ficha-tel').value.trim(),
          funcao: root.querySelector('#ficha-funcao').value.trim(),
          valorPadrao: Number(root.querySelector('#ficha-valor').value || 100),
          vencimentoDia: Number(root.querySelector('#ficha-venc').value || 10),
          orixas_guias: {
            ...(m.orixas_guias || {}),
            frente: root.querySelector('#ficha-frente').value.trim(),
            guiaChefe: root.querySelector('#ficha-guia').value.trim()
          }
        });
        if (submitBtn) submitBtn.disabled = false;
        if (!res.ok) {
          showToast(`Erro ao salvar: ${res.error}`);
          return;
        }
        close();
        router.render();
        if (res.credentials) {
          showCredentialsModal(m.nome, { ...res.credentials, telefone: root.querySelector('#ficha-tel').value.trim() });
        } else if (res.localOnlyWarning) {
          showToast('Ficha salva localmente. Informe e-mail e senha na ficha para ativar o login.');
        } else {
          showToast('Ficha do médium atualizada!');
        }
      });

      root.querySelector('#btn-ficha-enviar-acesso')?.addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const emailAtual = root.querySelector('#ficha-email')?.value.trim() || m.email;
        const telAtual = root.querySelector('#ficha-tel')?.value.trim() || m.telefone || '';
        if (!emailAtual) {
          showToast('Preencha o e-mail de acesso primeiro.');
          return;
        }
        btn.disabled = true;
        const resetRes = await supabaseService.sendPasswordResetForMedium(emailAtual);
        btn.disabled = false;
        const appUrl = getAppPublicUrl();
        const waDigits = normalizePhoneWa(telAtual);
        const msg =
          `Axé, ${m.nome}! Seguem seus dados de acesso ao TUPTAPP:\n\n` +
          `🔗 Link do App: ${appUrl}\n` +
          `📧 Login (E-mail): ${emailAtual}\n` +
          (resetRes.ok
            ? `🔑 Enviamos também um link de definição/redefinição de senha para o seu e-mail.`
            : `🔑 Use a senha cadastrada pela direção (ou clique em "Esqueci minha senha" na tela de login).`);
        openModal({
          title: 'Enviar Acesso ao Médium',
          bodyHtml: `
            <div class="list-stack">
              <p style="margin:0;font-size:0.85rem;color:var(--text-secondary)">
                ${resetRes.ok ? 'E-mail de definição de senha disparado pelo Supabase Auth! ' : ''}Escolha como deseja enviar o aviso com o link e login para <strong>${escapeHtml(m.nome)}</strong>:
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <a class="btn-chip btn-chip--primary" href="${waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
                <a class="btn-chip btn-chip--primary" href="mailto:${encodeURIComponent(emailAtual)}?subject=${encodeURIComponent('Acesso ao TUPTAPP')}&body=${encodeURIComponent(msg)}">Enviar por E-mail</a>
              </div>
            </div>
          `
        });
      });

      root.querySelector('#ficha-obrigacao-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await supabaseService.createObrigacao({
          medium_id: m.id,
          tipo: root.querySelector('#obr-tipo').value,
          data_realizacao: root.querySelector('#obr-data').value,
          observacoes: root.querySelector('#obr-obs').value
        });
        if (!res.ok) {
          showToast(`Erro ao registrar obrigação: ${res.error}`);
          return;
        }
        showToast('Obrigação espiritual registrada!');
        openMediumFichaModal(m.id, 'obrigacoes');
      });
    }
  });
}

export function bindMediunsEvents(container) {
  container.querySelector('#pres-gira-data')?.addEventListener('change', (e) => {
    presencaDataSelecionada = e.target.value || new Date().toISOString().slice(0, 10);
    router.render();
  });

  container.querySelector('#pres-gira-titulo')?.addEventListener('change', (e) => {
    presencaTituloSelecionado = (e.target.value || 'Gira da Casa').trim();
    router.render();
  });

  container.querySelectorAll('[data-pres-mark]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [mediumId, status] = btn.dataset.presMark.split(':');
      const dataInput = container.querySelector('#pres-gira-data')?.value || presencaDataSelecionada;
      const tituloInput = container.querySelector('#pres-gira-titulo')?.value || presencaTituloSelecionado;
      presencaDataSelecionada = dataInput;
      presencaTituloSelecionado = tituloInput;

      if (status === 'justificado') {
        openModal({
          title: 'Justificar Ausência na Gira',
          bodyHtml: `
            <form id="form-justificar-presenca" class="login-form">
              <div class="input-group">
                <label class="input-label">Motivo / Justificativa *</label>
                <div class="input-box"><input id="pres-just-texto" type="text" required placeholder="Ex.: Trabalho, saúde, viagem..." /></div>
              </div>
              <button type="submit" class="btn-primary btn-primary--centered">Salvar Justificativa</button>
            </form>
          `,
          onMount: (root, close) => {
            root.querySelector('#form-justificar-presenca')?.addEventListener('submit', async (ev) => {
              ev.preventDefault();
              const justificativa = root.querySelector('#pres-just-texto')?.value || '';
              await supabaseService.savePresencaGira({
                dataGira: dataInput,
                tituloGira: tituloInput,
                mediumId,
                status: 'justificado',
                justificativa
              });
              close();
              showToast('Ausência justificada registrada.');
              router.render();
            });
          }
        });
        return;
      }

      await supabaseService.savePresencaGira({
        dataGira: dataInput,
        tituloGira: tituloInput,
        mediumId,
        status,
        justificativa: ''
      });
      showToast(status === 'presente' ? 'Presença confirmada!' : 'Falta registrada.');
      router.render();
    });
  });

  container.querySelectorAll('[data-main-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.mainTab = btn.dataset.mainTab;
      router.render();
    });
  });

  container.querySelectorAll('[data-med-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.statusFilter = btn.dataset.medFilter;
      router.render();
    });
  });

  const searchInput = container.querySelector('#medium-search-input');
  searchInput?.addEventListener('input', (e) => {
    viewState.searchQuery = e.target.value;
    router.render();
    const nextInput = document.querySelector('#medium-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  container.querySelectorAll('[data-open-ficha]').forEach((btn) => {
    btn.addEventListener('click', () => openMediumFichaModal(btn.dataset.openFicha, 'dados'));
  });

  container.querySelectorAll('[data-toggle-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const med = store.state.mediums.find((m) => m.id === btn.dataset.toggleStatus);
      if (!med) return;
      const isInactivating = med.status === 'ativo';
      openModal({
        title: isInactivating ? 'Inativar Médium' : 'Reativar Médium',
        bodyHtml: `
          <div class="list-stack">
            <p style="margin:0;font-size:0.9rem;line-height:1.5;color:var(--text-secondary)">
              ${
                isInactivating
                  ? `Deseja marcar <strong>${escapeHtml(med.nome)}</strong> como <strong>Inativo</strong>? O cadastro nunca é excluído, mas o acesso à Apostila Digital e comunicados internos será bloqueado imediatamente.`
                  : `Deseja reativar <strong>${escapeHtml(med.nome)}</strong> na corrente do TUPTA?`
              }
            </p>
            <button type="button" class="btn-primary btn-primary--centered" id="confirm-status-toggle">
              ${isInactivating ? 'Confirmar Inativação' : 'Confirmar Reativação'}
            </button>
          </div>
        `,
        onMount: (root, close) => {
          root.querySelector('#confirm-status-toggle')?.addEventListener('click', async () => {
            const res = await supabaseService.toggleMediumStatus(med.id);
            close();
            if (!res.ok) {
              showToast(`Erro: ${res.error}`);
              return;
            }
            router.render();
            showToast(
              res.status === 'inativo'
                ? `${med.nome} inativado(a). Histórico preservado e acesso restrito.`
                : `${med.nome} reativado(a) com sucesso!`
            );
          });
        }
      });
    });
  });

  container.querySelector('#btn-new-medium')?.addEventListener('click', () => {
    const defaultPass = `Tupta@${Math.floor(1000 + Math.random() * 9000)}`;
    openModal({
      title: 'Novo Cadastro na Corrente',
      bodyHtml: `
        <form id="new-medium-form" class="login-form">
          <div class="input-group">
            <label class="input-label">Nome completo *</label>
            <div class="input-box"><input id="nm-nome" type="text" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">E-mail de Acesso (gera login no app) *</label>
            <div class="input-box"><input id="nm-email" type="email" required placeholder="medium@email.com" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Senha Inicial de Acesso *</label>
            <div class="input-box"><input id="nm-senha" type="text" minlength="6" required value="${defaultPass}" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Telefone</label>
            <div class="input-box"><input id="nm-tel" type="tel" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="input-group">
              <label class="input-label">Tipo na Casa</label>
              <div class="input-box">
                <select id="nm-role">
                  <option value="pre_medium">Pré-Médium</option>
                  <option value="medium">Médium Ativo</option>
                </select>
              </div>
            </div>
            <div class="input-group">
              <label class="input-label">Mensalidade (R$)</label>
              <div class="input-box"><input id="nm-valor" type="number" step="0.01" value="100" /></div>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Função</label>
            <div class="input-box"><input id="nm-funcao" type="text" value="Médium em Desenvolvimento" /></div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Cadastrar e Gerar Acesso</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#new-medium-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const btn = e.target.querySelector('button[type="submit"]');
          if (btn) btn.disabled = true;
          const nome = root.querySelector('#nm-nome').value.trim();
          const res = await supabaseService.addMediumLocalOrPre({
            nome,
            email: root.querySelector('#nm-email').value,
            senha: root.querySelector('#nm-senha').value,
            telefone: root.querySelector('#nm-tel').value,
            role: root.querySelector('#nm-role').value,
            valorPadrao: Number(root.querySelector('#nm-valor').value || 100),
            funcao: root.querySelector('#nm-funcao').value
          });
          if (btn) btn.disabled = false;
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          close();
          router.render();
          if (res.credentials) {
            showCredentialsModal(nome, { ...res.credentials, telefone: root.querySelector('#nm-tel').value.trim() });
          } else {
            showToast('Cadastro adicionado!');
          }
        });
      }
    });
  });

  container.querySelector('#btn-new-barco')?.addEventListener('click', () => {
    openModal({
      title: 'Criar Barco de Búzios',
      bodyHtml: `
        <form id="new-barco-form" class="login-form">
          <div class="input-group">
            <label class="input-label">Nome do Barco</label>
            <div class="input-box"><input id="nb-nome" type="text" placeholder="Ex.: Barco de Março / 2027" required /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="input-group">
              <label class="input-label">Data do Jogo</label>
              <div class="input-box"><input id="nb-data" type="date" required /></div>
            </div>
            <div class="input-group">
              <label class="input-label">Valor (R$)</label>
              <div class="input-box"><input id="nb-valor" type="number" step="0.01" value="250" required /></div>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Lista de Materiais</label>
            <div class="input-box input-box--textarea">
              <textarea id="nb-materiais" placeholder="Morim, velas, sabão da costa..."></textarea>
            </div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Criar Barco</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#new-barco-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const res = await supabaseService.createBarco({
            nome_barco: root.querySelector('#nb-nome').value,
            data_jogo: root.querySelector('#nb-data').value,
            valor: root.querySelector('#nb-valor').value,
            lista_materiais: root.querySelector('#nb-materiais').value
          });
          close();
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          router.render();
          showToast('Barco de Búzios criado!');
        });
      }
    });
  });

  container.querySelectorAll('[data-add-participante]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const barcoId = btn.dataset.addParticipante;
      const preOptions = store.state.preCadastros
        .map((p) => `<option value="pre:${escapeHtml(p.id)}">${escapeHtml(p.nome)} (Pré-cadastro)</option>`)
        .join('');
      const medOptions = store.state.mediums
        .filter((m) => m.role === 'pre_medium')
        .map((m) => `<option value="med:${escapeHtml(m.id)}">${escapeHtml(m.nome)} (Pré-Médium)</option>`)
        .join('');

      openModal({
        title: 'Adicionar Participante ao Barco',
        bodyHtml: `
          <form id="add-part-form" class="login-form">
            <div class="input-group">
              <label class="input-label">Vincular cadastro existente (opcional)</label>
              <div class="input-box">
                <select id="ap-origem">
                  <option value="">Digitar nome manualmente</option>
                  ${preOptions}
                  ${medOptions}
                </select>
              </div>
            </div>
            <div class="input-group">
              <label class="input-label">Nome do participante</label>
              <div class="input-box"><input id="ap-nome" type="text" required /></div>
            </div>
            <div class="input-group">
              <label class="input-label">Valor pago (R$)</label>
              <div class="input-box"><input id="ap-valor" type="number" step="0.01" value="0" /></div>
            </div>
            <button type="submit" class="btn-primary btn-primary--centered">Adicionar ao Barco</button>
          </form>
        `,
        onMount: (root, close) => {
          const selectEl = root.querySelector('#ap-origem');
          const nomeEl = root.querySelector('#ap-nome');
          selectEl?.addEventListener('change', () => {
            const val = selectEl.value;
            if (val.startsWith('pre:')) {
              const p = store.state.preCadastros.find((item) => item.id === val.slice(4));
              if (p) nomeEl.value = p.nome;
            } else if (val.startsWith('med:')) {
              const m = store.state.mediums.find((item) => item.id === val.slice(4));
              if (m) nomeEl.value = m.nome;
            }
          });

          root.querySelector('#add-part-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const val = selectEl.value;
            const res = await supabaseService.addBarcoParticipante({
              barco_id: barcoId,
              profile_id: val.startsWith('med:') ? val.slice(4) : null,
              pre_cadastro_id: val.startsWith('pre:') ? val.slice(4) : null,
              nome: nomeEl.value,
              valor_pago: root.querySelector('#ap-valor').value,
              confirmado: Number(root.querySelector('#ap-valor').value) > 0
            });
            close();
            if (!res.ok) {
              showToast(`Erro: ${res.error}`);
              return;
            }
            router.render();
            showToast('Participante adicionado ao barco!');
          });
        }
      });
    });
  });

  container.querySelectorAll('[data-convert-medium]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [barcoId, partId] = btn.dataset.convertMedium.split(':');
      const res = await supabaseService.convertParticipanteToMedium(barcoId, partId);
      if (!res.ok) {
        showToast(`Erro na conversão: ${res.error}`);
        return;
      }
      router.render();
      showToast('Participante convertido em Médium Ativo!');
    });
  });
}
