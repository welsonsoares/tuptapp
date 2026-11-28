import { icons } from '../utils/icons.js';
import { escapeHtml, formatDateBR } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from '../components/shell.js';
import { openSignatureModal } from '../components/signature-pad.js';

const CATEGORIES = [
  { id: 'fundamentos', label: 'Fundamentos' },
  { id: 'pontos', label: 'Pontos Cantados' },
  { id: 'ervas_banhos', label: 'Ervas & Banhos' },
  { id: 'orixas', label: 'Orixás' }
];

let activeMainTab = 'pdfs'; // 'pdfs' | 'resumos' | 'admin_liberacoes'
let activeCategory = 'fundamentos';
let selectedAdminMediumId = '';
let activeCleanup = null;

export function cleanupApostilaProtection() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
}

function getTermKeyForApostila(ap) {
  return `apostila_pdf_${ap.slug}`;
}

function getSignedRecordForApostila(ap, mediumId = store.state.user?.uid) {
  if (!mediumId) return null;
  const key = getTermKeyForApostila(ap);
  return (store.state.termosAssinados || []).find(
    (t) => t.profile_id === mediumId && t.tipo_termo === key && t.aceito
  );
}

function renderPdfLibrarySection() {
  const user = store.state.user;
  const isAdmin = user?.perfil === 'admin';
  const authorizedPdfs = store.getAuthorizedApostilasPdf();

  if (authorizedPdfs.length === 0) {
    return `
      <div class="card empty-state-box">
        <strong>Nenhuma Apostila em PDF Liberada Ainda</strong>
        <p style="margin:8px 0 0">
          A liberação das apostilas oficiais da T.U.P.T.A. (Iniciantes, Desenvolvimento e Limpeza) é feita individualmente pela Direção conforme o grau de obrigação e caminhada na casa.
        </p>
      </div>
    `;
  }

  return `
    <div class="card-soft" style="display:flex;align-items:flex-start;gap:10px;font-size:0.82rem;color:var(--text-secondary)">
      <span style="color:var(--brand-brown);margin-top:2px">${icons.shield}</span>
      <div>
        <strong>Material Oficial Restrito da T.U.P.T.A.:</strong> Você pode <strong>Ler Online</strong> dentro do aplicativo com proteção de tela ou <strong>Baixar o PDF</strong> após assinar digitalmente o Termo de Confidencialidade de cada apostila.
      </div>
    </div>

    <div class="responsive-cards-grid">
      ${authorizedPdfs
        .map((ap) => {
          const signedRec = getSignedRecordForApostila(ap);
          const isSigned = Boolean(signedRec);
          return `
            <div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px">
              <div style="display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <span class="badge badge--info">${ap.total_paginas || 0} páginas · PDF</span>
                  ${
                    isAdmin
                      ? `<span class="badge badge--pendente">Acesso Direção</span>`
                      : isSigned
                      ? `<span class="badge badge--pago">Termo Assinado (${formatDateBR(signedRec.assinado_em)})</span>`
                      : `<span class="badge badge--inativo">Requer Termo p/ Download</span>`
                  }
                </div>

                <div style="font-weight:800;font-size:1rem;color:var(--brand-brown-dark);line-height:1.3">
                  ${escapeHtml(ap.titulo)}
                </div>

                <p style="margin:0;font-size:0.84rem;color:var(--text-secondary);line-height:1.45">
                  ${escapeHtml(ap.subtitulo || '')}
                </p>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:4px;border-top:1px solid var(--border-soft)">
                <button type="button" class="btn-chip btn-chip--primary" data-read-pdf="${escapeHtml(ap.id)}">
                  ${icons.eye}
                  <span>Ler Online (Sem Download)</span>
                </button>
                <button type="button" class="btn-chip ${isSigned ? 'btn-chip--success' : ''}" data-download-pdf="${escapeHtml(ap.id)}">
                  ${icons.download}
                  <span>${isSigned ? 'Baixar PDF' : 'Assinar Termo & Baixar'}</span>
                </button>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderAdminLiberacoesSection() {
  const allPdfs = (store.state.apostilasPdf || []).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  const eligibleMediums = (store.state.mediums || []).filter((m) => m.role !== 'admin');

  if (!selectedAdminMediumId && eligibleMediums.length > 0) {
    selectedAdminMediumId = eligibleMediums[0].id;
  }

  const selectedMedium = eligibleMediums.find((m) => m.id === selectedAdminMediumId) || null;

  return `
    <div class="card" style="display:flex;flex-direction:column;gap:14px">
      <div>
        <strong style="font-size:0.98rem;color:var(--brand-brown-dark)">Controle Individual de Liberação de Apostilas</strong>
        <p style="margin:4px 0 0;font-size:0.83rem;color:var(--text-secondary)">
          Selecione um médium da corrente para marcar quais das 3 apostilas oficiais estão liberadas e acompanhar os termos assinados.
        </p>
      </div>

      ${
        eligibleMediums.length === 0
          ? `<div class="empty-state-box">Nenhum médium cadastrado para gerenciar liberações.</div>`
          : `
        <div class="input-group">
          <label class="input-label">Selecionar Médium / Pré-Médium</label>
          <div class="input-box">
            <select id="admin-ap-medium-select">
              ${eligibleMediums
                .map(
                  (m) => `
                <option value="${escapeHtml(m.id)}" ${m.id === selectedAdminMediumId ? 'selected' : ''}>
                  ${escapeHtml(m.nome)} — ${escapeHtml(m.funcao)} (${m.status === 'ativo' ? 'Ativo' : 'Inativo'})
                </option>
              `
                )
                .join('')}
            </select>
          </div>
        </div>

        ${
          selectedMedium
            ? `
          <div class="list-stack">
            ${allPdfs
              .map((ap) => {
                const isReleased = store.hasApostilaAccess(ap.id, selectedMedium.id);
                const signedRec = getSignedRecordForApostila(ap, selectedMedium.id);
                return `
                  <div class="card-soft" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
                    <div style="flex:1;min-width:220px">
                      <div style="font-weight:800;font-size:0.9rem;color:var(--text-primary)">
                        ${escapeHtml(ap.titulo)}
                      </div>
                      <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px">
                        Arquivo: <code>${escapeHtml(ap.arquivo_path)}</code> · ${ap.total_paginas} págs.
                      </div>
                      <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
                        ${
                          isReleased
                            ? `<span class="badge badge--pago">Liberada para Leitura</span>`
                            : `<span class="badge badge--inativo">Não Liberada</span>`
                        }
                        ${
                          signedRec
                            ? `<span class="badge badge--info">Termo Assinado em ${formatDateBR(signedRec.assinado_em)}</span>`
                            : `<span class="badge">Termo Pendente</span>`
                        }
                      </div>
                    </div>

                    <div style="display:flex;align-items:center;gap:8px">
                      ${
                        signedRec
                          ? `<button type="button" class="btn-chip" data-view-signature="${escapeHtml(signedRec.id)}">
                              ${icons.pen}
                              <span>Ver Assinatura</span>
                            </button>`
                          : ''
                      }
                      <button
                        type="button"
                        class="btn-chip ${isReleased ? 'btn-chip--danger' : 'btn-chip--primary'}"
                        data-toggle-ap-lib="${escapeHtml(selectedMedium.id)}:${escapeHtml(ap.id)}:${isReleased ? '0' : '1'}"
                      >
                        <span>${isReleased ? 'Revogar Acesso' : 'Liberar Apostila'}</span>
                      </button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
            : ''
        }
      `
      }
    </div>

    <div class="card" style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
      <strong style="font-size:0.94rem;color:var(--brand-brown-dark)">Auditoria de Leitura &amp; Downloads (Últimos Registros)</strong>
      ${
        (store.state.apostilasLogs || []).length > 0
          ? `<div class="list-stack">
              ${(store.state.apostilasLogs || [])
                .slice(0, 12)
                .map((log) => {
                  const med = (store.state.mediums || []).find((m) => m.id === log.medium_id);
                  const ap = (store.state.apostilasPdf || []).find((a) => a.id === log.apostila_id);
                  return `
                    <div class="card-soft" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:0.8rem">
                      <div>
                        <strong>${escapeHtml(med?.nome || 'Médium')}</strong> · ${escapeHtml(ap?.titulo || 'Apostila')}
                        <div style="font-size:0.74rem;color:var(--text-muted)">${formatDateBR(log.created_at)}</div>
                      </div>
                      <span class="badge ${log.acao === 'download_pdf' ? 'badge--pendente' : 'badge--info'}">
                        ${log.acao === 'download_pdf' ? 'Download PDF' : 'Leitura Online'}
                      </span>
                    </div>
                  `;
                })
                .join('')}
            </div>`
          : `<div class="empty-state-box">Nenhum acesso registrado ainda.</div>`
      }
    </div>
  `;
}

function renderTextResumosSection() {
  const user = store.state.user;
  const items = store.state.apostilaConteudos
    .filter((a) => a.categoria === activeCategory)
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

  const watermarkText = `${user.nome || 'Médium'} · ${user.email || user.uid}`;
  const watermarks = Array.from({ length: 18 }, () => `<span class="apostila-watermark-item">${escapeHtml(watermarkText)}</span>`).join('');

  return `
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
  `;
}

export function renderApostilaView() {
  const user = store.state.user;
  const isAdmin = user?.perfil === 'admin';

  if (!store.isActiveUser()) {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Acesso Bloqueado — Cadastro Inativo</strong>
          <p style="margin:8px 0 0">
            Seu cadastro está marcado como <strong>inativo</strong>. A leitura das Apostilas da T.U.P.T.A. está suspensa enquanto durar a inativação. Seu histórico espiritual e financeiro permanece preservado.
          </p>
        </div>
      </div>
    `;
  }

  if (!store.canReadApostila() && user?.role !== 'pre_medium') {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Acesso Restrito à Corrente</strong>
          <p style="margin:8px 0 0">As Apostilas Digitais são liberadas apenas para integrantes ativos da corrente e Direção do TUPTA.</p>
        </div>
      </div>
    `;
  }

  const hasSignedLgpd = store.hasSignedTerm('lgpd_sigilo');
  if (!hasSignedLgpd && !isAdmin) {
    return `
      <div class="page-pad">
        <h1 class="screen-heading">
          <span style="color:var(--brand-brown);display:inline-flex">${icons.book}</span>
          <span>Biblioteca &amp; Apostilas T.U.P.T.A.</span>
        </h1>
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;align-items:center;gap:8px;color:var(--brand-brown);font-weight:800">
            ${icons.shield}
            <span>Aceite Geral de Sigilo &amp; LGPD</span>
          </div>
          <p style="margin:0;font-size:0.88rem;line-height:1.5;color:var(--text-secondary)">
            Antes de acessar a biblioteca de estudos e fundamentos da casa, assine digitalmente o Termo Geral de Sigilo, LGPD e Normas da T.U.P.T.A.
          </p>
          <button type="button" class="btn-primary btn-primary--centered" id="btn-sign-apostila-term">
            ${icons.pen}
            <span>Assinar Termo Geral e Acessar</span>
          </button>
        </div>
      </div>
    `;
  }

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.book}</span>
        <span>Biblioteca &amp; Apostilas T.U.P.T.A.</span>
      </h1>

      <div class="filter-tabs">
        <button type="button" class="filter-tab ${activeMainTab === 'pdfs' ? 'is-active' : ''}" data-ap-main-tab="pdfs">
          Apostilas Oficiais (PDF)
        </button>
        <button type="button" class="filter-tab ${activeMainTab === 'resumos' ? 'is-active' : ''}" data-ap-main-tab="resumos">
          Guias Rápidos &amp; Pontos
        </button>
        ${
          isAdmin
            ? `<button type="button" class="filter-tab ${activeMainTab === 'admin_liberacoes' ? 'is-active' : ''}" data-ap-main-tab="admin_liberacoes">
                Gerenciar Liberações (Admin)
              </button>`
            : ''
        }
      </div>

      ${activeMainTab === 'pdfs' ? renderPdfLibrarySection() : ''}
      ${activeMainTab === 'resumos' ? renderTextResumosSection() : ''}
      ${activeMainTab === 'admin_liberacoes' && isAdmin ? renderAdminLiberacoesSection() : ''}
    </div>
  `;
}

async function openProtectedPdfReader(ap) {
  const user = store.state.user;
  const res = await supabaseService.getApostilaSignedUrl(ap, { download: false });

  if (!res.ok) {
    showToast(res.error || 'Não foi possível abrir o PDF.');
    return;
  }
  supabaseService.logApostilaAccess(ap.id, 'leitura_online');

  const watermarkText = `${user?.nome || 'Médium TUPTA'} · ${user?.email || user?.uid || ''}`;
  const watermarks = Array.from({ length: 12 }, () => `<span class="apostila-watermark-item">${escapeHtml(watermarkText)}</span>`).join('');
  const viewerUrl = `${res.url}#toolbar=0&navpanes=0&scrollbar=1`;

  openModal({
    title: `Leitura Protegida: ${ap.titulo}`,
    bodyHtml: `
      <div class="list-stack">
        <div class="card-soft" style="font-size:0.78rem;color:var(--text-secondary);display:flex;align-items:center;gap:8px">
          ${icons.shield}
          <span>Modo somente leitura com marca d'água rastreável. Para salvar uma cópia no dispositivo, utilize o botão Baixar PDF mediante assinatura do Termo de Confidencialidade.</span>
        </div>

        <div class="pdf-reader-protected-wrap" id="pdf-reader-wrap">
          <div class="apostila-watermark-layer" aria-hidden="true" style="opacity:0.12;z-index:4">
            ${watermarks}
          </div>
          <iframe
            src="${escapeHtml(viewerUrl)}"
            class="pdf-protected-iframe"
            title="${escapeHtml(ap.titulo)}"
          ></iframe>
        </div>
      </div>
    `,
    onMount: (root) => {
      const wrap = root.querySelector('#pdf-reader-wrap');
      wrap?.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showToast('Menu de contexto bloqueado durante a leitura protegida.');
      });
    }
  });
}

