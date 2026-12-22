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
let adminFeeSearch = '';
let adminFeeStatusFilter = 'todos';
let adminPaymentMediumId = '';
let adminPaymentDrawerPreference = null;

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

function getLocalDateInputValue() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getAdminFeeRows(competencia) {
  const records = Array.isArray(store.state.adminMensalidadesList) ? store.state.adminMensalidadesList : [];
  return (store.state.mediums || [])
    .filter((medium) => medium.status === 'ativo' && medium.role !== 'consulente')
    .map((medium) => {
      const monthly = records.find((item) => item.medium_id === medium.id && item.competencia === competencia);
      const payments = Array.isArray(monthly?.pagamentos_mensalidade) ? monthly.pagamentos_mensalidade : [];
      const total = Math.max(0, Number(monthly?.valor_total ?? medium.valorPadrao ?? 100) || 0);
      const validatedPayments = payments
        .filter((payment) => (payment.status_validacao || 'validado') === 'validado')
        .reduce((sum, payment) => sum + Number(payment.valor || 0), 0);
      const paid = Math.min(total, Math.max(Number(monthly?.valor_pago || 0), validatedPayments));
      const remaining = Math.max(0, total - paid);
      const status = total > 0 && remaining === 0 ? 'pago' : paid > 0 ? 'parcial' : 'pendente';
      return {
        medium,
        monthly,
        payments: [...payments].sort((a, b) =>
          String(b.data_pagamento || '').localeCompare(String(a.data_pagamento || ''))
        ),
        total,
        paid,
        remaining,
        status
      };
    })
    .sort((a, b) => String(a.medium.nome || '').localeCompare(String(b.medium.nome || ''), 'pt-BR'));
}

