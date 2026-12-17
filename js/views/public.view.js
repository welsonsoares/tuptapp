import { icons } from '../utils/icons.js';
import { escapeHtml, formatDateBR, formatDayMonthPill } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, renderWaveFooter, showToast } from '../components/shell.js';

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
  if (!publicEvents || publicEvents.length === 0) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sorted = [...publicEvents].sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  const upcoming = sorted.find((ev) => {
    if (!ev.data) return false;
    const d = new Date(`${ev.data}T00:00:00`);
    return !Number.isNaN(d.getTime()) && d >= today;
  });
  return upcoming || sorted[0];
}

function openAboutModal(houseConfig) {
  openModal({
    title: 'Conheça Nossa Casa',
    bodyHtml: `
      <div class="list-stack public-modal-stack">
        <div class="card-soft">
          <strong class="public-modal-label">Tenda de Umbanda Pai Tomé das Almas (TUPTA)</strong>
          <p class="public-copy" style="margin-top: 8px;">${escapeHtml(houseConfig.boasVindasPublica || 'Um espaço de fé, caridade, respeito e acolhimento.')}</p>
        </div>
        <div class="card-soft">
          <strong class="public-modal-label">Missão e Propósito</strong>
          <p class="public-copy" style="margin-top: 6px;">Praticar a caridade espiritual e moral com humildade, respeito aos Orixás, Guias de Luz e a todos os filhos e consulentes que buscam acolhimento.</p>
        </div>
        <div class="card-soft">
          <strong class="public-modal-label">Horários das Giras</strong>
          <p class="public-copy" style="margin-top: 6px;">${escapeHtml(houseConfig.horariosGiras || 'Consulte o calendário público.')}</p>
        </div>
      </div>
    `
  });
}

function openDressCodeModal(houseConfig) {
  openModal({
    title: 'Orientações aos Visitantes',
    bodyHtml: `
      <div class="list-stack public-modal-stack">
        <p class="public-copy">Para o bom andamento dos trabalhos espirituais e respeito ao congá, pedimos que sigam nossas regras de vestimenta:</p>
        <ul class="rule-list">
          ${(houseConfig.vestimentaRegras || []).map((regra) => `<li>${escapeHtml(regra)}</li>`).join('')}
        </ul>
      </div>
    `
  });
}

function openAddressModal(houseConfig) {
  openModal({
    title: 'Endereço e Horários',
    bodyHtml: `
      <div class="list-stack public-modal-stack">
        <div class="card-soft">
          <div class="public-address-heading">
            ${icons.mapPin}
            <span>Como chegar à nossa casa</span>
          </div>
          <div class="public-address-text" style="margin-top: 8px;">${escapeHtml(houseConfig.endereco || 'Endereço não informado.')}</div>
        </div>
        <div class="card-soft">
          <strong class="public-modal-label">Horários das Giras</strong>
          <div class="public-address-hours" style="margin-top: 6px;">${escapeHtml(houseConfig.horariosGiras || 'Consulte o calendário completo.')}</div>
        </div>
      </div>
    `
  });
}

function openSupportModal(houseConfig) {
  openModal({
    title: 'Apoie Nossas Ações',
    bodyHtml: `
      <div class="list-stack public-modal-stack">
        <p class="public-copy">
          Sua doação ajuda a manter a caridade gratuita e os eventos beneficentes como a <strong>${escapeHtml(houseConfig.pixEventoBeneficente || 'ação beneficente da Tenda')}</strong>.
        </p>
        <div class="pix-box">
          <div>
            <div class="public-key-label">Chave Pix (${escapeHtml(houseConfig.pixBeneficiario || 'TUPTA')})</div>
            <div class="pix-key-code" id="modal-public-pix-key">${escapeHtml(houseConfig.pixKey || '')}</div>
          </div>
          <button type="button" class="btn-chip btn-chip--primary" id="btn-modal-copy-pix">
            ${icons.copy}
            <span>Copiar Chave Pix</span>
          </button>
        </div>
      </div>
    `
  });

  document.getElementById('btn-modal-copy-pix')?.addEventListener('click', async () => {
    const ok = await copyText(houseConfig.pixKey || '');
    showToast(ok ? 'Chave Pix copiada!' : `Chave Pix: ${houseConfig.pixKey}`);
  });
}

