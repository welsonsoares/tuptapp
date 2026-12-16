import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, getGreeting } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';

function kpiCard({ go, tone, icon, value, label, money = false }) {
  return `
    <button type="button" class="kpi-card kpi-card--stat" data-go="${go}">
      <span class="kpi-icon kpi-icon--${tone}">${icon}</span>
      <span class="kpi-body">
        <span class="kpi-value ${money ? 'kpi-value--money' : ''}">${value}</span>
        <span class="kpi-label">${label}</span>
      </span>
    </button>`;
}

function quickTile(go, icon, label, badge = 0) {
  return `
    <button type="button" class="quick-tile" data-go="${go}">
      <span class="quick-tile-icon">${icon}</span>
      <span class="quick-tile-label">${label}</span>
      ${badge > 0 ? `<span class="quick-tile-badge" aria-label="${badge} novas">${badge}</span>` : ''}
    </button>`;
}

export function renderAdminDashboardView() {
  const { adminStats, user } = store.state;
  const firstName = escapeHtml((user?.nome || 'Administração').trim().split(/\s+/)[0]);
  const unreadDirection = store.getUnreadDirectionRepliesCount();
  const unreadNotifs = store.getUnreadNotificationsCount();
  const pendentes = Number(adminStats.mensalidadesPendentes) || 0;

  const alerts = [];
  if (pendentes > 0) {
    alerts.push({ go: 'fee-details', icon: icons.clock, cta: 'Conferir', text: `${pendentes} ${pendentes === 1 ? 'mensalidade pendente' : 'mensalidades pendentes'}` });
  }
  if (unreadDirection > 0) {
    alerts.push({ go: 'direcao', icon: icons.message, cta: 'Abrir', text: `${unreadDirection} ${unreadDirection === 1 ? 'mensagem' : 'mensagens'} no canal da direção` });
  }
  if (unreadNotifs > 0) {
    alerts.push({ go: 'menu', icon: icons.bell, cta: 'Ver', text: `${unreadNotifs} ${unreadNotifs === 1 ? 'notificação nova' : 'notificações novas'}` });
  }

  return `
    <section class="hero-banner hero-banner--admin">
      <span class="hero-eyebrow">Área administrativa</span>
      <h1>${getGreeting()}, ${firstName}</h1>
      <p>Visão geral da Tenda de Umbanda Pai Tomé das Almas</p>
    </section>

    <div class="page-pad">
      <section aria-label="Indicadores">
        <div class="kpi-grid">
          ${kpiCard({ go: 'mediuns', tone: 'gold', icon: icons.users, value: adminStats.mediunsAtivos, label: 'Médiuns ativos' })}
          ${kpiCard({ go: 'fee-details', tone: 'green', icon: icons.check, value: adminStats.mensalidadesPagas, label: 'Mensalidades pagas' })}
          ${kpiCard({ go: 'fee-details', tone: 'red', icon: icons.clock, value: adminStats.mensalidadesPendentes, label: 'Mensalidades pendentes' })}
          ${kpiCard({ go: 'reports', tone: 'amber', icon: icons.wallet, value: formatBRL(adminStats.totalRecebidoMes), label: 'Recebido no mês', money: true })}
        </div>
      </section>

      ${
        alerts.length
          ? `<section class="attention-card" aria-label="Pendências">
          <h2 class="section-title"><span class="section-title-left">${icons.bell} Precisa de atenção</span></h2>
          <div class="attention-list">
            ${alerts
              .map(
                (a) => `
              <button type="button" class="attention-item" data-go="${a.go}">
                <span class="attention-icon">${a.icon}</span>
                <span class="attention-text">${a.text}</span>
                <span class="attention-cta">${a.cta}${icons.chevronRight}</span>
              </button>`
              )
              .join('')}
          </div>
        </section>`
          : ''
      }

      <section aria-label="Gestão">
        <h2 class="section-title"><span class="section-title-left">Gestão</span></h2>
        <div class="quick-grid-3x">
          ${quickTile('mediuns', icons.users, 'Médiuns e barcos')}
          ${quickTile('fee-details', icons.card, 'Mensalidades e Pix')}
          ${quickTile('reports', icons.chart, 'Relatórios')}
        </div>
      </section>

      <section aria-label="Giras e comunicação">
        <h2 class="section-title"><span class="section-title-left">Giras e comunicação</span></h2>
        <div class="quick-grid-3x">
          ${quickTile('fila-gira', icons.queue, 'Fila e cambonos')}
          ${quickTile('calendar', icons.calendar, 'Calendário')}
          ${quickTile('comunicados', icons.megaphone, 'Comunicados')}
          ${quickTile('direcao', icons.message, 'Canal da direção', unreadDirection)}
          ${quickTile('menu', icons.bell, 'Push e lembretes', unreadNotifs)}
          ${quickTile('apostila', icons.book, 'Apostila digital')}
        </div>
      </section>
    </div>
  `;
}

export function bindAdminDashboardEvents(container) {
  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => router.navigate(btn.dataset.go));
  });
}
