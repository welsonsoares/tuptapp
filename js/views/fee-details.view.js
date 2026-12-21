import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, formatCompetencia, formatDateBR, shiftCompetencia } from '../utils/format.js';
import { store } from '../store.js';
import {
  supabaseService,
  PIX_RECEIPT_ALLOWED_MIMES,
  detectPixReceiptMimeFromBytes,
  normalizePixReceiptMime
} from '../services/supabase.service.js';

let activeReceiptPreviewReqId = 0;

function hasPdfFileExtension(value) {
  const clean = String(value || '').split(/[?#]/)[0].trim().toLowerCase();
  return clean.endsWith('.pdf');
}

const BLOCKED_RECEIPT_MIMES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'text/xml',
  'application/xml',
  'text/plain'
]);

async function fetchAndValidateReceiptPreview(resolvedUrl, { isPdfHint = false } = {}) {
  const isBlobUrl = resolvedUrl.startsWith('blob:');
  const fetchOptions = isBlobUrl
    ? {}
    : { credentials: 'omit', referrerPolicy: 'no-referrer' };
  const response = await fetch(resolvedUrl, fetchOptions);
  if (!response || !response.ok) {
    return { ok: false, error: 'Comprovante inválido ou indisponível.' };
  }

  const headerMime = normalizePixReceiptMime(response.headers?.get?.('content-type') || '');
  if (headerMime && BLOCKED_RECEIPT_MIMES.has(headerMime)) {
    return { ok: false, error: 'Comprovante bloqueado por tipo de conteúdo não permitido.' };
  }

  const buffer = await response.arrayBuffer();
  if (!buffer || buffer.byteLength === 0) {
    return { ok: false, error: 'Comprovante inválido ou vazio.' };
  }

  const detectedMime = detectPixReceiptMimeFromBytes(new Uint8Array(buffer));
  if (!detectedMime || !PIX_RECEIPT_ALLOWED_MIMES.has(detectedMime)) {
    return { ok: false, error: 'Comprovante inválido: formato não suportado.' };
  }

  if (headerMime && headerMime !== 'application/octet-stream' && headerMime !== detectedMime) {
    return { ok: false, error: 'Comprovante inválido: conteúdo incompatível com o cabeçalho.' };
  }

  if (isPdfHint && detectedMime !== 'application/pdf') {
    return { ok: false, error: 'Comprovante inválido: arquivo .pdf sem assinatura %PDF- válida.' };
  }

  const safeBlob = new Blob([buffer], { type: detectedMime });
  const previewBlobUrl = URL.createObjectURL(safeBlob);
  return { ok: true, previewBlobUrl, mimeType: detectedMime };
}
import { openModal, showToast } from '../components/shell.js';
import { router } from '../router.js';

async function copyPixKey(pixKey) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(pixKey);
      return true;
    }
  } catch {
    // fallback
  }
  const input = document.createElement('input');
  input.value = pixKey;
  document.body.appendChild(input);
  input.select();
  const ok = document.execCommand('copy');
  input.remove();
  return ok;
}

function formatShortCompetencia(competencia) {
  const [month, year] = formatCompetencia(competencia).split('/');
  return `${month.slice(0, 3)}/${year}`;
}

function getNextDueDate(day) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dueDay = Math.max(1, Number(day) || 10);
  const makeDate = (year, month) => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(dueDay, lastDay));
  };
  let dueDate = makeDate(now.getFullYear(), now.getMonth());
  if (dueDate < today) dueDate = makeDate(now.getFullYear(), now.getMonth() + 1);
  const isoDate = `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`;
  return formatDateBR(isoDate);
}

