import { icons } from '../utils/icons.js';
import { escapeHtml, formatDateBR, formatDayMonthPill, formatHorario24, formatHorarioEvento } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { closeModal, openModal, showToast } from '../components/shell.js';
import { supabaseService } from '../services/supabase.service.js';
import { selectFilaGiraSession } from './fila-gira.view.js';

let publicScreenState = 'home';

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
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return sorted.find((ev) => String(ev.data || '') >= today) || sorted[0];
}

function renderPublicTopbar() {
  return `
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
        <span class="public-login-btn-text">Entrar</span>
      </button>
    </header>
  `;
}

function renderPublicFooter() {
  return `
    <footer class="public-footer">
      <div class="public-footer-divider" aria-hidden="true"></div>
      <p class="public-footer-text">TUPTA · Fé, caridade e acolhimento.</p>
      <div class="public-footer-divider" aria-hidden="true"></div>
    </footer>
  `;
}

function renderPublicRegistrationView() {
  const today = new Date();
  const maxBirthDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const success = publicScreenState === 'registration-success';

  return `
    <div class="public-shell">
      ${renderPublicTopbar()}
      <main class="public-main public-registration-main">
        ${
          success
            ? `
          <section class="public-registration-card public-registration-success" aria-labelledby="registration-success-title">
            <div class="public-registration-success-banner">
              <span class="public-registration-success-icon" aria-hidden="true">${icons.check}</span>
              <h1 id="registration-success-title">Inscrição Enviada!</h1>
              <span class="public-registration-flourish" aria-hidden="true"></span>
            </div>
            <div class="public-registration-success-copy">
              <img
                class="public-registration-portrait"
                src="./assets/pai-tome.jpg"
                alt="Retrato de Pai Tomé das Almas"
                width="372"
                height="449"
                decoding="async"
              />
              <p>Recebemos sua manifestação de interesse em fazer parte da nossa casa.</p>
              <p>Sua inscrição foi encaminhada à Direção da TUPTA, que irá analisar com carinho e entrará em contato em breve, pelos dados informados.</p>
              <img
                class="public-registration-signature"
                src="./assets/pai-tome-assinatura.png"
                alt="Assinatura: Pai Tomé te abençoe!"
                width="840"
                height="260"
                decoding="async"
              />
              <button type="button" class="public-registration-submit" id="btn-registration-home">
                ${icons.home}
                <span>Voltar para a Página Inicial</span>
              </button>
            </div>
          </section>
          `
            : `
          <section class="public-registration-card" aria-labelledby="registration-title">
            <header class="public-registration-banner">
              <button type="button" class="public-registration-back" id="btn-registration-back" aria-label="Voltar à página inicial">
                ${icons.back}
              </button>
              <div>
                <h1 id="registration-title">Ficha de Inscrição</h1>
                <p>Pedido de ingresso na TUPTA</p>
              </div>
              <span class="public-registration-banner-mark" aria-hidden="true">${icons.sparkles}</span>
            </header>
            <div class="public-registration-content">
              <p class="public-registration-intro">Preencha seus dados abaixo. Sua inscrição será analisada pela Direção da Casa e entraremos em contato.</p>
              <form class="public-registration-form" id="public-registration-form">
                <div class="public-registration-fields">
                  <div class="input-group public-registration-field">
                    <label class="input-label" for="registration-name"><span>${icons.user}</span>Nome completo <span aria-hidden="true">*</span></label>
                    <div class="input-box"><input id="registration-name" name="nome" type="text" autocomplete="name" placeholder="Digite seu nome completo" required /></div>
                  </div>
                  <div class="input-group public-registration-field">
                    <label class="input-label" for="registration-phone"><span>${icons.message}</span>WhatsApp / Telefone <span aria-hidden="true">*</span></label>
                    <div class="input-box"><input id="registration-phone" name="telefone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(61) 99999-9999" required /></div>
                  </div>
                  <div class="input-group public-registration-field">
                    <label class="input-label" for="registration-email"><span>${icons.message}</span>E-mail (opcional)</label>
                    <div class="input-box"><input id="registration-email" name="email" type="email" autocomplete="email" placeholder="seuemail@exemplo.com" /></div>
                  </div>
                  <div class="input-group public-registration-field">
                    <label class="input-label" for="registration-birthdate"><span>${icons.calendar}</span>Data de nascimento <span aria-hidden="true">*</span></label>
                    <div class="input-box"><input id="registration-birthdate" name="dataNascimento" type="date" max="${maxBirthDate}" autocomplete="bday" required /></div>
                  </div>
                  <div class="input-group public-registration-field">
                    <label class="input-label" for="registration-interest"><span>${icons.usersGroup}</span>Como deseja se integrar? <span aria-hidden="true">*</span></label>
                    <div class="input-box">
                      <select id="registration-interest" name="integracao" required>
                        <option value="">Selecione uma opção</option>
                        <option value="Médium / Pré-médium">Médium / Pré-médium</option>
                        <option value="Cambone">Cambone</option>
                        <option value="Consulente">Consulente</option>
                        <option value="Gostaria de conversar com a Direção">Gostaria de conversar com a Direção</option>
                      </select>
                    </div>
                  </div>
                  <div class="input-group public-registration-field public-registration-field--message">
                    <label class="input-label" for="registration-message"><span>${icons.message}</span>Conte um pouco sobre você <span aria-hidden="true">*</span></label>
                    <div class="input-box public-registration-textarea">
                      <textarea id="registration-message" name="mensagem" rows="4" placeholder="Já frequenta as giras? Possui experiência em Umbanda? Fale um pouco da sua caminhada e do seu interesse em entrar na casa." required></textarea>
                    </div>
                  </div>
                </div>
                <button type="submit" class="public-registration-submit" id="btn-registration-submit">
                  ${icons.arrowRight}
                  <span>Enviar Inscrição à Direção</span>
                </button>
              </form>
            </div>
          </section>
          `
        }
      </main>
      ${renderPublicFooter()}
    </div>
  `;
}

