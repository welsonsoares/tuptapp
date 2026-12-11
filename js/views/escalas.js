import { supabase, showToast } from '../supabase.js';

export async function renderEscalas(container, state) {
  const [{ data: escalas = [] }, { data: diario = [] }] = await Promise.all([
    supabase.from('escalas_limpeza').select('*, membros(nome)').order('data_escala', { ascending: true }),
    supabase.from('diario_espiritual').select('*').eq('membro_id', state.profile?.id).order('created_at', { ascending: false })
  ]);

  container.innerHTML = `
    <div class="card">
      <h2>Escala de Limpeza e Voluntários</h2>
      <table>
        <thead><tr><th>Data</th><th>Atividade</th><th>Responsável</th></tr></thead>
        <tbody>
          ${(escalas || []).map((e) => `
            <tr><td>${e.data_escala}</td><td>${e.atividade}</td><td>${e.membros?.nome || 'A definir'}</td></tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2>Meu Diário Espiritual</h2>
      <form id="form-diario" style="display:flex;flex-direction:column;gap:0.6rem;margin-top:0.6rem;">
        <textarea id="diario-texto" rows="3" placeholder="Registre suas anotações, firmezas ou orientações..." required></textarea>
        <button type="submit" class="btn" style="align-self:flex-start;">Salvar Anotação</button>
      </form>
      <div style="margin-top:1rem;">
        ${(diario || []).map((d) => `
          <div style="padding:0.75rem;border-bottom:1px solid var(--border);">
            <small style="color:var(--muted);">${new Date(d.created_at).toLocaleString('pt-BR')}</small>
            <p>${d.conteudo}</p>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  document.getElementById('form-diario').onsubmit = async (e) => {
    e.preventDefault();
    const conteudo = document.getElementById('diario-texto').value.trim();
    const { error } = await supabase.from('diario_espiritual').insert([{
      membro_id: state.profile.id,
      conteudo
    }]);
    if (error) return showToast('Erro ao salvar diário: ' + error.message);
    showToast('Registro salvo!');
    renderEscalas(container, state);
  };
}
