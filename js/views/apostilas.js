import { supabase, showToast } from '../supabase.js';

export async function renderApostilas(container, state) {
  // Lista apenas apostilas liberadas para o usuário (RLS na tabela apostilas_liberacoes)
  const { data: liberacoes = [] } = await supabase
    .from('apostilas_liberacoes')
    .select('*, apostilas(*)')
    .eq('membro_id', state.profile?.id);

  container.innerHTML = `
    <div class="card">
      <h2>Biblioteca & Apostilas Protegidas</h2>
      <p style="color:var(--muted);font-size:0.9rem;">
        Acesso individualizado mediante assinatura digital do Termo de Confidencialidade. Links expiram em 60 segundos.
      </p>
      <table>
        <thead>
          <tr><th>Título</th><th>Nível / Grau</th><th>Termo Assinado</th><th>Acesso</th></tr>
        </thead>
        <tbody>
          ${(liberacoes || []).map((lib) => `
            <tr>
              <td>${lib.apostilas?.titulo || 'Apostila'}</td>
              <td>${lib.apostilas?.nivel || 'Geral'}</td>
              <td>${lib.termo_assinado_em ? `Assinado em ${new Date(lib.termo_assinado_em).toLocaleDateString('pt-BR')}` : 'Pendente'}</td>
              <td>
                ${lib.termo_assinado_em
                  ? `<button class="btn btn-abrir-apostila" data-path="${lib.apostilas?.storage_path}" data-title="${lib.apostilas?.titulo}">Abrir Leitura Protegida</button>`
                  : `<button class="btn btn-accent btn-assinar-termo" data-id="${lib.id}">Assinar Termo & Liberar</button>`
                }
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    <div id="leitor-apostila-box"></div>
  `;

  container.querySelectorAll('.btn-assinar-termo').forEach((btn) => {
    btn.onclick = async () => {
      const aceite = confirm('Declaro compromisso de confidencialidade e não redistribuição deste material interno. Confirmar assinatura digital?');
      if (!aceite) return;

      const { error } = await supabase
        .from('apostilas_liberacoes')
        .update({
          termo_assinado_em: new Date().toISOString(),
          assinatura_hash: `${state.user.id}-${Date.now()}`
        })
        .eq('id', btn.dataset.id);

      if (error) return showToast('Erro ao registrar assinatura: ' + error.message);
      showToast('Termo assinado digitalmente!');
      renderApostilas(container, state);
    };
  });

  container.querySelectorAll('.btn-abrir-apostila').forEach((btn) => {
    btn.onclick = async () => {
      const { data, error } = await supabase.storage
        .from('apostilas-pdf')
        .createSignedUrl(btn.dataset.path, 60);

      if (error) return showToast('Acesso negado pela policy do bucket: ' + error.message);

      const box = document.getElementById('leitor-apostila-box');
      box.innerHTML = `
        <div class="card">
          <h3>${btn.dataset.title}</h3>
          <div class="watermark-box" style="height:620px;margin-top:0.8rem;">
            <div class="watermark-overlay">${state.profile?.nome} • ${state.user.email}</div>
            <iframe src="${data.signedUrl}#toolbar=0" width="100%" height="100%" style="border:none;"></iframe>
          </div>
        </div>
      `;
    };
  });
}
