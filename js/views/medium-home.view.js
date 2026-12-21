import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, formatHorario24, getGreeting } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';

export function renderMediumHomeView() {
  const { user, mensalidades, selectedCompetencia, comunicados } = store.state;
  const fee = mensalidades[selectedCompetencia] || Object.values(mensalidades)[0] || {
    valorTotal: 100,
    valorPago: 0,
    vencimentoDia: 10
  };
  const isActive = store.isActiveUser();
  const visibleComunicados = comunicados.filter(
    (c) => (c.visibilidade || 'mediuns') === 'publico' || isActive
  );
  const latestNotice = visibleComunicados[0];
  const isPaid = fee.valorPago >= fee.valorTotal;

  return `
    <section class="hero-banner hero-banner--medium">
      <h1>${getGreeting()}, ${escapeHtml(String(user?.nome || 'Médium').trim().split(/\s+/)[0])}</h1>
      <p>${isActive ? 'Seja bem-vindo(a) à sua casa, o TUPTA.' : 'Cadastro Inativo — acesso restrito apenas à área pública.'}</p>
    </section>

    <div class="page-pad">
      ${
        !isActive
          ? `<div class="card-soft medium-inactive-notice">
              Seu cadastro está marcado como <strong>inativo</strong>. Apostila Digital, comunicados internos e rotas restritas estão bloqueados, preservando todo o seu histórico espiritual e financeiro.
            </div>`
          : ''
      }

      <div class="medium-home-grid">
        <div class="card fee-highlight-card">
          <p class="fee-highlight-label">Minha mensalidade</p>
          <p class="fee-highlight-amount">${formatBRL(fee.valorTotal)}</p>
          <div class="fee-highlight-meta">
            <span>Vencimento: dia ${fee.vencimentoDia}</span>
            <span class="badge ${isPaid ? 'badge--pago' : 'badge--pendente'}">
              ${isPaid ? icons.check : icons.clock}
              ${isPaid ? 'Quitada' : 'Pendente'}
            </span>
          </div>
          <button type="button" class="btn-primary" id="btn-view-fee-details">
            <span>Ver detalhes</span>
            <span class="btn-arrow">${icons.arrowRight}</span>
          </button>
        </div>

        <div class="medium-home-actions">
          <div class="quick-grid-3">
            <button type="button" class="quick-tile" data-go="apostila">
              <span class="quick-tile-icon">${icons.book}</span>
              <span>Apostila</span>
            </button>

            <button type="button" class="quick-tile" data-go="profile">
              <span class="quick-tile-icon">${icons.sparkles}</span>
              <span>Ervas e diário</span>
            </button>

            <button type="button" class="quick-tile" data-go="direcao">
              <span class="quick-tile-icon">${icons.message}</span>
              <span>Direção</span>
              ${store.getUnreadDirectionRepliesCount() > 0 ? `<span class="quick-tile-badge" aria-label="${store.getUnreadDirectionRepliesCount()} novas">${store.getUnreadDirectionRepliesCount()}</span>` : ''}
            </button>
          </div>

          <h2 class="section-title">
            <span class="section-title-left">${icons.megaphone} Último comunicado</span>
            <button type="button" data-go="comunicados" aria-label="Ver todos os comunicados">${icons.chevronRight}</button>
          </h2>

          ${
            latestNotice
              ? `
            <button type="button" class="card notice-preview notice-preview--button" data-go="comunicados">
              <img src="${escapeHtml(latestNotice.imagem || './assets/gira-cafe.svg')}" alt="${escapeHtml(latestNotice.titulo)}" class="notice-thumb" />
              <div class="notice-content">
                <h3>${escapeHtml(latestNotice.titulo)}</h3>
                <p>${escapeHtml(formatHorario24(latestNotice.resumo))}</p>
              </div>
            </button>
          `
              : `<div class="empty-state-box">Nenhum comunicado disponível.</div>`
          }
        </div>
      </div>
    </div>
  `;
}

export function bindMediumHomeEvents(container) {
  container.querySelector('#btn-view-fee-details')?.addEventListener('click', () => {
    router.navigate('fee-details');
  });
  container.querySelectorAll('[data-go]').forEach((el) => {
    el.addEventListener('click', () => router.navigate(el.dataset.go));
  });
}