function renderMediumFeeDetailsView({ selectedCompetencia, mensalidades, user, fee }) {
  const valorTotal = Number(fee.valorTotal) || 0;
  const valorPago = Number(fee.valorPago) || 0;
  const restante = Math.max(0, valorTotal - valorPago);
  const isPaid = valorTotal > 0 && restante === 0;
  const pct = valorTotal > 0 ? Math.min(100, Math.round((valorPago / valorTotal) * 100)) : 0;
  const vencimentoDia = Number(fee.vencimentoDia || user?.vencimento_dia) || 10;
  const periods = Object.entries(mensalidades || {})
    .filter(([competencia, monthly]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(competencia) && monthly)
    .map(([competencia, monthly]) => ({ ...monthly, competencia }));

  if (!periods.some((period) => period.competencia === selectedCompetencia)) {
    periods.push({ ...fee, competencia: selectedCompetencia, pagamentos: fee.pagamentos || [] });
  }
  periods.sort((a, b) => b.competencia.localeCompare(a.competencia));

  const historyHtml = periods
    .map((period) => {
      const payments = Array.isArray(period.pagamentos)
        ? [...period.pagamentos].sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')))
        : [];
      const periodPaid =
        Number(period.valorTotal) > 0 && Number(period.valorPago) >= Number(period.valorTotal);
      const latestPayment = payments.find((payment) => payment.data);
      const periodStatus = periodPaid ? 'Pago' : 'Pendente';
      const periodBadge = periodPaid ? 'badge--pago' : 'badge--pendente';
      const paymentDetails = payments.length
        ? payments
            .map((payment) => {
              const validationStatus = payment.status_validacao || 'validado';
              const validationBadge =
                validationStatus === 'validado'
                  ? 'badge--pago'
                  : validationStatus === 'rejeitado'
                    ? 'badge--atrasado'
                    : 'badge--pendente';
              const validationLabel =
                validationStatus === 'validado'
                  ? 'Confirmado'
                  : validationStatus === 'rejeitado'
                    ? 'Recusado'
                    : 'Aguardando validação';

              return `
                <article class="fee-history-payment">
                  <div class="fee-history-payment-heading">
                    <div>
                      <strong>${formatBRL(payment.valor)}</strong>
                      <span>${formatDateBR(payment.data)}</span>
                    </div>
                    <span class="badge ${validationBadge}">${validationLabel}</span>
                  </div>
                  <p>${escapeHtml(payment.descricao || 'Pagamento')} · ${escapeHtml(payment.forma || 'Forma não informada')}</p>
                  ${payment.comprovante_nome ? `<span class="fee-history-receipt-name">Comprovante: ${escapeHtml(payment.comprovante_nome)}</span>` : ''}
                  ${
                    payment.comprovante_url
                      ? `<button type="button" class="btn-chip" data-view-receipt="${escapeHtml(payment.comprovante_url)}" data-receipt-name="${escapeHtml(payment.comprovante_nome || '')}">${icons.eye} Ver comprovante</button>`
                      : ''
                  }
                </article>
              `;
            })
            .join('')
        : '<p class="fee-history-empty-period">Nenhum pagamento registrado neste período.</p>';

      return `
        <details class="fee-history-entry">
          <summary>
            <span class="fee-history-calendar">${icons.calendar}</span>
            <span class="fee-history-period">
              <strong>${formatShortCompetencia(period.competencia)}</strong>
              <span>${latestPayment ? `Pagamento em ${formatDateBR(latestPayment.data)}` : 'Ver detalhes do período'}</span>
            </span>
            <span class="badge ${periodBadge}">${periodStatus}</span>
            <span class="fee-history-chevron">${icons.chevronRight}</span>
          </summary>
          <div class="fee-history-payment-list">${paymentDetails}</div>
        </details>
      `;
    })
    .join('');

  return `
    <div class="page-pad fee-page fee-page--medium">
      <section class="fee-page-hero">
        <span class="fee-page-heading-icon">${icons.calendar}</span>
        <div>
          <h1>Mensalidades</h1>
          <p>Acompanhe sua situação e consulte seu histórico de pagamentos.</p>
        </div>
      </section>

      <section class="card fee-current-card" aria-label="Resumo da mensalidade">
        <div class="fee-current-highlight">
          <span class="fee-current-icon">${icons.wallet}</span>
          <div class="fee-current-copy">
            <div class="fee-current-title-row">
              <h2>Sua Mensalidade</h2>
              <div class="fee-current-period">
                <button type="button" class="month-arrow-btn" id="fee-prev-month" aria-label="Mês anterior">${icons.chevronLeft}</button>
                <span>${formatShortCompetencia(selectedCompetencia)}</span>
                <button type="button" class="month-arrow-btn" id="fee-next-month" aria-label="Próximo mês">${icons.chevronRight}</button>
              </div>
            </div>
            <strong class="fee-current-amount">${formatBRL(valorTotal)}</strong>
            <span class="fee-current-due">${icons.calendar} Vencimento: dia ${vencimentoDia} de cada mês</span>
          </div>
          <span class="badge ${isPaid ? 'badge--pago' : 'badge--pendente'}">
            ${isPaid ? icons.check : icons.clock}
            ${isPaid ? 'Pago' : 'Pendente'}
          </span>
        </div>

        <div class="fee-current-breakdown">
          <div class="fee-current-breakdown-labels">
            <span>Pago: <strong>${formatBRL(valorPago)}</strong></span>
            <span>Restante: <strong>${formatBRL(restante)}</strong></span>
          </div>
          <div class="progress-track" role="progressbar" aria-label="Percentual da mensalidade paga" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill ${isPaid ? 'progress-fill--done' : ''}" style="width:${pct}%"></div>
          </div>
        </div>

        <div class="fee-payment-actions">
          <button type="button" class="fee-payment-button fee-payment-button--primary" id="btn-register-payment" ${isPaid ? 'disabled' : ''}>
            ${icons.wallet}<span>${isPaid ? 'Mensalidade quitada' : 'Pagar com Pix'}</span>
          </button>
          <button type="button" class="fee-payment-button fee-payment-button--secondary" disabled aria-label="Pagamento recorrente com cartão indisponível">
            ${icons.card}<span>Cartão (recorrente)</span>
          </button>
        </div>
        <p class="fee-payment-unavailable">Pagamento recorrente com cartão ainda não está disponível.</p>
      </section>

      <section class="fee-summary-grid" aria-label="Resumo financeiro">
        <article class="card fee-summary-item">
          <span class="fee-summary-icon">${icons.calendar}</span>
          <div><span>Próximo Vencimento</span><strong>${getNextDueDate(vencimentoDia)}</strong></div>
        </article>
        <article class="card fee-summary-item">
          <span class="fee-summary-icon">${icons.card}</span>
          <div><span>Plano Mensal</span><strong>${formatBRL(valorTotal)}</strong></div>
        </article>
        <article class="card fee-summary-item">
          <span class="fee-summary-icon">${icons.check}</span>
          <div><span>Situação</span><strong class="fee-summary-status">${isPaid ? 'Pago' : 'Pendente'}</strong></div>
        </article>
      </section>

      <section class="card fee-history-card" id="fee-history-list">
        <div class="fee-history-heading">
          <h2>${icons.note}<span>Histórico de Pagamentos</span></h2>
          <button type="button" id="fee-history-toggle" aria-expanded="false">Ver tudo ${icons.chevronRight}</button>
        </div>
        <div class="fee-history-list">${historyHtml}</div>
      </section>

      <aside class="fee-important-note">
        <span class="fee-important-icon">${icons.info}</span>
        <div>
          <strong>Importante</strong>
          <ul>
            <li>O valor da mensalidade é de ${formatBRL(valorTotal)}.</li>
            <li>O vencimento é todo dia ${vencimentoDia} de cada mês.</li>
            <li>Em caso de dúvidas, utilize “Solicitações à Direção” no menu principal.</li>
          </ul>
        </div>
      </aside>
    </div>
  `;
}

export function renderFeeDetailsView() {
  const { selectedCompetencia, mensalidades, user } = store.state;
  const isAdmin = user?.perfil === 'admin';
  const fee = mensalidades[selectedCompetencia] || {
    competencia: selectedCompetencia,
    vencimentoDia: Number(user?.vencimento_dia) || 10,
    valorTotal: Number(user?.valor_mensalidade) || 100,
    valorPago: 0,
    status: 'pendente',
    observacoes: 'Mensalidade aberta para esta competência.',
    pagamentos: []
  };
  const feePayments = Array.isArray(fee.pagamentos) ? fee.pagamentos : [];

  if (!isAdmin) {
    return renderMediumFeeDetailsView({ selectedCompetencia, mensalidades, user, fee });
  }

  const restante = Math.max(0, fee.valorTotal - fee.valorPago);
  const pct = fee.valorTotal > 0 ? Math.min(100, Math.round((fee.valorPago / fee.valorTotal) * 100)) : 0;
  const isPaid = restante === 0;

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.card}</span>
        <span>Detalhes da Mensalidade</span>
      </h1>

      <div class="two-col-desktop">
        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card">
            <div class="month-pill-row">
              <div class="month-nav-inline">
                <button type="button" class="month-arrow-btn" id="fee-prev-month" aria-label="Mês anterior">
                  ${icons.chevronLeft}
                </button>
                <span>${formatCompetencia(selectedCompetencia)}</span>
                <button type="button" class="month-arrow-btn" id="fee-next-month" aria-label="Próximo mês">
                  ${icons.chevronRight}
                </button>
              </div>
              <span class="badge ${isPaid ? 'badge--pago' : 'badge--pendente'}">
                ${isPaid ? icons.check : icons.clock}
                ${isPaid ? 'Quitado' : 'Pendente'}
              </span>
            </div>

            <div class="fee-total-block">
              <span>Valor total</span>
              <strong>${formatBRL(fee.valorTotal)}</strong>
            </div>

            <div class="fee-breakdown-row" style="margin-top:8px">
              <span>Valor pago</span>
              <span class="val-paid">${formatBRL(fee.valorPago)}</span>
            </div>

            <div class="fee-breakdown-row">
              <span>Valor restante</span>
              <span class="val-rest">${formatBRL(restante)}</span>
            </div>

            <div style="margin-top:10px">
              <div class="progress-track">
                <div class="progress-fill ${isPaid ? 'progress-fill--done' : ''}" style="width:${pct}%"></div>
              </div>
              <div class="progress-caption">${pct}% quitado</div>
            </div>
          </div>

          <button type="button" class="btn-primary btn-primary--centered" id="btn-register-payment" ${isPaid ? 'disabled style="opacity:0.6;cursor:not-allowed"' : ''}>
            <span>${isPaid ? 'Mensalidade Quitada' : 'Registrar Pagamento / Enviar Pix'}</span>
          </button>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          <div style="display:flex;flex-direction:column;gap:8px">
            <h2 class="section-title">
              <span class="section-title-left">${icons.note} Observações</span>
            </h2>
            <div class="obs-box">${escapeHtml(fee.observacoes)}</div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px">
            <h2 class="section-title">
              <span class="section-title-left">${icons.clock} Histórico de Pagamentos</span>
            </h2>
            ${
              feePayments.length > 0
                ? feePayments
                    .map((p) => {
                      const st = p.status_validacao || 'validado';
                      const badgeCls =
                        st === 'validado'
                          ? 'badge--pago'
                          : st === 'rejeitado'
                          ? 'badge--atrasado'
                          : 'badge--pendente';
                      const badgeLabel =
                        st === 'validado'
                          ? 'Validado'
                          : st === 'rejeitado'
                          ? 'Recusado'
                          : 'Aguardando validação';
                      return `
              <div class="payment-item" style="flex-direction:column;align-items:stretch">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                  <div>
                    <div class="payment-item-title">${formatDateBR(p.data)} – ${formatBRL(p.valor)}</div>
                    <div class="payment-item-sub">${escapeHtml(p.descricao)} · ${escapeHtml(p.forma)}</div>
                    ${p.comprovante_nome ? `<div class="payment-item-sub">Comprovante: ${escapeHtml(p.comprovante_nome)}</div>` : ''}
                  </div>
                  <span class="badge ${badgeCls}">${badgeLabel}</span>
                </div>
                ${
                  p.comprovante_url || (isAdmin && st === 'pendente')
                    ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
                        ${
                          p.comprovante_url
                            ? `<button type="button" class="btn-chip" data-view-receipt="${escapeHtml(p.comprovante_url)}" data-receipt-name="${escapeHtml(p.comprovante_nome || '')}">${icons.eye} Ver Comprovante</button>`
                            : ''
                        }
                        ${
                          isAdmin && st === 'pendente'
                            ? `<button type="button" class="btn-chip btn-chip--success" data-validate-pay="${escapeHtml(p.id)}:validado">Validar</button>
                               <button type="button" class="btn-chip btn-chip--danger" data-validate-pay="${escapeHtml(p.id)}:rejeitado">Recusar</button>`
                            : ''
                        }
                      </div>`
                    : ''
                }
              </div>
            `;
                    })
                    .join('')
                : `<div class="card-soft" style="font-size:0.86rem;color:var(--text-secondary)">Nenhum pagamento registrado neste mês.</div>`
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

export function bindFeeDetailsEvents(container) {
  container.querySelector('#fee-history-toggle')?.addEventListener('click', (event) => {
    const entries = Array.from(container.querySelectorAll('.fee-history-entry'));
    const expand = entries.some((entry) => !entry.open);
    entries.forEach((entry) => {
      entry.open = expand;
    });
    event.currentTarget.setAttribute('aria-expanded', String(expand));
    event.currentTarget.innerHTML = `${expand ? 'Recolher' : 'Ver tudo'} ${icons.chevronRight}`;
  });

  container.querySelector('#fee-prev-month')?.addEventListener('click', () => {
    store.state.selectedCompetencia = shiftCompetencia(store.state.selectedCompetencia, -1);
    store.save();
    router.render();
  });

  container.querySelector('#fee-next-month')?.addEventListener('click', () => {
    store.state.selectedCompetencia = shiftCompetencia(store.state.selectedCompetencia, 1);
    store.save();
    router.render();
  });

  container.querySelectorAll('[data-view-receipt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const reqId = ++activeReceiptPreviewReqId;
      const rawUrl = btn.dataset.viewReceipt || '';
      const receiptName = btn.dataset.receiptName || '';
      const isPdfHint = hasPdfFileExtension(rawUrl) || hasPdfFileExtension(receiptName);

      btn.disabled = true;
      try {
        const url = await supabaseService.getPixReceiptPreviewUrl(rawUrl);
        if (reqId !== activeReceiptPreviewReqId) return;

        if (!url) {
          showToast(
            !supabaseService.isConfigured() && rawUrl && !rawUrl.toLowerCase().startsWith('blob:')
              ? 'Comprovante disponível apenas quando conectado ao Supabase.'
              : 'Comprovante inválido ou indisponível.'
          );
          return;
        }

        const validated = await fetchAndValidateReceiptPreview(url, { isPdfHint });
        if (reqId !== activeReceiptPreviewReqId) {
          if (validated.previewBlobUrl) {
            URL.revokeObjectURL(validated.previewBlobUrl);
          }
          return;
        }

        if (!validated.ok) {
          showToast(validated.error || 'Comprovante inválido ou indisponível.');
          return;
        }

        const { previewBlobUrl, mimeType } = validated;
        let revoked = false;
        const revokePreview = () => {
          if (!revoked) {
            revoked = true;
            URL.revokeObjectURL(previewBlobUrl);
          }
        };

        const isPdf = mimeType === 'application/pdf';
        openModal({
          title: 'Comprovante Pix Anexado',
          bodyHtml: isPdf
            ? `<iframe src="${escapeHtml(previewBlobUrl)}" referrerpolicy="no-referrer" style="width:100%;height:65vh;border:0;border-radius:10px" title="Comprovante PDF"></iframe>`
            : `<div style="text-align:center"><img src="${escapeHtml(previewBlobUrl)}" referrerpolicy="no-referrer" alt="Comprovante Pix" style="max-width:100%;max-height:65vh;border-radius:10px" /></div>`,
          onClose: revokePreview
        });
      } catch {
        if (reqId === activeReceiptPreviewReqId) {
          showToast('Comprovante inválido ou indisponível.');
        }
      } finally {
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-validate-pay]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [payId, status] = btn.dataset.validatePay.split(':');
      const res = await supabaseService.validatePayment(store.state.selectedCompetencia, payId, status);
      if (!res.ok) {
        showToast(`Erro: ${res.error}`);
        return;
      }
      router.render();
      showToast(status === 'validado' ? 'Comprovante validado!' : 'Comprovante recusado.');
    });
  });

  container.querySelector('#btn-register-payment')?.addEventListener('click', () => {
    activeReceiptPreviewReqId += 1;
    const comp = store.state.selectedCompetencia;
    if (!store.state.mensalidades[comp]) {
      store.state.mensalidades[comp] = {
        competencia: comp,
        vencimentoDia: Number(store.state.user?.vencimento_dia) || 10,
        valorTotal: Number(store.state.user?.valor_mensalidade) || 100,
        valorPago: 0,
        status: 'pendente',
        observacoes: 'Mensalidade aberta.',
        pagamentos: []
      };
    }
    const currentFee = store.state.mensalidades[comp];
    const restante = Math.max(0, currentFee.valorTotal - currentFee.valorPago);
    const { pixKey, pixBeneficiario } = store.state.houseConfig;

    openModal({
      title: `Registrar Pagamento (${formatCompetencia(comp)})`,
      bodyHtml: `
        <form id="payment-form" class="login-form">
          <div class="pix-box">
            <div>
              <div style="font-size:0.72rem;font-weight:700;color:var(--text-secondary)">Chave Pix · ${escapeHtml(pixBeneficiario)}</div>
              <div class="pix-key-code">${escapeHtml(pixKey)}</div>
            </div>
            <button type="button" class="btn-chip btn-chip--primary" id="btn-copy-modal-pix">
              ${icons.copy}
              <span>Copiar Chave</span>
            </button>
          </div>

          ${
            store.state.user?.perfil === 'admin'
              ? `<div class="input-group">
                  <label class="input-label" for="pay-medium-select">Médium Pagador</label>
                  <div class="input-box">
                    <select id="pay-medium-select">
                      ${store.state.mediums
                        .filter((m) => m.status === 'ativo' && m.role !== 'consulente')
                        .map(
                          (m) =>
                            `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nome)} (${formatBRL(m.valorPadrao || 100)})</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                </div>`
              : ''
          }

          <div class="input-group">
            <label class="input-label" for="pay-value">Valor (restam ${formatBRL(restante)})</label>
            <div class="input-box">
              <input id="pay-value" type="number" step="0.01" min="1" max="${restante}" value="${restante}" required />
            </div>
          </div>

          <div class="input-group">
            <label class="input-label" for="pay-method">Forma de pagamento</label>
            <div class="input-box">
              <select id="pay-method">
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Transferência">Transferência</option>
              </select>
            </div>
          </div>

          <div class="input-group">
            <label class="input-label" for="pay-receipt-file">Comprovante Pix (Imagem ou PDF)</label>
            <div class="file-upload-box">
              <label class="file-upload-label" for="pay-receipt-file">
                ${icons.upload}
                <span>Selecionar comprovante</span>
              </label>
              <input id="pay-receipt-file" type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,image/png,image/jpeg,image/webp,image/gif,application/pdf" class="sr-only" />
              <div id="pay-file-meta" class="file-upload-meta">Nenhum arquivo selecionado (PNG, JPG, WebP, GIF ou PDF até 5 MB)</div>
            </div>
          </div>

          <div class="input-group">
            <label class="input-label" for="pay-obs">Observação (opcional)</label>
            <div class="input-box">
              <input id="pay-obs" type="text" placeholder="Ex.: Pago via Pix para tesouraria" />
            </div>
          </div>

          <button type="submit" class="btn-primary btn-primary--centered" id="btn-confirm-pay">Confirmar Pagamento</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#btn-copy-modal-pix')?.addEventListener('click', async () => {
          const ok = await copyPixKey(pixKey);
          showToast(ok ? 'Chave Pix copiada!' : `Chave Pix: ${pixKey}`);
        });

        const fileInput = root.querySelector('#pay-receipt-file');
        const fileMeta = root.querySelector('#pay-file-meta');
        let selectedFile = null;

        fileInput?.addEventListener('change', async () => {
          const file = fileInput.files?.[0] || null;
          if (!file) {
            selectedFile = null;
            fileMeta.textContent = 'Nenhum arquivo selecionado (PNG, JPG, WebP, GIF ou PDF até 5 MB)';
            return;
          }
          const validation = await supabaseService.validatePixReceiptFile(file);
          if (!validation.ok) {
            showToast(validation.error);
            fileInput.value = '';
            selectedFile = null;
            fileMeta.textContent = 'Nenhum arquivo selecionado (PNG, JPG, WebP, GIF ou PDF até 5 MB)';
            return;
          }
          selectedFile = file;
          fileMeta.textContent = `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
        });

        root.querySelector('#payment-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const val = root.querySelector('#pay-value').value;
          const method = root.querySelector('#pay-method').value;
          const obs = root.querySelector('#pay-obs').value;
          const submitBtn = root.querySelector('#btn-confirm-pay');

          submitBtn.disabled = true;
          const targetMediumId = root.querySelector('#pay-medium-select')?.value || '';
          const res = await supabaseService.registerPaymentWithReceipt({
            competencia: comp,
            valor: val,
            forma: method,
            observacao: obs,
            file: selectedFile,
            targetMediumId
          });
          submitBtn.disabled = false;

          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }

          close();
          router.render();
          showToast(
            selectedFile && store.state.user?.perfil !== 'admin'
              ? 'Comprovante enviado para validação da Direção!'
              : 'Pagamento registrado com sucesso!'
          );
        });
      }
    });
  });
}
