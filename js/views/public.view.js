import { icons } from '../utils/icons.js';
import { escapeHtml, formatDateBR, formatDayMonthPill, formatHorario24, formatHorarioEvento } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { closeModal, openModal, showToast } from '../components/shell.js';

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abaixo
  }
  const input = document.createElement('input');
  input.value = text;
  document.body.appendChild(input);
  input.select();
  const ok = document.execCommand('copy');
  input.remove();
  return ok;
}

function getNextPublicEvent(publicEvents) {
  if (!Array.isArray(publicEvents) || publicEvents.length === 0) return null;
  const sorted = [...publicEvents].sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
  const today = new Date().toISOString().slice(0, 10);
  return sorted.find((ev) => String(ev.data || '') >= today) || sorted[0];
}

export function renderPublicView() {
  const { houseConfig, eventos } = store.state;
  const publicEvents = (eventos || []).filter((ev) => (ev.visibilidade || 'publico') === 'publico');
  const nextEvent = getNextPublicEvent(publicEvents);
  const nextPill = nextEvent ? formatDayMonthPill(nextEvent.data) : null;
  const gateInfo =
    nextEvent?.horarioAberturaPortoes ||
    nextEvent?.aberturaPortoes ||
    nextEvent?.portoes ||
    '';

  return `
    <div class="public-shell">
      <header class="public-topbar">
        <div class="public-brand">
          <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" class="public-brand-logo" />
          <span class="public-brand-divider" aria-hidden="true"></span>
          <div class="public-brand-copy">
            <div class="public-brand-title">TUPTA · ÁREA ABERTA</div>
            <div class="public-brand-sub">Tenda de Umbanda Pai Tomé das Almas</div>
          </div>
        </div>
        <button type="button" class="public-login-btn" id="btn-public-login" aria-label="Entrar na área restrita">
          <span class="public-login-btn-icon">${icons.user}</span>
          <span class="public-login-btn-text">Área Restrita</span>
        </button>
      </header>

      <main class="public-main">
        <section class="public-hero-redesign" aria-label="Boas-vindas">
          <div class="public-hero-overlay" aria-hidden="true"></div>
          <div class="public-hero-content">
            <div class="public-hero-eyebrow">
              <span class="public-hero-line" aria-hidden="true"></span>
              <span>TENDA DE UMBANDA PAI TOMÉ DAS ALMAS</span>
              <span class="public-hero-line" aria-hidden="true"></span>
            </div>
            <h1>Saravá! Seja bem-vindo(a).</h1>
            <p>Um espaço de fé, caridade, respeito e acolhimento. Que os Orixás e Guias de Luz iluminem sua caminhada.</p>
            <div class="public-hero-actions">
              <button type="button" class="public-hero-cta" id="btn-conheca-casa">
                <span class="public-hero-cta-icon">${icons.bookOpen}</span>
                <span class="public-hero-cta-copy">
                  <strong>Conheça nossa casa</strong>
                  <small>Nossa história, missão e propósito</small>
                </span>
              </button>
            </div>
          </div>
          <div class="public-hero-curve" aria-hidden="true"></div>
        </section>

        <div class="public-content-wrap">
          <section class="public-section" aria-labelledby="sec-proxima-gira">
            <div class="public-next-gira-header">
              <h2 class="public-next-gira-title" id="sec-proxima-gira">
                <span class="public-accent-icon">${icons.calendar}</span>
                <span>Próxima Gira</span>
              </h2>
            </div>

            <div class="public-next-gira-card">
              ${
                nextEvent
                  ? `
                <button type="button" class="public-next-gira-row" data-public-event="${escapeHtml(nextEvent.id)}" aria-label="Detalhes de ${escapeHtml(nextEvent.titulo)}">
                  <div class="public-date-block">
                    <strong>${escapeHtml(nextPill.day)}</strong>
                    <span>${escapeHtml(nextPill.month)}</span>
                  </div>
                  <div class="public-next-gira-info">
                    <h3>${escapeHtml(nextEvent.titulo)}</h3>
                    <p class="public-next-gira-time">
                      ${icons.clock}
                      <span>${escapeHtml(formatHorarioEvento(nextEvent.horario) || 'Horário a confirmar')}</span>
                    </p>
                    ${
                      gateInfo
                        ? `<p class="public-next-gira-gates">${escapeHtml(formatHorario24(gateInfo))}</p>`
                        : ''
                    }
                  </div>
                  <span class="public-row-arrow" aria-hidden="true">${icons.arrowRight}</span>
                </button>
                `
                  : `<div class="empty-state-box">Nenhuma gira pública cadastrada no momento.</div>`
              }

              <div class="public-next-gira-footer">
                <button type="button" class="public-text-link" id="btn-open-full-calendar">
                  <span>Consultar calendário completo</span>
                  ${icons.arrowRight}
                </button>
              </div>
            </div>
          </section>

          <section class="public-section" aria-labelledby="sec-info-importantes">
            <h2 class="public-heading" id="sec-info-importantes">
              <span class="public-heading-icon">${icons.info}</span>
              <span>Informações Importantes</span>
            </h2>
            <div class="public-info-rows">
              <button type="button" class="public-info-row" id="btn-info-vestimenta">
                <span class="public-info-icon">${icons.shirt}</span>
                <span class="public-info-text">
                  <strong>Orientações aos visitantes</strong>
                  <span>Conheça nossas regras de vestimenta.</span>
                </span>
                <span class="public-row-arrow" aria-hidden="true">${icons.chevronRight}</span>
              </button>

              <button type="button" class="public-info-row" id="btn-info-endereco">
                <span class="public-info-icon">${icons.mapPin}</span>
                <span class="public-info-text">
                  <strong>Endereço e horários</strong>
                  <span>Saiba como chegar à nossa casa.</span>
                </span>
                <span class="public-row-arrow" aria-hidden="true">${icons.chevronRight}</span>
              </button>

              <button type="button" class="public-info-row" id="btn-info-apoie">
                <span class="public-info-icon">${icons.heartHand}</span>
                <span class="public-info-text">
                  <strong>Apoie nossas ações</strong>
                  <span>Conheça nossas campanhas beneficentes.</span>
                </span>
                <span class="public-row-arrow" aria-hidden="true">${icons.chevronRight}</span>
              </button>
            </div>
          </section>

          <section class="public-section" aria-labelledby="sec-area-mediuns">
            <div class="public-member-cta">
              <div class="public-member-cta-icon" aria-hidden="true">${icons.usersGroup}</div>
              <div class="public-member-cta-copy">
                <h2 id="sec-area-mediuns">Você faz parte dessa história?</h2>
                <p>Acesse sua área exclusiva de médium.</p>
              </div>
              <button type="button" class="public-member-cta-btn" id="btn-member-area-cta">
                <span>Entrar na área dos médiuns</span>
                ${icons.chevronRight}
              </button>
            </div>
          </section>
        </div>

        <footer class="public-footer">
          <div class="public-footer-divider" aria-hidden="true"></div>
          <p class="public-footer-text">TUPTA · Fé, caridade e acolhimento.</p>
          <div class="public-footer-divider" aria-hidden="true"></div>
        </footer>
      </main>
    </div>
  `;
}