export function renderPublicView() {
  if (publicScreenState !== 'home') return renderPublicRegistrationView();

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
      ${renderPublicTopbar()}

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
                  ${
                    nextEvent.imagemUrl
                      ? `<img class="public-next-gira-image" src="${escapeHtml(nextEvent.imagemUrl)}" alt="Imagem de ${escapeHtml(nextEvent.titulo)}" data-ratio="${nextEvent.imagemProporcao === '1:1' ? '1:1' : '16:9'}" loading="lazy" />`
                      : ''
                  }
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
                <h2 id="sec-area-mediuns">Quer fazer parte da corrente?</h2>
                <p>Acesse a área exclusiva de inscrição.</p>
              </div>
              <button type="button" class="public-member-cta-btn" id="btn-member-area-cta">
                <span>Entrar na ficha de cadastro</span>
                ${icons.arrowRight}
              </button>
            </div>
          </section>
        </div>

        ${renderPublicFooter()}
      </main>
    </div>
  `;
}

export function bindPublicEvents(container) {
  const goToLogin = () => {
    publicScreenState = 'home';
    const user = store.state.user;
    if (user && user.status !== 'inativo') {
      router.navigate(user.perfil === 'admin' ? 'admin-dashboard' : 'medium-home', { resetHistory: true });
      return;
    }
    router.navigate('login', { resetHistory: true });
  };

  container.querySelector('#btn-public-login')?.addEventListener('click', goToLogin);
  const renderCurrentPublicScreen = () => {
    container.innerHTML = renderPublicView();
    bindPublicEvents(container);
    window.scrollTo(0, 0);
  };

  container.querySelector('#btn-member-area-cta')?.addEventListener('click', () => {
    publicScreenState = 'registration';
    renderCurrentPublicScreen();
    container.querySelector('#registration-name')?.focus({ preventScroll: true });
  });

  container.querySelector('#btn-registration-back')?.addEventListener('click', () => {
    publicScreenState = 'home';
    renderCurrentPublicScreen();
  });

  container.querySelector('#btn-registration-home')?.addEventListener('click', () => {
    publicScreenState = 'home';
    renderCurrentPublicScreen();
  });

  container.querySelector('#public-registration-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitButton = container.querySelector('#btn-registration-submit');
    const fields = new FormData(form);
    const birthdate = formatDateBR(fields.get('dataNascimento'));
    const mensagem = [
      `Data de nascimento: ${birthdate}`,
      `Como deseja se integrar: ${fields.get('integracao')}`,
      '',
      String(fields.get('mensagem') || '').trim()
    ].join('\n');

    submitButton.disabled = true;
    submitButton.querySelector('span').textContent = 'Enviando inscrição...';
    try {
      const result = await supabaseService.submitPreCadastro({
        nome: fields.get('nome'),
        telefone: fields.get('telefone'),
        email: fields.get('email'),
        mensagem
      });
      if (!result.ok) {
        showToast(`Não foi possível enviar a inscrição: ${result.error || 'Tente novamente.'}`);
        return;
      }
      publicScreenState = 'registration-success';
      renderCurrentPublicScreen();
    } catch (error) {
      showToast(`Não foi possível enviar a inscrição: ${error.message}`);
    } finally {
      if (submitButton.isConnected) {
        submitButton.disabled = false;
        submitButton.querySelector('span').textContent = 'Enviar Inscrição à Direção';
      }
    }
  });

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
      const queueSession = store.getFilaGiraSessoes().find((session) => session.eventoId === ev.id);
      const hasOpenQueue = queueSession?.status === 'aberta';
      openModal({
        title: ev.titulo,
        bodyHtml: `
          <div class="list-stack">
            ${
              ev.imagemUrl
                ? `<img class="public-event-detail-image" src="${escapeHtml(ev.imagemUrl)}" alt="Imagem de ${escapeHtml(ev.titulo)}" data-ratio="${ev.imagemProporcao === '1:1' ? '1:1' : '16:9'}" />`
                : ''
            }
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
            selectFilaGiraSession(queueSession.id);
            router.navigate('fila-gira');
          });
        }
      });
    });
  });

}