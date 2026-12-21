import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, formatDateBR, getGreeting } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';

export function renderMediumHomeView() {
  const { user, mensalidades, selectedCompetencia } = store.state;
  const fee = mensalidades[selectedCompetencia] || Object.values(mensalidades)[0] || {
    valorTotal: Number(user?.valor_mensalidade) || 100,
    valorPago: 0,
    vencimentoDia: Number(user?.vencimento_dia) || 10
  };
  const isActive = store.isActiveUser();
  const isPaid = fee.valorPago >= fee.valorTotal;
  const firstName = escapeHtml(String(user?.nome || 'Médium').trim().split(/\s+/)[0]);
  const unreadNotifications = store.getUnreadNotificationsCount();
  const unreadDirectionReplies = store.getUnreadDirectionRepliesCount();
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const assignedQueue = store.getFilaGiraSessoes().find(
    (session) =>
      session.cambonoId === user?.uid &&
      session.status === 'aberta' &&
      session.data >= todayIso
  );

  return `
    <section class="hero-banner hero-banner--medium medium-home-welcome">
      <div class="medium-home-avatar" aria-hidden="true">${icons.user}</div>
      <div class="medium-home-welcome-copy">
        <h1>${getGreeting()}, ${firstName}!</h1>
        <p>Que Pai Tomé te abençoe sempre! <span>${icons.sparkles}</span></p>
        <span class="medium-home-divider" aria-hidden="true"><i></i></span>
      </div>
    </section>

    <div class="page-pad medium-home-page">
      ${
        !isActive
          ? `<div class="card-soft medium-inactive-notice">
              Seu cadastro está marcado como <strong>inativo</strong>. Apostila Digital, comunicados internos e rotas restritas estão bloqueados, preservando todo o seu histórico espiritual e financeiro.
            </div>`
          : ''
      }

      <section class="card medium-home-fee-card" aria-label="Minha mensalidade">
        <div class="medium-home-fee-summary">
          <span class="medium-home-feature-icon">${icons.card}</span>
          <div class="medium-home-fee-copy">
            <h2>Minha Mensalidade</h2>
            <strong class="medium-home-fee-amount">${formatBRL(fee.valorTotal)}</strong>
            <span class="medium-home-due-date">${icons.calendar} Vencimento: dia ${fee.vencimentoDia}</span>
          </div>
          <span class="badge ${isPaid ? 'badge--pago' : 'badge--pendente'}">
            ${isPaid ? icons.check : icons.clock}
            ${isPaid ? 'Quitada' : 'Pendente'}
          </span>
        </div>
        <button type="button" class="btn-primary medium-home-fee-button" id="btn-view-fee-details">
          <span>Ver detalhes</span>
          <span class="btn-arrow">${icons.arrowRight}</span>
        </button>
      </section>

      ${
        assignedQueue
          ? `<button type="button" class="medium-home-queue-card" data-go="fila-gira">
              <span class="medium-home-queue-icon">${icons.queue}</span>
              <span class="medium-home-queue-copy">
                <strong>Fila de Consulentes atribuída a você</strong>
                <span>${escapeHtml(assignedQueue.titulo)} · ${formatDateBR(assignedQueue.data)} · ${escapeHtml(assignedQueue.horaAbertura || '--:--')}–${escapeHtml(assignedQueue.horaFechamento || '--:--')}</span>
              </span>
              <span class="medium-home-queue-arrow">${icons.chevronRight}</span>
            </button>`
          : ''
      }

      <div class="medium-home-highlights">
        <button type="button" class="card medium-home-link-row" data-go="comunicados">
          <span class="medium-home-row-icon">${icons.megaphone}</span>
          <span class="medium-home-row-copy">
            <strong>Mural da Casa</strong>
            <span>Avisos, orientações e comunicados oficiais da Direção.</span>
          </span>
          ${unreadNotifications > 0 ? `<span class="medium-home-unread-badge" aria-label="${unreadNotifications} notificações novas">${unreadNotifications}</span>` : ''}
          <span class="medium-home-row-arrow">${icons.chevronRight}</span>
        </button>

        <section class="medium-home-notes-card">
          <span class="medium-home-notes-icon">${icons.note}</span>
          <div class="medium-home-notes-copy">
            <h2>Minhas Anotações</h2>
            <p>Registre ideias, lembretes, estudos e o que for importante para sua caminhada.</p>
          </div>
          <button type="button" class="medium-home-notes-button" data-go="profile">${icons.plus} Nova Nota</button>
        </section>

        <button type="button" class="card medium-home-link-row" data-go="direcao">
          <span class="medium-home-row-icon">${icons.usersGroup}</span>
          <span class="medium-home-row-copy">
            <strong>Solicitações à Direção</strong>
            <span>Envie dúvidas, pedidos ou necessidades de forma reservada.</span>
          </span>
          ${unreadDirectionReplies > 0 ? `<span class="medium-home-unread-badge" aria-label="${unreadDirectionReplies} respostas novas">${unreadDirectionReplies}</span>` : ''}
          <span class="medium-home-row-arrow">${icons.chevronRight}</span>
        </button>
      </div>

      <button type="button" class="medium-band-home-card" data-go="medium-band">
        <span class="medium-band-home-icon">${icons.sparkles}</span>
        <span class="medium-band-home-copy">
          <strong>Ficha da Banda Mediúnica</strong>
          <span>Consulte suas entidades, qualidades e linhas de trabalho preenchidas pela Direção.</span>
        </span>
        <span class="medium-band-home-arrow">${icons.chevronRight}</span>
      </button>

      <section class="medium-home-quick-access" aria-labelledby="medium-home-quick-title">
        <h2 id="medium-home-quick-title">Acesso Rápido <span aria-hidden="true"></span></h2>
        <div class="medium-home-shortcuts">
          <button type="button" class="medium-home-shortcut" data-go="profile">
            <span>${icons.user}</span><strong>Meu Perfil</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="fila-gira">
            <span>${icons.usersGroup}</span><strong>Quadro da Gira</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="apostila">
            <span>${icons.bookOpen}</span><strong>Apostila e Estudos</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="profile">
            <span>${icons.leaf}</span><strong>Ervas e Diário</strong>
          </button>
          <button type="button" class="medium-home-shortcut is-unavailable" disabled aria-label="Patrimônio e Materiais, acesso administrativo">
            <span>${icons.box}</span><strong>Patrimônio e Materiais</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="public-area">
            <span>${icons.heartHand}</span><strong>Campanhas e Doações</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="apostila">
            <span>${icons.sparkles}</span><strong>Ritualística da Casa</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="menu">
            <span>${icons.settings}</span><strong>Configurações</strong>
          </button>
          <button type="button" class="medium-home-shortcut" data-go="medium-band">
            <span>${icons.sparkles}</span><strong>Ficha da Banda Mediúnica</strong>
          </button>
        </div>
      </section>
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