export function bindPublicEvents(container) {
  const goToLogin = () => router.navigate('login', { resetHistory: true });

  container.querySelector('#btn-public-login')?.addEventListener('click', goToLogin);
  container.querySelector('#btn-member-area-cta')?.addEventListener('click', goToLogin);

  container.querySelector('#btn-conheca-casa')?.addEventListener('click', () => {
    const { houseConfig } = store.state;
    openModal({
      title: 'Conheça nossa casa',
      bodyHtml: `
        <div class="list-stack">
          <div class="card-soft">
            <strong style="font-family:var(--font-display);color:var(--brand-brown-dark);display:block;margin-bottom:6px">
              Tenda de Umbanda Pai Tomé das Almas
            </strong>
            <p class="public-event-description">${escapeHtml(houseConfig.boasVindasPublica)}</p>
          </div>
          <div class="card-soft">
            <strong style="color:var(--brand-brown);display:block;margin-bottom:4px">Nossa Missão</strong>
            <p class="public-event-description">Promover a caridade gratuita, o acolhimento espiritual fraterno e o respeito às tradições da Umbanda, sob a luz dos Orixás e dos Guias.</p>
          </div>
        </div>
      `
    });
  });

  container.querySelector('#btn-open-full-calendar')?.addEventListener('click', () => {
    const publicEvents = (store.state.eventos || []).filter((ev) => (ev.visibilidade || 'publico') === 'publico');
    openModal({
      title: 'Calendário Público de Giras',
      bodyHtml: `
        <div class="event-list">
          ${
            publicEvents.length > 0
              ? publicEvents
                  .map((ev) => {
                    const pill = formatDayMonthPill(ev.data);
                    return `
                      <div class="event-card" style="cursor:default">
                        <div class="event-date-pill">
                          <strong>${escapeHtml(pill.day)}</strong>
                          <span>${escapeHtml(pill.month)}</span>
                        </div>
                        <div class="event-info">
                          <h4>${escapeHtml(ev.titulo)}</h4>
                          <p>${escapeHtml(formatHorarioEvento(ev.horario))}</p>
                          ${ev.descricao ? `<p style="margin-top:4px;opacity:0.85">${escapeHtml(ev.descricao)}</p>` : ''}
                        </div>
                      </div>
                    `;
                  })
                  .join('')
              : `<div class="empty-state-box">Nenhuma gira pública cadastrada no momento.</div>`
          }
        </div>
      `
    });
  });

  container.querySelector('#btn-info-vestimenta')?.addEventListener('click', () => {
    const { houseConfig } = store.state;
    openModal({
      title: 'Orientações aos visitantes',
      bodyHtml: `
        <div class="list-stack">
          <p class="public-copy">Para o bom andamento dos trabalhos espirituais e acolhimento de todos, siga nossas regras de vestimenta:</p>
          <ul class="rule-list">
            ${(houseConfig.vestimentaRegras || []).map((regra) => `<li>${escapeHtml(regra)}</li>`).join('')}
          </ul>
        </div>
      `
    });
  });

  container.querySelector('#btn-info-endereco')?.addEventListener('click', () => {
    const { houseConfig } = store.state;
    openModal({
      title: 'Endereço e horários',
      bodyHtml: `
        <div class="list-stack">
          <div class="card-soft public-address-card">
            <div class="public-address-heading">
              ${icons.mapPin}
              <span>Localização</span>
            </div>
            <div class="public-address-text">${escapeHtml(houseConfig.endereco)}</div>
          </div>
          <div class="card-soft public-address-card">
            <div class="public-address-heading">
              ${icons.clock}
              <span>Horários das Giras</span>
            </div>
            <div class="public-address-hours">${escapeHtml(formatHorario24(houseConfig.horariosGiras))}</div>
          </div>
        </div>
      `
    });
  });

  container.querySelector('#btn-info-apoie')?.addEventListener('click', () => {
    const { houseConfig } = store.state;
    openModal({
      title: 'Apoie nossas ações',
      bodyHtml: `
        <div class="list-stack">
          <p class="public-copy">
            Sua doação ajuda a manter a caridade gratuita e os eventos beneficentes como a <strong>${escapeHtml(houseConfig.pixEventoBeneficente)}</strong>.
          </p>
          <div class="pix-box">
            <div>
              <div class="public-key-label">Chave Pix (${escapeHtml(houseConfig.pixBeneficiario)})</div>
              <div class="pix-key-code" id="modal-public-pix-key">${escapeHtml(houseConfig.pixKey)}</div>
            </div>
            <button type="button" class="btn-chip btn-chip--primary" id="btn-modal-copy-pix">
              ${icons.copy}
              <span>Copiar Chave Pix</span>
            </button>
          </div>
        </div>
      `,
      onMount: (root) => {
        root.querySelector('#btn-modal-copy-pix')?.addEventListener('click', async () => {
          const ok = await copyText(store.state.houseConfig.pixKey);
          showToast(ok ? 'Chave Pix copiada!' : `Chave Pix: ${store.state.houseConfig.pixKey}`);
        });
      }
    });
  });

  container.querySelectorAll('[data-public-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = (store.state.eventos || []).find((item) => item.id === btn.dataset.publicEvent);
      if (!ev) return;
      const hasOpenQueue = store.state.filaGira?.sessaoAtiva?.status === 'aberta';
      openModal({
        title: ev.titulo,
        bodyHtml: `
          <div class="list-stack">
            <div class="card-soft">
              <strong>Data:</strong> ${formatDateBR(ev.data)}<br />
              <strong>Horário:</strong> ${escapeHtml(formatHorarioEvento(ev.horario))}
            </div>
            <p class="public-event-description">${escapeHtml(ev.descricao)}</p>
            ${
              hasOpenQueue
                ? `<button type="button" class="btn-chip btn-chip--primary" id="btn-public-event-queue">
                    ${icons.queue}
                    <span>Acessar Fila / Inscrição</span>
                  </button>`
                : ''
            }
          </div>
        `,
        onMount: (root) => {
          root.querySelector('#btn-public-event-queue')?.addEventListener('click', () => {
            closeModal();
            router.navigate('fila-gira');
          });
        }
      });
    });
  });

}