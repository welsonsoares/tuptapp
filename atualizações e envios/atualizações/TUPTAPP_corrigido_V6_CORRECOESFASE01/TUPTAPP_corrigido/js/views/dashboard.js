import { supabase } from '../supabase.js';

export async function renderDashboard(container, state) {
  const isAdmin = ['admin', 'tesoureiro'].includes(state.profile?.role);

  // Correção Item 3: Admin/Tesoureiro carrega pagamentos de todos os médiuns para KPIs reais
  let pagQuery = supabase.from('pagamentos').select('*');
  if (!isAdmin && state.profile?.id) {
    pagQuery = pagQuery.eq('membro_id', state.profile.id);
  }

  const [{ data: pagamentos = [] }, { data: membros = [] }, { data: visitantes = [] }] = await Promise.all([
    pagQuery,
    isAdmin ? supabase.from('membros').select('id, status') : Promise.resolve({ data: [] }),
    isAdmin ? supabase.from('visitantes_fila').select('id, status') : Promise.resolve({ data: [] })
  ]);

  const aprovados = (pagamentos || []).filter((p) => p.status === 'aprovado');
  const pendentes = (pagamentos || []).filter((p) => p.status === 'pendente');
  const totalArrecadado = aprovados.reduce((acc, item) => acc + Number(item.valor || 0), 0);
  const totalFundoTerreno = aprovados
    .filter((p) => p.categoria === 'fundo_terreno')
    .reduce((acc, item) => acc + Number(item.valor || 0), 0);

  container.innerHTML = `
    <div class="grid-kpis">
      <div class="card">
        <div class="kpi-title">${isAdmin ? 'Arrecadação Validada (Geral)' : 'Minhas Contribuições Validadas'}</div>
        <div class="kpi-value">R$ ${totalArrecadado.toFixed(2)}</div>
      </div>
      <div class="card">
        <div class="kpi-title">Fundo Terreno Acumulado</div>
        <div class="kpi-value" style="color:var(--accent);">R$ ${totalFundoTerreno.toFixed(2)}</div>
      </div>
      <div class="card">
        <div class="kpi-title">Comprovantes Pix Pendentes</div>
        <div class="kpi-value" style="color:var(--warning);">${pendentes.length}</div>
      </div>
      ${isAdmin ? `
      <div class="card">
        <div class="kpi-title">Membros Ativos / Fila Visitantes</div>
        <div class="kpi-value">${(membros || []).filter(m => m.status === 'ativo').length} / ${(visitantes || []).filter(v => v.status === 'aguardando').length}</div>
      </div>` : ''}
    </div>

    <div class="card">
      <h3>Resumo Operacional</h3>
      <p style="color:var(--muted);margin-top:0.4rem;">
        Todos os indicadores refletem exclusivamente lançamentos validados pela tesouraria no Supabase.
      </p>
    </div>
  `;
}
