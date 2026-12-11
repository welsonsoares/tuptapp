import { formatBRL, formatDateBR, escapeHtml } from './format.js';

const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function getMonthKey(isoDate) {
    return String(isoDate || '').slice(0, 7); // YYYY-MM
}

function formatMonthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    if (!y || !m) return ym;
    return `${MONTHS_SHORT[m - 1]}/${String(y).slice(2)}`;
}

/**
 * Filtra lançamentos pelo período selecionado ('mensal' | 'semestral' | 'anual')
 */
export function filterFluxoByPeriod(fluxoCaixa = [], periodo = 'semestral') {
    const sorted = [...fluxoCaixa].sort((a, b) => String(a.data).localeCompare(String(b.data)));
    if (sorted.length === 0) return [];

    const refDateStr = sorted[sorted.length - 1].data || new Date().toISOString().slice(0, 10);
    const [refY, refM] = refDateStr.split('-').map(Number);

    const monthsBack = periodo === 'mensal' ? 1 : periodo === 'semestral' ? 6 : 12;
    const startDate = new Date(refY, (refM || 1) - monthsBack, 1);
    const startYm = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`;

    return sorted.filter((item) => getMonthKey(item.data) >= startYm);
}

/**
 * Agrupa séries mensais para os gráficos de Receitas x Despesas e Fundo Terreno
 */
export function buildBalanceteSeries(fluxoCaixa = [], periodo = 'semestral') {
    const filtered = filterFluxoByPeriod(fluxoCaixa, periodo);
    const map = new Map();

    filtered.forEach((item) => {
        const ym = getMonthKey(item.data);
        if (!ym) return;
        if (!map.has(ym)) {
            map.set(ym, { ym, label: formatMonthLabel(ym), entradas: 0, saidas: 0, terrenoMes: 0 });
        }
        const bucket = map.get(ym);
        const val = Number(item.valor || 0);
        if (item.tipo === 'entrada') {
            bucket.entradas += val;
            if (item.fundo_terreno) bucket.terrenoMes += val;
        } else if (item.tipo === 'saida') {
            bucket.saidas += val;
        }
    });

    const series = Array.from(map.values()).sort((a, b) => a.ym.localeCompare(b.ym));
    let acumuladoTerreno = 0;
    series.forEach((s) => {
        acumuladoTerreno += s.terrenoMes;
        s.terrenoAcumulado = acumuladoTerreno;
    });

    return { filtered, series };
}

/**
 * Gráfico SVG: Comparativo Receitas x Despesas (Barras Agrupadas)
 */
export function renderReceitasDespesasSvg(series) {
    if (!series.length) {
        return `<div class="empty-state-box">Sem lançamentos no período selecionado para gerar o gráfico.</div>`;
    }

    const width = 560;
    const height = 210;
    const padL = 56;
    const padR = 16;
    const padT = 20;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxVal = Math.max(100, ...series.flatMap((s) => [s.entradas, s.saidas]));
    const stepX = plotW / series.length;
    const barW = Math.min(22, Math.max(8, stepX * 0.28));

    const gridLines = [0, 0.5, 1].map((ratio) => {
        const y = padT + plotH - ratio * plotH;
        const val = Math.round(maxVal * ratio);
        return `
      <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#E6DAC8" stroke-dasharray="3 3" />
      <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#6B5D4D">R$${val}</text>
    `;
    }).join('');

    const bars = series.map((s, idx) => {
        const cx = padL + idx * stepX + stepX / 2;
        const hIn = (s.entradas / maxVal) * plotH;
        const hOut = (s.saidas / maxVal) * plotH;
        const yIn = padT + plotH - hIn;
        const yOut = padT + plotH - hOut;

        return `
      <g>
        <rect x="${cx - barW - 2}" y="${yIn}" width="${barW}" height="${Math.max(2, hIn)}" rx="4" fill="#1E7E4A">
          <title>${s.label} — Entradas: ${formatBRL(s.entradas)}</title>
        </rect>
        <rect x="${cx + 2}" y="${yOut}" width="${barW}" height="${Math.max(2, hOut)}" rx="4" fill="#B83227">
          <title>${s.label} — Saídas: ${formatBRL(s.saidas)}</title>
        </rect>
        <text x="${cx}" y="${height - 10}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#3B2B1C">${s.label}</text>
      </g>
    `;
    }).join('');

    return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:220px;display:block" role="img" aria-label="Gráfico Receitas versus Despesas">
      ${gridLines}
      ${bars}
    </svg>
    <div style="display:flex;gap:16px;justify-content:center;font-size:0.76rem;color:var(--text-secondary)">
      <span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:2px;background:#1E7E4A;display:inline-block"></i> Receitas (Entradas)</span>
      <span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:2px;background:#B83227;display:inline-block"></i> Despesas (Saídas)</span>
    </div>
  `;
}

