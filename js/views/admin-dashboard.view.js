import { SupabaseService } from '../services/supabase.service.js';

export class AdminDashboardView {
  constructor(container, currentUser) {
    this.container = container;
    this.currentUser = currentUser;
  }

  async render() {
    this.container.innerHTML = `<div class="loading">Carregando indicadores reais...</div>`;

    try {
      const [mensalidades, totalMembrosAtivos] = await Promise.all([
        SupabaseService.getMensalidades({ isAdmin: true }),
        SupabaseService.getMembrosAtivosCount()
      ]);

      const kpis = this.calcularKPIs(mensalidades, totalMembrosAtivos);
      this.renderHTML(kpis, mensalidades);
    } catch (err) {
      this.container.innerHTML = `
        <div class="alert alert-danger">
          Falha ao carregar KPIs do Dashboard: ${err.message}
        </div>
      `;
    }
  }

  calcularKPIs(mensalidades, totalMembrosAtivos) {
    const hoje = new Date();
    const mesAtualPrefix = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;

    let receitaMesConfirmada = 0;
    let receitaTotalConfirmada = 0;
    let pendentesValidacao = 0;
    let valorPendenteValidacao = 0;
    let atrasadosOuEmAberto = 0;

    mensalidades.forEach((item) => {
      const valor = Number(item.valor) || 0;
      const isMesAtual = (item.mes_referencia || '').startsWith(mesAtualPrefix);

      if (item.status === 'pago' || item.status === 'aprovado') {
        receitaTotalConfirmada += valor;
        if (isMesAtual) {
          receitaMesConfirmada += valor;
        }
      } else if (item.status === 'em_analise' || item.status === 'aguardando_validacao') {
        pendentesValidacao += 1;
        valorPendenteValidacao += valor;
      } else if (item.status === 'pendente' || item.status === 'atrasado' || item.status === 'rejeitado') {
        atrasadosOuEmAberto += 1;
      }
    });

    const taxaAdimplencia = mensalidades.length > 0
      ? Math.round(((mensalidades.length - atrasadosOuEmAberto - pendentesValidacao) / mensalidades.length) * 100)
      : 100;

    return {
      totalMembrosAtivos,
      receitaMesConfirmada,
      receitaTotalConfirmada,
      pendentesValidacao,
      valorPendenteValidacao,
      atrasadosOuEmAberto,
      taxaAdimplencia: Math.max(0, taxaAdimplencia)
    };
  }

  formatarMoeda(valor) {
    return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  renderHTML(kpis) {
    this.container.innerHTML = `
      <section class="admin-dashboard">
        <header class="dashboard-header">
          <h2>Painel Administrativo — Visão Geral</h2>
          <span class="badge">Dados em Tempo Real</span>
        </header>

        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-title">Arrecadação Confirmada (Mês)</span>
            <strong class="kpi-value text-success">${this.formatarMoeda(kpis.receitaMesConfirmada)}</strong>
            <small class="kpi-sub">Total acumulado: ${this.formatarMoeda(kpis.receitaTotalConfirmada)}</small>
          </div>

          <div class="kpi-card ${kpis.pendentesValidacao > 0 ? 'kpi-highlight-warning' : ''}">
            <span class="kpi-title">Comprovantes na Fila</span>
            <strong class="kpi-value text-warning">${kpis.pendentesValidacao}</strong>
            <small class="kpi-sub">Valor em análise: ${this.formatarMoeda(kpis.valorPendenteValidacao)}</small>
          </div>

          <div class="kpi-card">
            <span class="kpi-title">Médiuns Ativos</span>
            <strong class="kpi-value">${kpis.totalMembrosAtivos}</strong>
            <small class="kpi-sub">Adimplência geral: ${kpis.taxaAdimplencia}%</small>
          </div>

          <div class="kpi-card">
            <span class="kpi-title">Pendências / Rejeitados</span>
            <strong class="kpi-value text-danger">${kpis.atrasadosOuEmAberto}</strong>
            <small class="kpi-sub">Lançamentos sem baixa</small>
          </div>
        </div>
      </section>
    `;
  }
}