import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';

export function renderAdminDashboardView() {
  const { adminStats, user } = store.state;
  const firstName = (user?.nome || 'Administração').trim().split(/\s+/)[0];

  return `
    <section class="hero-banner hero-banner--admin">
      <span class="hero-eyebrow">Área administrativa</span>
      <h1>Olá, ${escapeHtml(firstName)}!</h1>
      <p>Visão geral da Tenda de Umbanda Pai Tomé das Almas</p>
    </section>

    <div class="page-pad">
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--gold">${icons.users}</span>
            <span class="kpi-value">${adminStats.mediunsAtivos}</span>
          </div>
          <span class="kpi-label">Médiuns ativos</span>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--green">${icons.check}</span>
            <span class="kpi-value">${adminStats.mensalidadesPagas}</span>
          </div>
          <span class="kpi-label">Mensalidades pagas</span>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--red">${icons.clock}</span>
            <span class="kpi-value">${adminStats.mensalidadesPendentes}</span>
          </div>
          <span class="kpi-label">Mensalidades pendentes</span>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--amber">${icons.wallet}</span>
            <span class="kpi-value kpi-value--money">${formatBRL(adminStats.totalRecebidoMes)}</span>
          </div>
          <span class="kpi-label">Total recebido no mês</span>
        </div>
      </div>

      <h2 class="section-title">
        <span class="section-title-left">${icons.card} Acessos Rápidos</span>
      </h2>

      <div class="quick-grid-2">
        <button type="button" class="quick-tile" data-go="mediuns">
          <span class="quick-tile-icon">${icons.users}</span>
          <span>Médiuns &amp; Barcos</span>
        </button>

        <button type="button" class="quick-tile" data-go="fee-details">
          <span class="quick-tile-icon">${icons.card}</span>
          <span>Mensalidades &amp; Pix</span>
        </button>

        <button type="button" class="quick-tile" data-go="direcao">
          <span class="quick-tile-icon">${icons.message}</span>
          <span>Canal Direção ${store.getUnreadDirectionRepliesCount() > 0 ? `(${store.getUnreadDirectionRepliesCount()})` : ''}</span>
        </button>

        <button type="button" class="quick-tile" data-go="menu">
          <span class="quick-tile-icon">${icons.bell}</span>
          <span>Push &amp; Lembretes (${store.getUnreadNotificationsCount()})</span>
        </button>
      </div>
    </div>
  `;
}

export function bindAdminDashboardEvents(container) {
  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => router.navigate(btn.dataset.go));
  });
}