/**
 * Gráfico SVG: Evolução Acumulada do Fundo Pró-Terreno
 */
export function renderFundoTerrenoSvg(series, meta = 25000) {
    if (!series.length) {
        return `<div class="empty-state-box">Sem movimentações do Fundo Terreno no período.</div>`;
    }

    const width = 560;
    const height = 190;
    const padL = 56;
    const padR = 20;
    const padT = 18;
    const padB = 32;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxVal = Math.max(100, ...series.map((s) => s.terrenoAcumulado));
    const points = series.map((s, idx) => {
        const x = series.length === 1 ? padL + plotW / 2 : padL + (idx / (series.length - 1)) * plotW;
        const y = padT + plotH - (s.terrenoAcumulado / maxVal) * plotH;
        return { x, y, ...s };
    });

    const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
    const area = `${points[0].x},${padT + plotH} ${polyline} ${points[points.length - 1].x},${padT + plotH}`;

    const dots = points.map((p) => `
    <g>
      <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#6B3F1D" stroke="#FFF" stroke-width="1.5">
        <title>${p.label} — Acumulado: ${formatBRL(p.terrenoAcumulado)}</title>
      </circle>
      <text x="${p.x}" y="${p.y - 8}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#6B3F1D">${formatBRL(p.terrenoAcumulado)}</text>
      <text x="${p.x}" y="${height - 10}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#3B2B1C">${p.label}</text>
    </g>
  `).join('');

    return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:200px;display:block" role="img" aria-label="Evolução do Fundo Pró-Terreno">
      <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#D8C8B2" />
      <polygon points="${area}" fill="rgba(107, 63, 29, 0.14)" />
      <polyline fill="none" stroke="#6B3F1D" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${polyline}" />
      ${dots}
    </svg>
    <div style="text-align:center;font-size:0.75rem;color:var(--text-secondary)">
      Meta do Fundo Pró-Terreno: <strong>${formatBRL(meta)}</strong>
    </div>
  `;
}

/**
 * Abre janela formatada de Balancete Oficial TUPTA e aciona impressão / Salvar como PDF
 */
export function exportBalancetePDF({ periodo, filtered, series, totalTerrenoGeral, fundoTerrenoMeta }) {
    const labelPeriodo = periodo === 'mensal' ? 'Mensal (Mês Atual)' : periodo === 'semestral' ? 'Semestral (Últimos 6 Meses)' : 'Anual (Últimos 12 Meses)';
    const totalEntradas = filtered.filter((i) => i.tipo === 'entrada').reduce((s, i) => s + Number(i.valor || 0), 0);
    const totalSaidas = filtered.filter((i) => i.tipo === 'saida').reduce((s, i) => s + Number(i.valor || 0), 0);
    const saldoPeriodo = totalEntradas - totalSaidas;
    const pctTerreno = Math.min(100, Math.round((totalTerrenoGeral / (fundoTerrenoMeta || 25000)) * 100));

    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) return false;

    win.document.write(`
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8" />
      <title>Balancete Financeiro — TUPTA (${labelPeriodo})</title>
      <style>
        body { font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #2B170A; margin: 28px; }
        .header { border-bottom: 2px solid #6B3F1D; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
        .header h1 { margin: 0; font-size: 18px; color: #6B3F1D; }
        .header p { margin: 4px 0 0; font-size: 12px; color: #6B5D4D; }
        .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
        .kpi { border: 1px solid #DFD3C3; border-radius: 8px; padding: 10px; background: #FBF7F0; }
        .kpi span { display: block; font-size: 11px; color: #6B5D4D; }
        .kpi strong { font-size: 15px; }
        h2 { font-size: 14px; margin: 18px 0 8px; color: #4A2B13; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
        th, td { border: 1px solid #E2D6C5; padding: 7px 9px; text-align: left; }
        th { background: #F3EAD9; font-weight: 700; }
        .num { text-align: right; font-variant-numeric: tabular-nums; }
        .in { color: #1E7E4A; font-weight: 700; }
        .out { color: #B83227; font-weight: 700; }
        .footer { margin-top: 28px; font-size: 11px; color: #6B5D4D; display: flex; justify-content: space-between; border-top: 1px solid #E2D6C5; padding-top: 10px; }
        @media print { body { margin: 12mm; } }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>Tenda de Umbanda Pai Tomé das Almas — T.U.P.T.A.</h1>
          <p>Balancete Financeiro &amp; Fundo Pró-Terreno · Recorte: <strong>${escapeHtml(labelPeriodo)}</strong></p>
        </div>
        <div style="text-align:right;font-size:11px;color:#6B5D4D">
          Emitido em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>

      <div class="kpis">
        <div class="kpi"><span>Receitas no Período</span><strong class="in">${formatBRL(totalEntradas)}</strong></div>
        <div class="kpi"><span>Despesas no Período</span><strong class="out">${formatBRL(totalSaidas)}</strong></div>
        <div class="kpi"><span>Saldo do Período</span><strong>${formatBRL(saldoPeriodo)}</strong></div>
        <div class="kpi"><span>Fundo Pró-Terreno (Total)</span><strong>${formatBRL(totalTerrenoGeral)} (${pctTerreno}%)</strong></div>
      </div>

      <h2>Resumo Mensal (Receitas x Despesas &amp; Fundo Terreno)</h2>
      <table>
        <thead>
          <tr>
            <th>Competência</th>
            <th class="num">Receitas</th>
            <th class="num">Despesas</th>
            <th class="num">Resultado Mês</th>
            <th class="num">Fundo Terreno (Acum.)</th>
          </tr>
        </thead>
        <tbody>
          ${series.map((s) => `
            <tr>
              <td>${escapeHtml(s.label)}</td>
              <td class="num in">${formatBRL(s.entradas)}</td>
              <td class="num out">${formatBRL(s.saidas)}</td>
              <td class="num">${formatBRL(s.entradas - s.saidas)}</td>
              <td class="num">${formatBRL(s.terrenoAcumulado)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <h2>Detalhamento dos Lançamentos (${filtered.length})</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>Categoria</th>
            <th>Descrição</th>
            <th>Destino</th>
            <th class="num">Valor</th>
          </tr>
        </thead>
        <tbody>
          ${[...filtered].reverse().map((cx) => `
            <tr>
              <td>${formatDateBR(cx.data)}</td>
              <td>${escapeHtml(cx.categoria)}</td>
              <td>${escapeHtml(cx.descricao)}</td>
              <td>${cx.fundo_terreno ? 'Fundo Pró-Terreno' : 'Caixa Geral'}</td>
              <td class="num ${cx.tipo === 'entrada' ? 'in' : 'out'}">${cx.tipo === 'entrada' ? '+' : '-'} ${formatBRL(cx.valor)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="footer">
        <span>Prestação de Contas Interna — Direção T.U.P.T.A.</span>
        <span>Documento gerado eletronicamente pelo TUPTAPP</span>
      </div>
      <script>
        window.onload = () => { window.focus(); window.print(); };
      </script>
    </body>
    </html>
  `);
    win.document.close();
    return true;
}