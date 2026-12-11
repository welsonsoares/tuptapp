import { supabase, showToast } from '../supabase.js';

let chartInstance = null;

export async function renderBalancete(container) {
  const { data: lancamentos = [] } = await supabase
    .from('fluxo_caixa')
    .select('*')
    .order('data_movimento', { ascending: true });

  container.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.8rem;">
        <h2>Balancete Financeiro (TUPTA-20)</h2>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
          <select id="bal-periodo">
            <option value="mensal">Visão Mensal</option>
            <option value="semestral">Visão Semestral</option>
            <option value="anual">Visão Anual</option>
          </select>
          <button id="btn-export-csv" class="btn btn-outline">Exportar CSV</button>
          <button id="btn-export-pdf" class="btn">Exportar PDF</button>
        </div>
      </div>

      <div style="margin-top:1.2rem;max-height:340px;">
        <canvas id="balanceteChart"></canvas>
      </div>
    </div>

    <div class="card">
      <h3>Detalhamento de Receitas, Despesas e Fundo Terreno</h3>
      <table id="tabela-balancete">
        <thead>
          <tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Tipo</th><th>Valor (R$)</th></tr>
        </thead>
        <tbody>
          ${(lancamentos || []).map((l) => `
            <tr>
              <td>${l.data_movimento}</td>
              <td>${l.descricao}</td>
              <td>${l.categoria}</td>
              <td>${l.tipo.toUpperCase()}</td>
              <td>R$ ${Number(l.valor).toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  function buildChart(periodo) {
    const grouped = {};
    (lancamentos || []).forEach((item) => {
      const [ano, mes] = (item.data_movimento || '2026-01').split('-');
      let chave = `${mes}/${ano}`;
      if (periodo === 'semestral') {
        chave = `${Number(mes) <= 6 ? '1º Sem' : '2º Sem'}/${ano}`;
      } else if (periodo === 'anual') {
        chave = ano;
      }

      if (!grouped[chave]) grouped[chave] = { receitas: 0, despesas: 0, terreno: 0 };
      const val = Number(item.valor || 0);
      if (item.tipo === 'receita') grouped[chave].receitas += val;
      if (item.tipo === 'despesa') grouped[chave].despesas += val;
      if (item.categoria === 'fundo_terreno') grouped[chave].terreno += val;
    });

    const labels = Object.keys(grouped);
    const receitas = labels.map((k) => grouped[k].receitas);
    const despesas = labels.map((k) => grouped[k].despesas);
    const terreno = labels.map((k) => grouped[k].terreno);

    if (chartInstance) chartInstance.destroy();
    const ctx = document.getElementById('balanceteChart').getContext('2d');
    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Receitas (R$)', data: receitas, backgroundColor: '#1e3a8a' },
          { label: 'Despesas (R$)', data: despesas, backgroundColor: '#dc2626' },
          { label: 'Fundo Terreno (R$)', data: terreno, backgroundColor: '#0d9488' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  }

  buildChart('mensal');
  document.getElementById('bal-periodo').onchange = (e) => buildChart(e.target.value);

  document.getElementById('btn-export-csv').onclick = () => {
    const rows = [['Data', 'Descricao', 'Categoria', 'Tipo', 'Valor']];
    (lancamentos || []).forEach((l) => {
      rows.push([l.data_movimento, `"${l.descricao}"`, l.categoria, l.tipo, Number(l.valor).toFixed(2)]);
    });
    const csv = rows.map((r) => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'balancete_tuptapp.csv';
    a.click();
  };

  document.getElementById('btn-export-pdf').onclick = () => {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text('Balancete Financeiro — TUPTAPP', 14, 18);
    doc.setFontSize(10);
    doc.text(`Gerado em: ${new Date().toLocaleDateString('pt-BR')}`, 14, 25);

    const body = (lancamentos || []).map((l) => [
      l.data_movimento,
      l.descricao,
      l.categoria,
      l.tipo.toUpperCase(),
      `R$ ${Number(l.valor).toFixed(2)}`
    ]);

    doc.autoTable({
      startY: 32,
      head: [['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor']],
      body
    });

    doc.save('balancete_tuptapp.pdf');
    showToast('Balancete PDF exportado!');
  };
}