async function executePdfDownload(ap) {
  showToast('Gerando link seguro para download...');
  const res = await supabaseService.getApostilaSignedUrl(ap, { download: true });
  if (!res.ok) {
    showToast(res.error || 'Não foi possível baixar o arquivo.');
    return;
  }
  supabaseService.logApostilaAccess(ap.id, 'download_pdf');

  const link = document.createElement('a');
  link.href = res.url;
  link.download = ap.arquivo_path || `${ap.slug}.pdf`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function handleDownloadRequest(ap) {
  const isAdmin = store.state.user?.perfil === 'admin';
  const signedRec = getSignedRecordForApostila(ap);

  if (isAdmin || signedRec) {
    executePdfDownload(ap);
    return;
  }

  openSignatureModal({
    tipoTermo: getTermKeyForApostila(ap),
    apostilaTitulo: ap.titulo,
    submitLabel: 'Assinar Termo e Baixar PDF',
    onSuccess: () => {
      router.render();
      executePdfDownload(ap);
    }
  });
}

export function bindApostilaEvents(container) {
  cleanupApostilaProtection();

  container.querySelector('#btn-sign-apostila-term')?.addEventListener('click', () => {
    openSignatureModal({
      tipoTermo: 'lgpd_sigilo',
      onSuccess: () => router.render()
    });
  });

  container.querySelectorAll('[data-ap-main-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMainTab = btn.dataset.apMainTab;
      router.render();
    });
  });

  container.querySelectorAll('[data-ap-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.apCat;
      router.render();
    });
  });

  container.querySelectorAll('[data-read-pdf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ap = (store.state.apostilasPdf || []).find((a) => a.id === btn.dataset.readPdf);
      if (ap) openProtectedPdfReader(ap);
    });
  });

  container.querySelectorAll('[data-download-pdf]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ap = (store.state.apostilasPdf || []).find((a) => a.id === btn.dataset.downloadPdf);
      if (ap) handleDownloadRequest(ap);
    });
  });

  container.querySelector('#admin-ap-medium-select')?.addEventListener('change', (e) => {
    selectedAdminMediumId = e.target.value;
    router.render();
  });

  container.querySelectorAll('[data-toggle-ap-lib]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [mediumId, apostilaId, flag] = btn.dataset.toggleApLib.split(':');
      const liberar = flag === '1';
      btn.disabled = true;
      const res = await supabaseService.toggleApostilaLiberacao(mediumId, apostilaId, liberar);
      btn.disabled = false;
      if (!res.ok) {
        showToast(`Erro: ${res.error}`);
        return;
      }
      router.render();
      showToast(liberar ? 'Apostila liberada para o médium!' : 'Acesso à apostila revogado.');
    });
  });

  container.querySelectorAll('[data-view-signature]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const term = (store.state.termosAssinados || []).find((t) => t.id === btn.dataset.viewSignature);
      if (!term) return;
      const previewUrl = await supabaseService.getTermSignaturePreviewUrl(term.assinatura_url);
      openModal({
        title: 'Comprovante de Assinatura Digital',
        bodyHtml: `
          <div class="list-stack">
            <div class="card-soft" style="font-size:0.84rem">
              <div><strong>Documento:</strong> ${escapeHtml(term.tipo_termo)}</div>
              <div><strong>Assinado em:</strong> ${formatDateBR(term.assinado_em)}</div>
            </div>
            ${
              previewUrl
                ? `<div style="border:1px solid var(--border-strong);border-radius:12px;background:#fff;padding:12px;text-align:center">
                    <img src="${escapeHtml(previewUrl)}" alt="Assinatura do Médium" style="max-height:180px;margin:0 auto" />
                  </div>`
                : `<div class="empty-state-box">Assinatura registrada em banco (${escapeHtml(term.assinatura_url || 'arquivo privado')}).</div>`
            }
          </div>
        `
      });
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
