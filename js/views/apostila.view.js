import { icons } from '../utils/icons.js';
import { escapeHtml } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { showToast } from '../components/shell.js';
import { openSignatureModal } from '../components/signature-pad.js';

const CATEGORIES = [
  { id: 'fundamentos', label: 'Fundamentos' },
  { id: 'pontos', label: 'Pontos Cantados' },
  { id: 'ervas_banhos', label: 'Ervas & Banhos' },
  { id: 'orixas', label: 'Orixás' }
];

let activeCategory = 'fundamentos';
let activeCleanup = null;

export function cleanupApostilaProtection() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
}

export function renderApostilaView() {
  const user = store.state.user;

  if (!store.isActiveUser()) {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Acesso Bloqueado — Cadastro Inativo</strong>
          <p style="margin:8px 0 0">
            Seu cadastro está marcado como <strong>inativo</strong>. A leitura da Apostila Digital está suspensa enquanto durar a inativação. Seu histórico espiritual e financeiro permanece preservado.
          </p>
        </div>
      </div>
    `;
  }

  if (!store.canReadApostila()) {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Acesso Restrito à Corrente</strong>
          <p style="margin:8px 0 0">A Apostila Digital é liberada apenas para Médiuns Ativos e Direção do TUPTA.</p>
        </div>
      </div>
    `;
  }

  const hasSignedLgpd = store.hasSignedTerm('lgpd_sigilo');
  if (!hasSignedLgpd) {
    return `
      <div class="page-pad">
        <h1 class="screen-heading">
          <span style="color:var(--brand-brown);display:inline-flex">${icons.book}</span>
          <span>Apostila Digital Protegida</span>
        </h1>
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;gap:8px;color:var(--brand-brown);font-weight:800">
            ${icons.shield}
            <span>Aceite Obrigatório de Sigilo &amp; LGPD</span>
          </div>
          <p style="margin:0;font-size:0.88rem;line-height:1.5;color:var(--text-secondary)">
            Para acessar os estudos, pontos cantados e fundamentos da casa, é necessário assinar digitalmente o Termo de Sigilo, LGPD e Normas do TUPTA.
          </p>
          <button type="button" class="btn-primary btn-primary--centered" id="btn-sign-apostila-term">
            ${icons.pen}
            <span>Assinar Termo e Liberar Apostila</span>
          </button>
        </div>
      </div>
    `;
  }

  const items = store.state.apostilaConteudos
    .filter((a) => a.categoria === activeCategory)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

  const watermarkText = `${user.nome || 'Médium'} · ${user.email || user.uid}`;
  const watermarks = Array.from({ length: 18 }, () => `<span class="apostila-watermark-item">${escapeHtml(watermarkText)}</span>`).join('');

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.book}</span>
        <span>Apostila Digital Protegida</span>
      </h1>

      <div class="card-soft" style="display:flex;align-items:center;gap:8px;font-size:0.8rem;color:var(--text-secondary)">
        ${icons.shield}
        <span>Material exclusivo para leitura no app. Cópia, impressão e compartilhamento são proibidos.</span>
      </div>

      <div class="filter-tabs">
        ${CATEGORIES.map(
          (cat) => `
          <button type="button" class="filter-tab ${activeCategory === cat.id ? 'is-active' : ''}" data-ap-cat="${cat.id}">
            ${cat.label}
          </button>
        `
        ).join('')}
      </div>

      <div class="apostila-protected-shell" id="apostila-shell">
        <div class="apostila-watermark-layer" aria-hidden="true">
          ${watermarks}
        </div>

        <div class="apostila-blur-overlay" id="apostila-blur-overlay">
          <div class="card" style="max-width:340px">
            <strong>Leitura Protegida</strong>
            <p style="margin:6px 0 0;font-size:0.84rem;color:var(--text-secondary)">
              O conteúdo foi ocultado automaticamente ao sair da janela. Clique na tela para retomar os estudos.
            </p>
          </div>
        </div>

        <div class="apostila-protected-content">
          ${
            items.length > 0
              ? items
                  .map(
                    (art) => `
              <article class="apostila-article">
                <h3>${escapeHtml(art.titulo)}</h3>
                <p>${escapeHtml(art.conteudo)}</p>
              </article>
            `
                  )
                  .join('')
              : `<div class="empty-state-box">Nenhum conteúdo cadastrado nesta categoria ainda.</div>`
          }
        </div>

        <div class="apostila-print-notice">
          Conteúdo protegido da Tenda de Umbanda Pai Tomé das Almas — Impressão não autorizada.
        </div>
      </div>
    </div>
  `;
}

export function bindApostilaEvents(container) {
  cleanupApostilaProtection();

  container.querySelector('#btn-sign-apostila-term')?.addEventListener('click', () => {
    openSignatureModal({
      tipoTermo: 'lgpd_sigilo',
      onSuccess: () => router.render()
    });
  });

  container.querySelectorAll('[data-ap-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.apCat;
      router.render();
    });
  });

  const shell = container.querySelector('#apostila-shell');
  if (!shell) return;

  const blockAction = (e) => {
    e.preventDefault();
    showToast('Cópia e menu de contexto bloqueados na Apostila Digital.');
  };

  const setBlurred = (blurred) => {
    shell.classList.toggle('is-blurred', blurred);
  };

  const handleVisibility = () => setBlurred(document.hidden);
  const handleBlur = () => setBlurred(true);
  const handleFocus = () => setBlurred(false);

  const handleKeyDown = (e) => {
    const key = e.key.toLowerCase();
    if (key === 'printscreen') {
      setBlurred(true);
      showToast('Captura de tela bloqueada pela proteção da Apostila.');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'p', 's', 'u'].includes(key)) {
      e.preventDefault();
      showToast('Atalho bloqueado na Apostila Digital do TUPTA.');
    }
  };

  shell.addEventListener('contextmenu', blockAction);
  shell.addEventListener('copy', blockAction);
  shell.addEventListener('cut', blockAction);
  shell.addEventListener('dragstart', blockAction);
  shell.addEventListener('click', handleFocus);

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('blur', handleBlur);
  window.addEventListener('focus', handleFocus);
  window.addEventListener('keydown', handleKeyDown);

  activeCleanup = () => {
    shell.removeEventListener('contextmenu', blockAction);
    shell.removeEventListener('copy', blockAction);
    shell.removeEventListener('cut', blockAction);
    shell.removeEventListener('dragstart', blockAction);
    shell.removeEventListener('click', handleFocus);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('blur', handleBlur);
    window.removeEventListener('focus', handleFocus);
    window.removeEventListener('keydown', handleKeyDown);
  };
}
