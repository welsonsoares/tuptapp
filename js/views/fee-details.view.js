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

export function renderFeeDetailsView() {
  const { selectedCompetencia, mensalidades, user } = store.state;
  const isAdmin = user?.perfil === 'admin';
  const fee = mensalidades[selectedCompetencia] || {
    competencia: selectedCompetencia,
    vencimentoDia: 10,
    valorTotal: 100,
    valorPago: 0,
    status: 'pendente',
    observacoes: 'Mensalidade aberta para esta competência.',
    pagamentos: []
  };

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
              fee.pagamentos.length > 0
                ? fee.pagamentos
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
        vencimentoDia: 10,
        valorTotal: 100,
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
