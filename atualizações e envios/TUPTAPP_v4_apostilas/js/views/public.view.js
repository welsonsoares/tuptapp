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

export function renderPublicView() {
  const { houseConfig, eventos, comunicados } = store.state;
  const publicEvents = eventos.filter((ev) => (ev.visibilidade || 'publico') === 'publico');
  const publicNotices = comunicados.filter((c) => (c.visibilidade || 'publico') === 'publico');

  return `
    <div class="public-shell">
      <header class="public-topbar">
        <div class="public-brand">
          <img src="./assets/logo-tupta.svg" alt="Brasão TUPTA" />
          <div>
            <div class="public-brand-title">TUPTA · Área Aberta</div>
            <div class="public-brand-sub">Tenda de Umbanda Pai Tomé das Almas</div>
          </div>
        </div>
        <button type="button" class="btn-chip btn-chip--primary" id="btn-public-login">
          <span>Entrar (Médiuns)</span>
        </button>
      </header>

      <main class="public-main">
        <section class="public-hero">
          <h1>Saravá! Seja bem-vindo(a) ao TUPTA</h1>
          <p>${escapeHtml(houseConfig.boasVindasPublica)}</p>
        </section>

        <div class="page-pad">
          ${
            publicNotices.length > 0
              ? `
          <div class="card">
            <h2 class="section-title" style="margin-bottom:10px">
              <span class="section-title-left">${icons.megaphone} Avisos Abertos aos Consulentes</span>
            </h2>
            <div class="responsive-cards-grid">
              ${publicNotices
                .map(
                  (c) => `
                <div class="card-soft notice-preview">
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
          </div>
          `
              : ''
          }

          <div class="two-col-desktop">
            <div class="card" style="display:flex;flex-direction:column;gap:12px">
              <h2 class="section-title">
                <span class="section-title-left">${icons.sparkles} Regras de Vestimenta Branca</span>
              </h2>
              <ul class="rule-list">
                ${houseConfig.vestimentaRegras.map((regra) => `<li>${escapeHtml(regra)}</li>`).join('')}
              </ul>

              <div class="card-soft" style="display:flex;flex-direction:column;gap:6px">
                <div style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;color:var(--brand-brown)">
                  ${icons.mapPin}
                  <span>Endereço e Horários das Giras</span>
                </div>
                <div style="font-size:0.84rem;color:var(--text-primary)">${escapeHtml(houseConfig.endereco)}</div>
                <div style="font-size:0.82rem;color:var(--text-secondary)">${escapeHtml(houseConfig.horariosGiras)}</div>
              </div>
            </div>

            <div class="card" style="display:flex;flex-direction:column;gap:12px">
              <h2 class="section-title">
                <span class="section-title-left">${icons.wallet} Apoie Nossas Ações Beneficentes</span>
              </h2>
              <p style="margin:0;font-size:0.85rem;color:var(--text-secondary);line-height:1.45">
                Sua doação ajuda a manter a caridade gratuita e os eventos beneficentes como a <strong>${escapeHtml(houseConfig.pixEventoBeneficente)}</strong>.
              </p>
              <div class="pix-box">
                <div>
                  <div style="font-size:0.74rem;font-weight:700;color:var(--text-secondary)">Chave Pix (${escapeHtml(houseConfig.pixBeneficiario)})</div>
                  <div class="pix-key-code" id="public-pix-key">${escapeHtml(houseConfig.pixKey)}</div>
                </div>
                <button type="button" class="btn-chip btn-chip--primary" id="btn-copy-public-pix">
                  ${icons.copy}
                  <span>Copiar Chave Pix</span>
                </button>
              </div>
            </div>
          </div>

          <div class="two-col-desktop">
            <div class="card" style="display:flex;flex-direction:column;gap:12px">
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
                      <span style="color:var(--text-secondary)">${icons.arrowRight}</span>
                    </button>
                  `;
                        })
                        .join('')
                    : `<div class="empty-state-box">Nenhuma gira pública cadastrada no momento.</div>`
                }
              </div>
            </div>

            <div class="card" style="display:flex;flex-direction:column;gap:12px">
              <h2 class="section-title">
                <span class="section-title-left">${icons.userPlus} Quero Entrar para a Casa</span>
              </h2>
              <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.45">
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
        </div>

        ${renderWaveFooter()}
      </main>
    </div>
  `;
}

export function bindPublicEvents(container) {
  container.querySelector('#btn-public-login')?.addEventListener('click', () => {
    router.navigate('login', { resetHistory: true });
  });

  container.querySelector('#btn-copy-public-pix')?.addEventListener('click', async () => {
    const ok = await copyText(store.state.houseConfig.pixKey);
    showToast(ok ? 'Chave Pix copiada!' : `Chave Pix: ${store.state.houseConfig.pixKey}`);
  });

  container.querySelectorAll('[data-public-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = store.state.eventos.find((item) => item.id === btn.dataset.publicEvent);
      if (!ev) return;
      openModal({
        title: escapeHtml(ev.titulo),
        bodyHtml: `
          <div class="list-stack">
            <div class="card-soft">
              <strong>Data:</strong> ${formatDateBR(ev.data)}<br />
              <strong>Horário:</strong> ${escapeHtml(ev.horario)}
            </div>
            <p style="margin:0;font-size:0.9rem;line-height:1.5;color:var(--text-secondary)">${escapeHtml(ev.descricao)}</p>
          </div>
        `
      });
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
