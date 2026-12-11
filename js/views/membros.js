import { supabase, showToast } from '../supabase.js';

export async function renderMembros(container) {
  const [{ data: fila = [] }, { data: membros = [] }] = await Promise.all([
    supabase.from('visitantes_fila').select('*').order('created_at', { ascending: false }),
    supabase.from('membros').select('*').order('nome', { ascending: true })
  ]);

  container.innerHTML = `
    <div class="card">
      <h2>Fila de Visitantes & Candidatos ao Barco</h2>
      <table>
        <thead>
          <tr><th>Nome</th><th>Contato</th><th>Interesse</th><th>Status</th><th>Ações</th></tr>
        </thead>
        <tbody>
          ${(fila || []).map((v) => `
            <tr>
              <td>${v.nome}</td>
              <td>${v.email}<br><small>${v.telefone}</small></td>
              <td>${v.tipo_interesse}</td>
              <td><span class="badge ${v.status === 'aprovado' ? 'badge-approved' : 'badge-pending'}">${v.status}</span></td>
              <td>
                ${v.status === 'aguardando' ? `
                  <button class="btn btn-accent btn-aprovar-vis" data-id="${v.id}">Aprovar & Promover a Membro</button>
                ` : '—'}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2>Membros Ativos da Casa</h2>
      <table>
        <thead>
          <tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Barco / Turma</th><th>Status</th></tr>
        </thead>
        <tbody>
          ${(membros || []).map((m) => `
            <tr>
              <td>${m.nome}</td>
              <td>${m.email}</td>
              <td>${m.role}</td>
              <td>${m.barco || 'Geral'}</td>
              <td><span class="badge badge-approved">${m.status}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('.btn-aprovar-vis').forEach((btn) => {
    btn.onclick = async () => {
      const vis = fila.find((item) => item.id === btn.dataset.id);
      if (!vis) return;

      const { error: errInsert } = await supabase.from('membros').insert([{
        nome: vis.nome,
        email: vis.email,
        telefone: vis.telefone,
        role: 'membro',
        barco: vis.tipo_interesse === 'barco_desenvolvimento' ? 'Barco Atual' : 'Assistência',
        status: 'ativo'
      }]);

      if (errInsert) return showToast('Erro ao promover membro: ' + errInsert.message);

      await supabase.from('visitantes_fila').update({ status: 'aprovado' }).eq('id', vis.id);
      showToast(`${vis.nome} aprovado e promovido a membro!`);
      renderMembros(container);
    };
  });
}
