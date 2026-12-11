import { SupabaseService } from '../services/supabase.service.js';

export class FeeDetailsView {
  constructor(container, currentUser) {
    this.container = container;
    this.currentUser = currentUser;
    this.mensalidades = [];
    this.filtroStatus = 'em_analise'; // Foca na fila pendente por padrão
  }

  async render() {
    this.container.innerHTML = `<div class="loading">Carregando fila de comprovantes...</div>`;
    await this.carregarDados();
  }

  async carregarDados() {
    try {
      const isAdmin = this.currentUser?.role === 'admin' || this.currentUser?.is_admin === true;
      this.mensalidades = await SupabaseService.getMensalidades({
        isAdmin,
        userId: this.currentUser?.id
      });
      this.renderLista();
    } catch (err) {
      this.container.innerHTML = `<div class="alert alert-danger">Erro ao carregar mensalidades: ${err.message}</div>`;
    }
  }

  getItensFiltrados() {
    if (this.filtroStatus === 'todos') return this.mensalidades;
    if (this.filtroStatus === 'em_analise') {
      return this.mensalidades.filter(
        (m) => m.status === 'em_analise' || m.status === 'aguardando_validacao'
      );
    }
    return this.mensalidades.filter((m) => m.status === this.filtroStatus);
  }

  renderLista() {
    const itens = this.getItensFiltrados();
    const totalFila = this.mensalidades.filter(
      (m) => m.status === 'em_analise' || m.status === 'aguardando_validacao'
    ).length;

    this.container.innerHTML = `
      <section class="fee-details-admin">
        <div class="toolbar">
          <h3>Validação de Comprovantes Pix</h3>
          <div class="filters">
            <button data-filter="em_analise" class="btn-filter ${this.filtroStatus === 'em_analise' ? 'active' : ''}">
              Aguardando Validação (${totalFila})
            </button>
            <button data-filter="pago" class="btn-filter ${this.filtroStatus === 'pago' ? 'active' : ''}">
              Aprovados
            </button>
            <button data-filter="rejeitado" class="btn-filter ${this.filtroStatus === 'rejeitado' ? 'active' : ''}">
              Rejeitados
            </button>
            <button data-filter="todos" class="btn-filter ${this.filtroStatus === 'todos' ? 'active' : ''}">
              Todos (${this.mensalidades.length})
            </button>
          </div>
        </div>

        ${itens.length === 0 ? `<p class="empty-state">Nenhum registro encontrado para este filtro.</p>` : `
          <div class="table-responsive">
            <table class="table-mensalidades">
              <thead>
                <tr>
                  <th>Médium</th>
                  <th>Referência</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th>Comprovante</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                ${itens.map((item) => this.renderLinha(item)).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    `;

    this.bindEvents();
  }

  renderLinha(item) {
    const nomeMedium = item.membro?.nome_completo || item.membro?.nome_religioso || 'Médium não identificado';
    const valorFormatado = (Number(item.valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const aguardando = item.status === 'em_analise' || item.status === 'aguardando_validacao';

    return `
      <tr data-id="${item.id}">
        <td>
          <strong>${nomeMedium}</strong>
          ${item.membro?.barco ? `<br><small>Barco: ${item.membro.barco}</small>` : ''}
        </td>
        <td>${item.mes_referencia || '-'}</td>
        <td>${valorFormatado}</td>
        <td><span class="status-badge status-${item.status}">${item.status.replace('_', ' ')}</span></td>
        <td>
          ${item.comprovante_path
        ? `<button class="btn-ver-comprovante" data-path="${item.comprovante_path}">Ver Anexo</button>`
        : `<span class="text-muted">Sem anexo</span>`
      }
        </td>
        <td class="actions-cell">
          ${aguardando ? `
            <button class="btn-aprovar" data-id="${item.id}">Aprovar</button>
            <button class="btn-rejeitar" data-id="${item.id}">Rejeitar</button>
          ` : `
            <small class="text-muted">${item.observacao_admin || 'Processado'}</small>
          `}
        </td>
      </tr>
    `;
  }

  bindEvents() {
    // Troca de abas de filtro
    this.container.querySelectorAll('.btn-filter').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        this.filtroStatus = e.currentTarget.dataset.filter;
        this.renderLista();
      });
    });

    // Abrir comprovante via Signed URL
    this.container.querySelectorAll('.btn-ver-comprovante').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const path = e.currentTarget.dataset.path;
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'Abrindo...';

        const url = await SupabaseService.getComprovanteSignedUrl(path);
        e.currentTarget.disabled = false;
        e.currentTarget.textContent = 'Ver Anexo';

        if (url) {
          window.open(url, '_blank', 'noopener,noreferrer');
        } else {
          alert('Não foi possível gerar o link do comprovante. Verifique a policy do bucket.');
        }
      });
    });

    // Aprovar comprovante
    this.container.querySelectorAll('.btn-aprovar').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        if (!confirm('Confirmar aprovação deste pagamento?')) return;

        await this.processarValidacao(id, 'pago', 'Comprovante validado pelo administrador.');
      });
    });

    // Rejeitar comprovante
    this.container.querySelectorAll('.btn-rejeitar').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const id = e.currentTarget.dataset.id;
        const motivo = prompt('Informe o motivo da rejeição (será visível para o médium):');
        if (motivo === null) return; // Cancelou

        await this.processarValidacao(id, 'rejeitado', motivo || 'Comprovante ilegível ou inválido.');
      });
    });
  }

  async processarValidacao(mensalidadeId, novoStatus, observacao) {
    try {
      await SupabaseService.validarComprovante(
        mensalidadeId,
        novoStatus,
        this.currentUser?.id,
        observacao
      );

      // Atualiza estado local e re-renderiza
      await this.carregarDados();

      // Notifica o AdminDashboardView para recalcular os KPIs em tempo real
      window.dispatchEvent(new CustomEvent('mensalidade:atualizada'));
    } catch (err) {
      alert(`Erro ao processar validação: ${err.message}`);
    }
  }
}