function getMediumInitials(name) {
  return String(name || 'M')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

function renderAdminFeeDashboard(selectedCompetencia, mensalidades) {
  const allRows = getAdminFeeRows(selectedCompetencia);
  const adminRecords = Array.isArray(store.state.adminMensalidadesList) ? store.state.adminMensalidadesList : [];
  const totalExpected = allRows.reduce((sum, row) => sum + row.total, 0);
  const totalReceived = allRows.reduce((sum, row) => sum + row.paid, 0);
  const paidCount = allRows.filter((row) => row.status === 'pago').length;
  const partialCount = allRows.filter((row) => row.status === 'parcial').length;
  const pendingCount = allRows.filter((row) => row.status === 'pendente').length;
  const collectionRate = totalExpected > 0 ? Math.min(100, (totalReceived / totalExpected) * 100) : 0;
  const competencies = [
    ...new Set([
      selectedCompetencia,
      ...Array.from({ length: 25 }, (_, index) => shiftCompetencia(selectedCompetencia, index - 12)),
      ...Object.keys(mensalidades || {}),
      ...adminRecords.map((item) => item.competencia)
    ])
  ]
    .filter((value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || ''))
    .sort((a, b) => b.localeCompare(a));
  const defaultMedium =
    allRows.find((row) => row.medium.id === adminPaymentMediumId && row.remaining > 0) ||
    allRows.find((row) => row.remaining > 0) ||
    allRows[0];
  if (!allRows.some((row) => row.medium.id === adminPaymentMediumId && row.remaining > 0)) {
    adminPaymentMediumId = defaultMedium?.medium.id || '';
  }
  const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1200px)').matches;
  const drawerOpen = adminPaymentDrawerPreference ?? isDesktop;
  const rowsHtml = allRows
    .map((row) => {
      const mediumName = row.medium.nome || 'Médium';
      const statusLabel = row.status === 'pago' ? 'Pago' : row.status === 'parcial' ? 'Parcial' : 'Pendente';
      const statusIcon = row.status === 'pago' ? icons.check : row.status === 'parcial' ? icons.clock : icons.close;
      return `
        <tr class="fee-admin-row" data-admin-fee-row data-row-status="${row.status}" data-row-search="${escapeHtml(mediumName.toLocaleLowerCase('pt-BR'))}">
          <td>
            <div class="fee-admin-medium">
              <span class="fee-admin-avatar" aria-hidden="true">${escapeHtml(getMediumInitials(mediumName))}</span>
              <strong>${escapeHtml(mediumName)}</strong>
            </div>
          </td>
          <td class="fee-admin-money">${formatBRL(row.total)}</td>
          <td class="fee-admin-money">${formatBRL(row.paid)}</td>
          <td class="fee-admin-money">${formatBRL(row.remaining)}</td>
          <td><span class="fee-admin-status fee-admin-status--${row.status}">${statusIcon}${statusLabel}</span></td>
          <td>
            <div class="fee-admin-row-actions">
              <button type="button" class="fee-admin-icon-btn" data-admin-fee-details="${escapeHtml(row.medium.id)}" aria-label="Ver detalhes de ${escapeHtml(mediumName)}">${icons.eye}</button>
              <button type="button" class="fee-admin-icon-btn" data-admin-fee-receipt="${escapeHtml(row.medium.id)}" aria-label="Ver comprovante de ${escapeHtml(mediumName)}">${icons.note}</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
  const drawerMediumOptions = allRows
    .map(
      (row) =>
        `<option value="${escapeHtml(row.medium.id)}" ${row.medium.id === adminPaymentMediumId ? 'selected' : ''} ${row.remaining <= 0 ? 'disabled' : ''}>${escapeHtml(row.medium.nome)}</option>`
    )
    .join('');
  const selectedPaymentRow = allRows.find((row) => row.medium.id === adminPaymentMediumId);
  const paymentRemaining = selectedPaymentRow?.remaining || 0;
  const hasOpenBalance = allRows.some((row) => row.remaining > 0);

  return `
    <div class="page-pad fee-admin-page">
      <header class="fee-admin-header ${drawerOpen ? '' : 'fee-admin-header--drawer-closed'}">
        <div class="fee-admin-heading">
          <span class="fee-admin-heading-icon">${icons.wallet}</span>
          <div>
            <h1>Gestão de Mensalidades</h1>
            <p>Direção / Administração</p>
          </div>
        </div>
        <div class="fee-admin-header-actions">
          <label class="fee-admin-competency">
            ${icons.calendar}
            <span>Competência:</span>
            <select id="fee-admin-competency" aria-label="Selecionar competência">
              ${competencies
                .map(
                  (competencia) =>
                    `<option value="${escapeHtml(competencia)}" ${competencia === selectedCompetencia ? 'selected' : ''}>${escapeHtml(formatCompetencia(competencia))}</option>`
                )
                .join('')}
          </select>
          </label>
          <button type="button" class="fee-admin-open-drawer" id="fee-admin-open-drawer">${icons.plus}<span>Registrar pagamento PIX</span></button>
        </div>
      </header>

      <section class="fee-admin-stats" aria-label="Resumo das mensalidades">
        <article class="fee-admin-stat"><span class="fee-admin-stat-icon fee-admin-stat-icon--brown">${icons.usersGroup}</span><div><span>Total de Médiuns</span><strong>${allRows.length}</strong></div></article>
        <article class="fee-admin-stat"><span class="fee-admin-stat-icon fee-admin-stat-icon--green">${icons.check}</span><div><span>Pagos</span><strong>${paidCount}</strong></div></article>
        <article class="fee-admin-stat"><span class="fee-admin-stat-icon fee-admin-stat-icon--gold">${icons.clock}</span><div><span>Parciais</span><strong>${partialCount}</strong></div></article>
        <article class="fee-admin-stat"><span class="fee-admin-stat-icon fee-admin-stat-icon--red">${icons.close}</span><div><span>Pendentes</span><strong>${pendingCount}</strong></div></article>
        <article class="fee-admin-stat fee-admin-stat--received"><span class="fee-admin-stat-icon fee-admin-stat-icon--gold">${icons.wallet}</span><div><span>Total Recebido</span><strong>${formatBRL(totalReceived)}</strong><small>de ${formatBRL(totalExpected)}</small></div></article>
      </section>

      <div class="fee-admin-workspace ${drawerOpen ? 'fee-admin-workspace--drawer-open' : ''}">
        <section class="fee-admin-main">
          <section class="fee-admin-filters" aria-label="Filtros de mensalidades">
            <label class="fee-admin-search">${icons.search}<input id="fee-admin-search" type="search" value="${escapeHtml(adminFeeSearch)}" placeholder="Buscar médium..." aria-label="Buscar médium" /></label>
            <label class="fee-admin-status-filter"><span>Status:</span><select id="fee-admin-status" aria-label="Filtrar por status">
              <option value="todos" ${adminFeeStatusFilter === 'todos' ? 'selected' : ''}>Todos</option>
              <option value="pago" ${adminFeeStatusFilter === 'pago' ? 'selected' : ''}>Pagos</option>
              <option value="parcial" ${adminFeeStatusFilter === 'parcial' ? 'selected' : ''}>Parciais</option>
              <option value="pendente" ${adminFeeStatusFilter === 'pendente' ? 'selected' : ''}>Pendentes</option>
            </select></label>
          </section>

          <section class="fee-admin-table-card" aria-label="Mensalidades por médium">
            <div class="fee-admin-table-scroll">
              <table class="fee-admin-table">
                <thead><tr><th>Médium</th><th>Valor (R$)</th><th>Pago (R$)</th><th>Restante (R$)</th><th>Status</th><th>Ações</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
            <div class="fee-admin-empty" data-admin-fee-empty ${allRows.length ? 'hidden' : ''}>Nenhum médium ativo encontrado.</div>
            <div class="fee-admin-empty" data-admin-fee-filter-empty hidden>Nenhum resultado para os filtros aplicados.</div>
          </section>

          <section class="fee-admin-competency-summary" aria-label="Resumo da competência">
            <div class="fee-admin-summary-title"><span>${icons.wallet}</span><div><strong>Resumo da Competência</strong><span>${escapeHtml(formatCompetencia(selectedCompetencia))}</span></div></div>
            <div class="fee-admin-summary-value"><span>Valor Previsto</span><strong>${formatBRL(totalExpected)}</strong></div>
            <div class="fee-admin-summary-value"><span>Total Recebido</span><strong class="is-positive">${formatBRL(totalReceived)}</strong></div>
            <div class="fee-admin-summary-value"><span>Em Aberto</span><strong class="is-negative">${formatBRL(Math.max(0, totalExpected - totalReceived))}</strong></div>
            <div class="fee-admin-summary-value"><span>Adimplência</span><strong class="fee-admin-adimplencia">${collectionRate.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</strong></div>
          </section>
        </section>

        <button type="button" class="fee-admin-drawer-backdrop" data-fee-admin-close aria-label="Fechar registro de pagamento" tabindex="-1"></button>
        <aside class="fee-admin-drawer ${drawerOpen ? 'is-open' : ''}" aria-hidden="${drawerOpen ? 'false' : 'true'}">
          <header class="fee-admin-drawer-heading">
            <span>${icons.note}</span><h2>Registrar Pagamento PIX</h2>
            <button type="button" data-fee-admin-close aria-label="Fechar">${icons.close}</button>
          </header>
          <form id="fee-admin-payment-form" class="fee-admin-payment-form">
            <label class="fee-admin-field"><span>Médium <b>*</b></span><select id="admin-payment-medium" required ${hasOpenBalance ? '' : 'disabled'}>
              ${hasOpenBalance ? drawerMediumOptions : '<option value="">Não há valores em aberto</option>'}
            </select></label>
            <label class="fee-admin-field"><span>Competência <b>*</b></span><div class="fee-admin-input-with-icon">${icons.calendar}<input id="admin-payment-competency" type="text" value="${escapeHtml(formatCompetencia(selectedCompetencia))}" readonly required /></div></label>
            <label class="fee-admin-field"><span>Valor Recebido <b>*</b></span><div class="fee-admin-input-with-icon"><span class="fee-admin-currency">R$</span><input id="admin-payment-value" type="number" step="0.01" min="0.01" max="${paymentRemaining.toFixed(2)}" value="${paymentRemaining > 0 ? paymentRemaining.toFixed(2) : ''}" required ${hasOpenBalance ? '' : 'disabled'} /></div><small id="admin-payment-remaining">Em aberto: ${formatBRL(paymentRemaining)}</small></label>
            <label class="fee-admin-field"><span>Data do Recebimento <b>*</b></span><div class="fee-admin-input-with-icon">${icons.calendar}<input id="admin-payment-date" type="date" value="${getLocalDateInputValue()}" required /></div></label>
            <div class="fee-admin-field"><span>Comprovante do PIX <b>*</b></span>
              <label class="fee-admin-upload" id="admin-payment-dropzone" for="admin-payment-file">
                ${icons.upload}<strong>Anexar Comprovante</strong><span>Arraste e solte o arquivo aqui ou clique para selecionar.</span>
                <input id="admin-payment-file" type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,image/png,image/jpeg,image/webp,image/gif,application/pdf" class="sr-only" aria-label="Selecionar comprovante Pix obrigatório" />
              </label>
              <small id="admin-payment-file-meta" class="fee-admin-file-meta">Comprovante obrigatório (PNG, JPG, WebP, GIF ou PDF até 5 MB).</small>
            </div>
            <div class="fee-admin-payment-notice">${icons.info}<span>O anexo do comprovante é obrigatório para confirmar o pagamento.</span></div>
            <div class="fee-admin-drawer-actions">
              <button type="button" class="fee-admin-cancel" data-fee-admin-close>${icons.close}<span>Cancelar</span></button>
              <button type="submit" class="fee-admin-confirm" id="admin-payment-submit" ${hasOpenBalance ? '' : 'disabled'}>${icons.check}<span>Confirmar Pagamento</span></button>
            </div>
          </form>
        </aside>
      </div>
    </div>
  `;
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
  if (isAdmin) return renderAdminFeeDashboard(selectedCompetencia, mensalidades);

  const fee = mensalidades[selectedCompetencia] || {
    competencia: selectedCompetencia,
    vencimentoDia: Number(user?.vencimento_dia) || 10,
    valorTotal: Number(user?.valor_mensalidade) || 100,
    valorPago: 0,
    status: 'pendente',
    observacoes: 'Mensalidade aberta para esta competência.',
    pagamentos: []
  };
  return renderMediumFeeDetailsView({ selectedCompetencia, mensalidades, user, fee });
}

function paymentReceiptName(payment) {
  return payment.comprovante_nome || String(payment.comprovante_url || '').split('/').pop() || '';
}

async function showReceiptPreview(rawUrl, receiptName = '', button = null) {
  const reqId = ++activeReceiptPreviewReqId;
  const isPdfHint = hasPdfFileExtension(rawUrl) || hasPdfFileExtension(receiptName);

  if (button) button.disabled = true;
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
      if (validated.previewBlobUrl) URL.revokeObjectURL(validated.previewBlobUrl);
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
    if (reqId === activeReceiptPreviewReqId) showToast('Comprovante inválido ou indisponível.');
  } finally {
    if (button) button.disabled = false;
  }
}

function bindReceiptPreviewButtons(root) {
  root.querySelectorAll('[data-view-receipt]').forEach((button) => {
    button.addEventListener('click', () =>
      showReceiptPreview(button.dataset.viewReceipt || '', button.dataset.receiptName || '', button)
    );
  });
}

function bindPaymentValidationButtons(root, close) {
  root.querySelectorAll('[data-validate-pay]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const [payId, status] = btn.dataset.validatePay.split(':');
      const res = await supabaseService.validatePayment(store.state.selectedCompetencia, payId, status);
      if (!res.ok) {
        showToast(`Erro: ${res.error}`);
        return;
      }
      close?.();
      router.render();
      showToast(status === 'validado' ? 'Comprovante validado!' : 'Comprovante recusado.');
    });
  });
}

function showAdminFeeDetails(row) {
  const paymentHtml = row.payments.length
    ? row.payments
        .map((payment) => {
          const validationStatus = payment.status_validacao || 'validado';
          const statusLabel =
            validationStatus === 'validado'
              ? 'Confirmado'
              : validationStatus === 'rejeitado'
                ? 'Recusado'
                : 'Aguardando validação';
          const statusClass =
            validationStatus === 'validado'
              ? 'fee-admin-status--pago'
              : validationStatus === 'rejeitado'
                ? 'fee-admin-status--pendente'
                : 'fee-admin-status--parcial';
          const receipt = payment.comprovante_url || '';
          const receiptName = paymentReceiptName(payment);
          return `
            <article class="fee-admin-history-payment">
              <div><strong>${formatBRL(payment.valor)}</strong><span>${formatDateBR(payment.data_pagamento || payment.data)}</span></div>
              <span class="fee-admin-status ${statusClass}">${escapeHtml(statusLabel)}</span>
              <p>${escapeHtml(payment.observacoes || payment.descricao || 'Pagamento')} · ${escapeHtml(payment.forma_pagamento || payment.forma || 'Pix')}</p>
              ${receipt ? `<button type="button" class="btn-chip" data-view-receipt="${escapeHtml(receipt)}" data-receipt-name="${escapeHtml(receiptName)}">${icons.eye} Ver comprovante</button>` : '<span class="fee-admin-history-no-receipt">Sem comprovante anexado</span>'}
              ${
                validationStatus === 'pendente'
                  ? `<div class="fee-admin-history-actions"><button type="button" class="btn-chip btn-chip--success" data-validate-pay="${escapeHtml(payment.id)}:validado">Validar</button><button type="button" class="btn-chip btn-chip--danger" data-validate-pay="${escapeHtml(payment.id)}:rejeitado">Recusar</button></div>`
                  : ''
              }
            </article>
          `;
        })
        .join('')
    : '<p class="fee-admin-empty-history">Nenhum pagamento registrado nesta competência.</p>';

  openModal({
    title: `Mensalidade · ${row.medium.nome}`,
    bodyHtml: `
      <div class="fee-admin-detail-summary">
        <span>${escapeHtml(formatCompetencia(store.state.selectedCompetencia))}</span>
        <div><span>Valor da mensalidade</span><strong>${formatBRL(row.total)}</strong></div>
        <div><span>Pago</span><strong class="is-positive">${formatBRL(row.paid)}</strong></div>
        <div><span>Restante</span><strong class="is-negative">${formatBRL(row.remaining)}</strong></div>
      </div>
      <h3 class="fee-admin-history-title">${icons.clock} Histórico de pagamentos</h3>
      <div class="fee-admin-history-list">${paymentHtml}</div>
    `,
    onMount: (root, close) => {
      bindReceiptPreviewButtons(root);
      bindPaymentValidationButtons(root, close);
    }
  });
}

function bindAdminFeeDashboardEvents(container) {
  const competencySelect = container.querySelector('#fee-admin-competency');
  competencySelect?.addEventListener('change', () => {
    store.state.selectedCompetencia = competencySelect.value;
    store.save();
    router.render();
  });

  const searchInput = container.querySelector('#fee-admin-search');
  const statusSelect = container.querySelector('#fee-admin-status');
  const emptyResults = container.querySelector('[data-admin-fee-filter-empty]');
  const applyFilters = () => {
    const query = adminFeeSearch.trim().toLocaleLowerCase('pt-BR');
    let visibleCount = 0;
    container.querySelectorAll('[data-admin-fee-row]').forEach((row) => {
      const matchesName = !query || row.dataset.rowSearch.includes(query);
      const matchesStatus = adminFeeStatusFilter === 'todos' || row.dataset.rowStatus === adminFeeStatusFilter;
      row.hidden = !(matchesName && matchesStatus);
      if (!row.hidden) visibleCount += 1;
    });
    if (emptyResults) emptyResults.hidden = visibleCount > 0 || !container.querySelector('[data-admin-fee-row]');
  };
  searchInput?.addEventListener('input', () => {
    adminFeeSearch = searchInput.value;
    applyFilters();
  });
  statusSelect?.addEventListener('change', () => {
    adminFeeStatusFilter = statusSelect.value;
    applyFilters();
  });
  applyFilters();

  const workspace = container.querySelector('.fee-admin-workspace');
  const drawer = container.querySelector('.fee-admin-drawer');
  const header = container.querySelector('.fee-admin-header');
  const setDrawerOpen = (isOpen) => {
    adminPaymentDrawerPreference = isOpen;
    workspace?.classList.toggle('fee-admin-workspace--drawer-open', isOpen);
    header?.classList.toggle('fee-admin-header--drawer-closed', !isOpen);
    drawer?.classList.toggle('is-open', isOpen);
    drawer?.setAttribute('aria-hidden', String(!isOpen));
    if (isOpen) container.querySelector('#admin-payment-medium')?.focus();
  };
  container.querySelector('#fee-admin-open-drawer')?.addEventListener('click', () => setDrawerOpen(true));
  container.querySelectorAll('[data-fee-admin-close]').forEach((button) => {
    button.addEventListener('click', () => setDrawerOpen(false));
  });

  const mediumSelect = container.querySelector('#admin-payment-medium');
  const amountInput = container.querySelector('#admin-payment-value');
  const remainingLabel = container.querySelector('#admin-payment-remaining');
  const updatePaymentAmount = () => {
    adminPaymentMediumId = mediumSelect?.value || '';
    const row = getAdminFeeRows(store.state.selectedCompetencia).find((item) => item.medium.id === adminPaymentMediumId);
    const remaining = row?.remaining || 0;
    if (amountInput) {
      amountInput.max = remaining.toFixed(2);
      amountInput.value = remaining > 0 ? remaining.toFixed(2) : '';
      amountInput.disabled = remaining <= 0;
    }
    if (remainingLabel) remainingLabel.textContent = `Em aberto: ${formatBRL(remaining)}`;
    const submit = container.querySelector('#admin-payment-submit');
    if (submit) submit.disabled = remaining <= 0;
  };
  mediumSelect?.addEventListener('change', updatePaymentAmount);

  const receiptInput = container.querySelector('#admin-payment-file');
  const dropzone = container.querySelector('#admin-payment-dropzone');
  const fileMeta = container.querySelector('#admin-payment-file-meta');
  let selectedFile = null;
  const setReceiptFile = async (file) => {
    if (!file) return;
    const validation = await supabaseService.validatePixReceiptFile(file);
    if (!validation.ok) {
      selectedFile = null;
      if (receiptInput) receiptInput.value = '';
      if (fileMeta) fileMeta.textContent = validation.error;
      showToast(validation.error);
      return;
    }
    selectedFile = file;
    if (fileMeta) fileMeta.textContent = `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
  };
  receiptInput?.addEventListener('change', () => setReceiptFile(receiptInput.files?.[0]));
  dropzone?.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropzone.classList.add('is-dragging');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragging'));
  dropzone?.addEventListener('drop', (event) => {
    event.preventDefault();
    dropzone.classList.remove('is-dragging');
    setReceiptFile(event.dataTransfer?.files?.[0]);
  });

  container.querySelector('#fee-admin-payment-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedFile) {
      showToast('Anexe o comprovante do Pix para continuar.');
      receiptInput?.focus();
      return;
    }
    const targetMediumId = mediumSelect?.value || '';
    const row = getAdminFeeRows(store.state.selectedCompetencia).find((item) => item.medium.id === targetMediumId);
    const amount = Number(amountInput?.value);
    if (!row || !Number.isFinite(amount) || amount <= 0 || amount > row.remaining) {
      showToast(`Informe um valor válido de até ${formatBRL(row?.remaining || 0)}.`);
      return;
    }
    const submitButton = container.querySelector('#admin-payment-submit');
    if (submitButton) submitButton.disabled = true;
    const result = await supabaseService.registerPaymentWithReceipt({
      competencia: store.state.selectedCompetencia,
      valor: amount,
      forma: 'Pix',
      observacao: '',
      file: selectedFile,
      targetMediumId,
      dataPagamento: container.querySelector('#admin-payment-date')?.value || ''
    });
    if (submitButton) submitButton.disabled = false;
    if (!result.ok) {
      showToast(`Erro: ${result.error}`);
      return;
    }
    selectedFile = null;
    adminPaymentDrawerPreference = true;
    router.render();
    showToast('Pagamento registrado com sucesso!');
  });

  container.querySelectorAll('[data-admin-fee-details]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = getAdminFeeRows(store.state.selectedCompetencia).find(
        (item) => item.medium.id === button.dataset.adminFeeDetails
      );
      if (row) showAdminFeeDetails(row);
    });
  });
  container.querySelectorAll('[data-admin-fee-receipt]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = getAdminFeeRows(store.state.selectedCompetencia).find(
        (item) => item.medium.id === button.dataset.adminFeeReceipt
      );
      const payment = row?.payments.find((item) => item.comprovante_url);
      if (!payment) {
        showToast('Não há comprovante anexado nesta competência.');
        return;
      }
      showReceiptPreview(payment.comprovante_url, paymentReceiptName(payment), button);
    });
  });
}

export function bindFeeDetailsEvents(container) {
  if (store.state.user?.perfil === 'admin') bindAdminFeeDashboardEvents(container);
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
