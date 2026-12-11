import { supabase, showToast } from '../supabase.js';

export async function renderVisitantes(container) {
  container.innerHTML = `
    <div class="card">
      <h2>Cadastro Público de Visitante / Ingresso no Barco</h2>
      <p style="color:var(--muted);font-size:0.9rem;">
        Preencha seus dados para ingressar na fila de acolhimento. Após aprovação da direção, seu perfil de membro será ativado.
      </p>
      <form id="form-visitante" class="form-grid">
        <label>Nome Completo <input type="text" id="vis-nome" required /></label>
        <label>E-mail <input type="email" id="vis-email" required /></label>
        <label>WhatsApp <input type="tel" id="vis-tel" placeholder="(61) 99999-9999" required /></label>
        <label>Data de Nascimento <input type="date" id="vis-nasc" required /></label>
        <label>Tipo de Interesse
          <select id="vis-tipo">
            <option value="consulente">Consulente / Assistência</option>
            <option value="barco_desenvolvimento">Ingresso no Barco (Desenvolvimento)</option>
          </select>
        </label>
        <label>Observações / Indicação <input type="text" id="vis-obs" /></label>
        <div style="grid-column:1/-1;">
          <button type="submit" class="btn">Enviar Cadastro para Fila</button>
        </div>
      </form>
    </div>
  `;

  document.getElementById('form-visitante').onsubmit = async (e) => {
    e.preventDefault();
    const payload = {
      nome: document.getElementById('vis-nome').value.trim(),
      email: document.getElementById('vis-email').value.trim(),
      telefone: document.getElementById('vis-tel').value.trim(),
      data_nascimento: document.getElementById('vis-nasc').value,
      tipo_interesse: document.getElementById('vis-tipo').value,
      observacoes: document.getElementById('vis-obs').value.trim(),
      status: 'aguardando'
    };

    // RLS garante INSERT público apenas na fila sem exposição de SELECT anônimo
    const { error } = await supabase.from('visitantes_fila').insert([payload]);
    if (error) return showToast('Erro ao registrar cadastro: ' + error.message);

    e.target.reset();
    showToast('Cadastro enviado com sucesso para a fila de acolhimento!');
  };
}