function openEventDetailModal(ev) {
  if (!ev) return;
  openModal({
    title: ev.titulo,
    bodyHtml: `
      <div class="list-stack public-modal-stack">
        <div class="card-soft">
          <strong>Data:</strong> ${formatDateBR(ev.data)}<br />
          <strong>Horário:</strong> ${escapeHtml(ev.horario || 'A confirmar')}
          ${ev.aberturaPortoes ? `<br /><strong>Abertura dos portões:</strong> ${escapeHtml(ev.aberturaPortoes)}` : ''}
        </div>
        <p class="public-event-description">${escapeHtml(ev.descricao || 'Consulte a Direção para mais informações.')}</p>
        ${
          ev.permiteInscricaoFila || ev.inscricaoAntecipada
            ? `
          <div class="card-soft public-fila-ready">
            <strong>Inscrição antecipada na fila</strong>
            <p class="public-copy" style="margin-top: 4px;">Espaço preparado para inscrição na fila de consulência conforme regras da TUPTA-26.</p>
          </div>
        `
            : ''
        }
      </div>
    `
  });
}

export function renderPublicView() {
  const { houseConfig, eventos, comunicados } = store.state;
  const publicEvents = eventos.filter((ev) => (ev.visibilidade || 'publico') === 'publico');
  const publicNotices = comunicados.filter((c) => (c.visibilidade || 'publico') === 'publico');
  const nextEvent = getNextPublicEvent(publicEvents);
  const nextPill = nextEvent ? formatDayMonthPill(nextEvent.data) : null;

  return `
    <div class="public-shell public-shell--redesign">
      <header class="public-topbar public-topbar--redesign">
        <div class="public-brand">
          <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" class="public-brand-logo" />
          <div class="public-brand-text">
            <div class="public-brand-title">TUPTA · ÁREA ABERTA</div>
            <div class="public-brand-sub">Tenda de Umbanda Pai Tomé das Almas</div>
          </div>
        </div>
        <button type="button" class="btn-public-access" id="btn-public-login" aria-label="Acessar área restrita">
          ${icons.user || icons.users || ''}
          <span>Entrar</span>
        </button>
      </header>

      <main class="public-main public-main--redesign">
        <!-- B. Banner Principal / Boas-vindas -->
        <section class="public-hero public-hero--redesign">
          <div class="public-hero-overlay"></div>
          <div class="public-hero-inner">
            <div class="public-hero-badge">TENDA DE UMBANDA PAI TOMÉ DAS ALMAS</div>
            <h1 class="public-hero-title">Saravá! Seja bem-vindo(a).</h1>
            <p class="public-hero-text">
              Um espaço de fé, caridade, respeito e acolhimento. Que os Orixás e Guias de Luz iluminem sua caminhada.
            </p>
            <div class="public-hero-actions">
              <button type="button" class="btn-hero-gold" id="btn-conheca-casa">
                <span>Conheça nossa casa</span>
                ${icons.arrowRight}
              </button>
              <div class="public-hero-subtext">Nossa história, missão e propósito</div>
            </div>
          </div>
        </section>

        <div class="public-container">
          <!-- C. Próxima Gira -->
          <section class="public-section">
            <div class="public-section-header">
              <span class="public-section-icon">${icons.calendar}</span>
              <h2 class="public-section-heading">Próxima Gira</h2>
            </div>

            ${
              nextEvent
                ? `
              <button type="button" class="next-gira-card" data-public-event="${escapeHtml(nextEvent.id)}">
                <div class="next-gira-date-pill">
                  <strong>${nextPill.day}</strong>
                  <span>${nextPill.month}</span>
                </div>
                <div class="next-gira-info">
                  <div class="next-gira-title">${escapeHtml(nextEvent.titulo)}</div>
                  <div class="next-gira-meta">
                    <span>${escapeHtml(nextEvent.horario || 'Horário a confirmar')}</span>
                    ${
                      nextEvent.aberturaPortoes
                        ? `<span class="next-gira-sep">•</span><span>Portões: ${escapeHtml(nextEvent.aberturaPortoes)}</span>`
                        : ''
                    }
                  </div>
                  ${
                    nextEvent.permiteInscricaoFila || nextEvent.inscricaoAntecipada
                      ? `<div class="next-gira-fila-tag">Inscrição antecipada na fila disponível</div>`
                      : ''
                  }
                </div>
                <span class="next-gira-arrow">${icons.arrowRight}</span>
              </button>
            `
                : `
              <div class="empty-state-box">Nenhuma gira pública cadastrada no momento.</div>
            `
            }

            <div class="next-gira-footer">
              <button type="button" class="public-link-gold" id="btn-scroll-calendario">
                <span>Consultar calendário completo</span>
                ${icons.arrowRight}
              </button>
            </div>
          </section>

          <!-- D. Informações Importantes -->
          <section class="public-section">
            <div class="public-section-header">
              <h2 class="public-section-heading">Informações Importantes</h2>
            </div>

            <div class="info-nav-grid">
              <button type="button" class="info-nav-card" id="btn-info-vestimenta">
                <div class="info-nav-icon">${icons.sparkles}</div>
                <div class="info-nav-content">
                  <div class="info-nav-title">Orientações aos visitantes</div>
                  <div class="info-nav-desc">Conheça nossas regras de vestimenta.</div>
                </div>
                <span class="info-nav-arrow">${icons.arrowRight}</span>
              </button>

              <button type="button" class="info-nav-card" id="btn-info-endereco">
                <div class="info-nav-icon">${icons.mapPin}</div>
                <div class="info-nav-content">
                  <div class="info-nav-title">Endereço e horários</div>
                  <div class="info-nav-desc">Saiba como chegar à nossa casa.</div>
                </div>
                <span class="info-nav-arrow">${icons.arrowRight}</span>
              </button>

              <button type="button" class="info-nav-card" id="btn-info-apoie">
                <div class="info-nav-icon">${icons.heart || icons.wallet}</div>
                <div class="info-nav-content">
                  <div class="info-nav-title">Apoie nossas ações</div>
                  <div class="info-nav-desc">Conheça nossas campanhas beneficentes.</div>
                </div>
                <span class="info-nav-arrow">${icons.arrowRight}</span>
              </button>
            </div>
          </section>

          ${
            publicNotices.length > 0
              ? `
          <section class="public-section">
            <div class="public-section-header">
              <span class="public-section-icon">${icons.megaphone}</span>
              <h2 class="public-section-heading">Avisos Abertos aos Consulentes</h2>
            </div>
            <div class="responsive-cards-grid">
              ${publicNotices
                .map(
                  (c) => `
                <div class="card-soft notice-preview public-notice-card">
                  <img src="${escapeHtml(c.imagem || './assets/gira-cafe.svg')}" alt="${escapeHtml(c.titulo)}" class="notice-thumb" />
                  <div class="notice-content">
                    <h3>${escapeHtml(c.titulo)}</h3>
                    <p>${escapeHtml(c.resumo)}</p>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </section>
          `
              : ''
          }

          <!-- Calendário Completo + Pré-cadastro (preservados com visual harmonizado) -->
          <section class="public-section" id="public-calendario-section">
            <div class="two-col-desktop">
              <div class="card public-info-card">
                <h2 class="section-title">
                  <span class="section-title-left">${icons.calendar} Calendário Público de Giras</span>
                </h2>
                <div class="event-list">
                  ${
                    publicEvents.length > 0
                      ? publicEvents
                          .map((ev) => {
                            const pill = formatDayMonthPill(ev.data);
                            return `
                      <button type="button" class="event-card" data-public-event="${escapeHtml(ev.id)}">
                        <div class="event-date-pill">
                          <strong>${pill.day}</strong>
                          <span>${pill.month}</span>
                        </div>
                        <div class="event-info">
                          <h4>${escapeHtml(ev.titulo)}</h4>
                          <p>${escapeHtml(ev.horario)}</p>
                        </div>
                        <span class="public-event-arrow">${icons.arrowRight}</span>
                      </button>
                    `;
                          })
                          .join('')
                      : `<div class="empty-state-box">Nenhuma gira pública cadastrada no momento.</div>`
                  }
                </div>
              </div>

              <div class="card public-info-card">
                <h2 class="section-title">
                  <span class="section-title-left">${icons.userPlus} Quero Entrar para a Casa</span>
                </h2>
                <p class="public-copy">
                  Tem interesse em iniciar seu desenvolvimento mediúnico ou participar do próximo Barco de Búzios? Envie seus dados para a Direção.
                </p>

                <form id="pre-cadastro-form" class="login-form">
                  <div class="input-group">
                    <label class="input-label" for="pre-nome">Nome completo</label>
                    <div class="input-box">
                      <input id="pre-nome" type="text" placeholder="Seu nome completo" required />
                    </div>
                  </div>

                  <div class="input-group">
                    <label class="input-label" for="pre-telefone">WhatsApp / Telefone</label>
                    <div class="input-box">
                      <input id="pre-telefone" type="tel" placeholder="(11) 99999-9999" required />
                    </div>
                  </div>

                  <div class="input-group">
                    <label class="input-label" for="pre-email">E-mail (opcional)</label>
                    <div class="input-box">
                      <input id="pre-email" type="email" placeholder="seuemail@exemplo.com" />
                    </div>
                  </div>

                  <div class="input-group">
                    <label class="input-label" for="pre-mensagem">Conte um pouco sobre você</label>
                    <div class="input-box input-box--textarea">
                      <textarea id="pre-mensagem" placeholder="Já frequenta as giras? Possui experiência em Umbanda?"></textarea>
                    </div>
                  </div>

                  <button type="submit" class="btn-primary btn-primary--centered" id="btn-submit-precadastro">
                    <span>Enviar Interesse à Direção</span>
                  </button>
                </form>
              </div>
            </div>
          </section>

          <!-- E. Acesso à área dos médiuns -->
          <section class="public-section">
            <div class="medium-cta-card">
              <div class="medium-cta-icon">${icons.users || icons.userPlus}</div>
              <h2 class="medium-cta-title">Você faz parte dessa história?</h2>
              <p class="medium-cta-text">Acesse sua área exclusiva de médium.</p>
              <button type="button" class="btn-hero-gold" id="btn-cta-login">
                <span>Entrar na área dos médiuns</span>
                ${icons.arrowRight}
              </button>
            </div>
          </section>
        </div>

        <!-- F. Rodapé -->
        <footer class="public-footer-redesign">
          <div class="public-footer-divider"></div>
          <p class="public-footer-copy">TUPTA · Fé, caridade e acolhimento.</p>
        </footer>
        ${renderWaveFooter()}
      </main>
    </div>
  `;
}

export function bindPublicEvents(container) {
  const { houseConfig, eventos } = store.state;

  const goLogin = () => router.navigate('login', { resetHistory: true });
  container.querySelector('#btn-public-login')?.addEventListener('click', goLogin);
  container.querySelector('#btn-cta-login')?.addEventListener('click', goLogin);

  container.querySelector('#btn-conheca-casa')?.addEventListener('click', () => {
    openAboutModal(houseConfig);
  });

  container.querySelector('#btn-info-vestimenta')?.addEventListener('click', () => {
    openDressCodeModal(houseConfig);
  });

  container.querySelector('#btn-info-endereco')?.addEventListener('click', () => {
    openAddressModal(houseConfig);
  });

  container.querySelector('#btn-info-apoie')?.addEventListener('click', () => {
    openSupportModal(houseConfig);
  });

  container.querySelector('#btn-scroll-calendario')?.addEventListener('click', () => {
    const target = container.querySelector('#public-calendario-section');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  container.querySelector('#btn-copy-public-pix')?.addEventListener('click', async () => {
    const ok = await copyText(houseConfig.pixKey);
    showToast(ok ? 'Chave Pix copiada!' : `Chave Pix: ${houseConfig.pixKey}`);
  });

  container.querySelectorAll('[data-public-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = eventos.find((item) => item.id === btn.dataset.publicEvent);
      openEventDetailModal(ev);
    });
  });

  container.querySelector('#pre-cadastro-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const btn = form.querySelector('#btn-submit-precadastro');
    const nome = form.querySelector('#pre-nome').value;
    const telefone = form.querySelector('#pre-telefone').value;
    const email = form.querySelector('#pre-email').value;
    const mensagem = form.querySelector('#pre-mensagem').value;

    btn.disabled = true;
    const res = await supabaseService.submitPreCadastro({ nome, telefone, email, mensagem });
    btn.disabled = false;

    if (!res.ok) {
      showToast(`Erro ao enviar: ${res.error}`);
      return;
    }

    form.reset();
    showToast('Pré-cadastro enviado! A Direção do TUPTA entrará em contato.');
  });
}
