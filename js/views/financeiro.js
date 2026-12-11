import { supabase, showToast } from '../supabase.js';

export async function renderFinanceiro(container, state) {
  const isAdmin = ['admin', 'tesoureiro'].includes(state.profile?.role);

  let query = supabase
    .from('pagamentos')
    .select('*, membros(nome)')
    .order('created_at', { ascending: false });

  if (!isAdmin && state.profile?.id) {
    query = query.eq('membro_id', state.profile.id);
  }

  const { data: pagamentos = [], error } = await query;
  if (error) showToast('Erro ao carregar fila financeira: ' + error.message);

  container.innerHTML = `
    <div class="card">
      <h2>Enviar Comprovante Pix / Mensalidade</h2>
      <form id="form-pix" class="form-grid">
        <label>Categoria
          <select id="pix-cat">
            <option value="mensalidade">Mensalidade</option>
            <option value="fundo_terreno">Fundo Terreno</option>
            <option value="doacao_gira">Doação / Gira</option>
          </select>
        </label>
        <label>Competência (Mês/Ano) <input type="month" id="pix-comp" required /></label>
        <label>Valor (R$) <input type="number" step="0.01" id="pix-valor" required /></label>
        <label>ID / Código E2E Pix <input type="text" id="pix-e2e" placeholder="E000000002026..." required /></label>
        <label>Arquivo Comprovante (PDF/Imagem) <input type="file" id="pix-file" accept=".pdf,image/*" required /></label>
        <div style="grid-column:1/-1;">
          <button type="submit" class="btn">Registrar Pagamento</button>
        </div>
      </form>
    </div>

    <div class="card">
      <h2>${isAdmin ? 'Fila Administrativa de Validação de Comprovantes Pix' : 'Meus Comprovantes Enviados'}</h2>
      <table>
        <thead>
          <tr>
            <th>Membro</th>
            <th>Categoria</th>
            <th>Competência</th>
            <th>Valor</th>
            <th>Código Pix</th>
            <th>Comprovante</th>
            <th>Status</th>
            ${isAdmin ? '<th>Validação</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${(pagamentos || []).map((p) => `
            <tr>
              <td>${p.membros?.nome || state.profile?.nome || 'Membro'}</td>
              <td>${p.categoria}</td>
              <td>${p.competencia}</td>
              <td>R$ ${Number(p.valor).toFixed(2)}</td>
              <td><small>${p.codigo_pix || '—'}</small></td>
              <td>${p.comprovante_path ? `<button class="btn btn-outline btn-ver-comp" data-path="${p.comprovante_path}">Abrir</button>` : '—'}</td>
              <td><span class="badge badge-${p.status === 'aprovado' ? 'approved' : p.status === 'rejeitado' ? 'rejected' : 'pending'}">${p.status}</span></td>
              ${isAdmin ? `
                <td>
                  ${p.status === 'pendente' ? `
                    <button class="btn btn-accent btn-val-pix" data-id="${p.id}" data-status="aprovado">Validar</button>
                    <button class="btn btn-danger btn-val-pix" data-id="${p.id}" data-status="rejeitado">Rejeitar</button>
                  ` : 'Concluído'}
                </td>
              ` : ''}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById('form-pix').onsubmit = async (e) => {
    e.preventDefault();
    const file = document.getElementById('pix-file').files[0];
    const ext = file.name.split('.').pop();
    const filePath = `${state.user.id}/${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('comprovantes-pix')
      .upload(filePath, file);

    if (uploadErr) return showToast('Falha no upload do comprovante: ' + uploadErr.message);

    const { error: dbErr } = await supabase.from('pagamentos').insert([{
      membro_id: state.profile.id,
      categoria: document.getElementById('pix-cat').value,
      competencia: document.getElementById('pix-comp').value,
      valor: Number(document.getElementById('pix-valor').value),
      codigo_pix: document.getElementById('pix-e2e').value.trim(),
      comprovante_path: filePath,
      status: 'pendente'
    }]);

    if (dbErr) return showToast('Erro ao salvar lançamento: ' + dbErr.message);

    showToast('Comprovante enviado para validação!');
    renderFinanceiro(container, state);
  };

  container.querySelectorAll('.btn-ver-comp').forEach((btn) => {
    btn.onclick = async () => {
      const { data, error: signErr } = await supabase.storage
        .from('comprovantes-pix')
        .createSignedUrl(btn.dataset.path, 120);
      if (signErr) return showToast('Erro ao gerar link assinado: ' + signErr.message);
      window.open(data.signedUrl, '_blank');
    };
  });

  container.querySelectorAll('.btn-val-pix').forEach((btn) => {
    btn.onclick = async () => {
      const { error: updErr } = await supabase
        .from('pagamentos')
        .update({ status: btn.dataset.status, validado_por: state.user.id, validado_em: new Date().toISOString() })
        .eq('id', btn.dataset.id);

      if (updErr) return showToast('Erro ao atualizar status: ' + updErr.message);
      showToast(`Comprovante marcado como ${btn.dataset.status}.`);
      renderFinanceiro(container, state);
    };
  });
}
