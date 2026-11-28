import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, formatDateBR } from '../utils/format.js';
import { store } from '../store.js';
import { router } from '../router.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from '../components/shell.js';
import { openSignatureModal, TERMOS_CATALOG } from '../components/signature-pad.js';

const OBRIGACAO_LABELS = {
  buzios: 'Jogo de Búzios',
  anjo_guarda: 'Firmeza de Anjo da Guarda',
  batismo: 'Batismo na Umbanda',
  coroacao: 'Coroação',
  outro: 'Outra Obrigação'
};

let direcaoFilter = 'todos';

export function renderComunicadosView() {
  const isActive = store.isActiveUser();
  const isAdmin = store.state.user?.perfil === 'admin';
  const visibleComunicados = store.state.comunicados.filter(
    (c) => (c.visibilidade || 'mediuns') === 'publico' || isActive
  );

  return `
    <div class="page-pad">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
        <h1 class="screen-heading" style="margin:0">
          <span style="color:var(--brand-brown);display:inline-flex">${icons.megaphone}</span>
          <span>Comunicados</span>
        </h1>
        ${isAdmin ? `<button type="button" class="btn-primary" id="btn-new-comunicado" style="width:auto;min-height:38px;padding:8px 14px;font-size:0.82rem">${icons.plus} Novo Comunicado</button>` : ''}
      </div>
      ${
        !isActive
          ? `<div class="card-soft" style="font-size:0.84rem;color:var(--danger)">Cadastro inativo: comunicados internos da corrente estão ocultos.</div>`
          : ''
      }
      <div class="responsive-cards-grid">
        ${
          visibleComunicados.length > 0
            ? visibleComunicados
                .map(
                  (c) => `
          <div class="card notice-preview">
            <img src="${escapeHtml(c.imagem || './assets/gira-cafe.svg')}" alt="${escapeHtml(c.titulo)}" class="notice-thumb" />
            <div class="notice-content">
              <h3>${escapeHtml(c.titulo)}</h3>
              <p>${escapeHtml(c.resumo)}</p>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;flex-wrap:wrap">
                <span style="font-size:0.74rem;color:var(--text-muted)">Publicado em ${formatDateBR(c.data)} · ${(c.visibilidade || 'mediuns') === 'publico' ? 'Público' : 'Interno'}</span>
                <button type="button" class="btn-link" data-share-wa="${escapeHtml(c.id)}" style="font-size:0.78rem">Compartilhar no WhatsApp</button>
              </div>
            </div>
          </div>
        `
                )
                .join('')
            : `<div class="empty-state-box">Nenhum comunicado disponível.</div>`
        }
      </div>
    </div>
  `;
}

export function renderProfileView() {
  const user = store.state.user;
  const isActive = store.isActiveUser();
  const myObrigacoes = isActive
    ? store.state.obrigacoes.filter((o) => o.medium_id === user?.uid)
    : [];
  const myTermos = isActive
    ? store.state.termosAssinados.filter((t) => t.profile_id === user?.uid)
    : [];

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.user}</span>
        <span>Meu Perfil</span>
      </h1>

      <div class="two-col-desktop">
        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card" style="display:flex;flex-direction:column;gap:10px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
              <div style="display:flex;align-items:center;gap:12px">
                <span class="avatar-circle" style="width:52px;height:52px;font-size:1.2rem">${escapeHtml((user?.nome || 'M').charAt(0))}</span>
                <div>
                  <strong style="font-size:1.05rem">${escapeHtml(user?.nome || 'Médium')}</strong>
                  <div style="font-size:0.84rem;color:var(--text-secondary)">${escapeHtml(user?.funcaoCasa || 'Médium de Corrente')}</div>
                </div>
              </div>
              <span class="badge ${isActive ? 'badge--pago' : 'badge--inativo'}">
                ${isActive ? 'Ativo' : 'Inativo'}
              </span>
            </div>

            <div class="card-soft" style="font-size:0.86rem;display:flex;flex-direction:column;gap:4px">
              <div><strong>E-mail:</strong> ${escapeHtml(user?.email || '—')}</div>
              <div><strong>Perfil:</strong> ${user?.perfil === 'admin' ? 'Administração / Direção' : escapeHtml(user?.role || 'Médium')}</div>
              ${
                user?.orixas_guias?.frente || user?.orixas_guias?.guiaChefe
                  ? `<div><strong>Orixás / Guia:</strong> ${escapeHtml(user.orixas_guias.frente || '—')} ${user.orixas_guias.guiaChefe ? `· ${escapeHtml(user.orixas_guias.guiaChefe)}` : ''}</div>`
                  : ''
              }
            </div>
          </div>

          <div class="card" style="display:flex;flex-direction:column;gap:10px">
            <h2 class="section-title">
              <span class="section-title-left">${icons.pen} Meu Diário Espiritual</span>
            </h2>
            <p style="margin:0;font-size:0.8rem;color:var(--text-secondary)">
              Espaço privado para anotações pessoais das suas entidades em desenvolvimento, firmezas e orientações recebidas.
            </p>
            ${
              isActive
                ? `
              <form id="diario-espiritual-form" class="login-form">
                <div class="input-box input-box--textarea">
                  <textarea id="diario-espiritual-input" placeholder="Registre aqui pontos riscados, conselhos dos guias, ervas indicadas ou percepções de desenvolvimento...">${escapeHtml(user?.diario_espiritual || '')}</textarea>
                </div>
                <button type="submit" class="btn-primary btn-primary--centered" id="btn-save-diario">Salvar Diário Espiritual</button>
              </form>
            `
                : `<div class="empty-state-box">Diário indisponível enquanto o cadastro estiver inativo.</div>`
            }
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card" style="display:flex;flex-direction:column;gap:10px">
            <h2 class="section-title">
              <span class="section-title-left">${icons.sparkles} Minhas Obrigações Espirituais</span>
            </h2>
            ${
              !isActive
                ? `<div class="empty-state-box">Consulta bloqueada enquanto o cadastro estiver inativo. Histórico preservado no banco.</div>`
                : myObrigacoes.length > 0
                ? `<div class="list-stack">
                    ${myObrigacoes
                      .map(
                        (o) => `
                      <div class="card-soft">
                        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                          <strong>${escapeHtml(OBRIGACAO_LABELS[o.tipo] || o.tipo)}</strong>
                          <span class="badge badge--info">${formatDateBR(o.data_realizacao)}</span>
                        </div>
                        ${o.observacoes ? `<p style="margin:6px 0 0;font-size:0.82rem;color:var(--text-secondary)">${escapeHtml(o.observacoes)}</p>` : ''}
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
                : `<div class="empty-state-box">Nenhuma obrigação registrada ainda pela Direção.</div>`
            }
          </div>

          <div class="card" style="display:flex;flex-direction:column;gap:10px">
            <h2 class="section-title">
              <span class="section-title-left">${icons.shield} Termos de Aceite &amp; Assinaturas</span>
            </h2>
            ${
              !isActive
                ? `<div class="empty-state-box">Disponível apenas para cadastros ativos.</div>`
                : `
              <div class="list-stack">
                ${Object.entries(TERMOS_CATALOG)
                  .map(([key, info]) => {
                    const signed = myTermos.find((t) => t.tipo_termo === key);
                    return `
                    <div class="row-item" style="flex-wrap:wrap">
                      <div>
                        <div style="font-weight:800;font-size:0.88rem">${escapeHtml(info.titulo)}</div>
                        <div style="font-size:0.76rem;color:var(--text-secondary)">
                          ${signed ? `Assinado em ${formatDateBR(signed.assinado_em)}` : 'Pendente de assinatura digital'}
                        </div>
                      </div>
                      ${
                        signed
                          ? `<span class="badge badge--pago">${icons.check} Assinado</span>`
                          : `<button type="button" class="btn-chip btn-chip--primary" data-sign-term="${key}">Assinar Agora</button>`
                      }
                    </div>
                  `;
                  })
                  .join('')}
              </div>
            `
            }
          </div>
        </div>
      </div>

      <button type="button" class="btn-secondary" data-action="logout">Sair da conta</button>
    </div>
  `;
}

export function renderDirecaoView() {
  const user = store.state.user;
  const isAdmin = user?.perfil === 'admin';
  const isActive = store.isActiveUser();

  if (!isActive && !isAdmin) {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Canal Bloqueado — Cadastro Inativo</strong>
          <p style="margin:8px 0 0">O canal interno com a Direção está disponível apenas para integrantes ativos.</p>
        </div>
      </div>
    `;
  }

  const msgs = store.state.mensagensDirecao.filter((m) => {
    if (!isAdmin && m.remetente_id !== user?.uid) return false;
    if (direcaoFilter !== 'todos' && m.tipo !== direcaoFilter) return false;
    return true;
  });

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.message}</span>
        <span>Canal Privado com a Direção</span>
      </h1>

      <div class="card-soft" style="font-size:0.82rem;color:var(--text-secondary)">
        Canal confidencial diretamente com o Pai de Santo / Direção do TUPTA. As mensagens não são públicas.
      </div>

      <div class="two-col-desktop">
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <h2 class="section-title">
            <span class="section-title-left">${icons.pen} Nova Mensagem ou Feedback</span>
          </h2>
          <form id="direcao-msg-form" class="login-form">
            <div class="input-group">
              <label class="input-label" for="dir-tipo">Destinatário / Tipo</label>
              <div class="input-box">
                <select id="dir-tipo">
                  <option value="duvida_pai">Falar com a Direção (Dúvida / Orientação ao Pai de Santo)</option>
                  <option value="feedback_app">Enviar Feedback / Sugestão sobre o App</option>
                </select>
              </div>
            </div>

            <div class="input-group">
              <label class="input-label" for="dir-assunto">Assunto</label>
              <div class="input-box">
                <input id="dir-assunto" type="text" placeholder="Ex.: Dúvida sobre preceito ou sugestão de melhoria" required />
              </div>
            </div>

            <div class="input-group">
              <label class="input-label" for="dir-mensagem">Mensagem privada</label>
              <div class="input-box input-box--textarea">
                <textarea id="dir-mensagem" placeholder="Escreva sua mensagem para a Direção..." required></textarea>
              </div>
            </div>

            <button type="submit" class="btn-primary btn-primary--centered">Enviar Mensagem Privada</button>
          </form>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <div class="filter-tabs">
            <button type="button" class="filter-tab ${direcaoFilter === 'todos' ? 'is-active' : ''}" data-dir-filter="todos">Todas</button>
            <button type="button" class="filter-tab ${direcaoFilter === 'duvida_pai' ? 'is-active' : ''}" data-dir-filter="duvida_pai">Direção</button>
            <button type="button" class="filter-tab ${direcaoFilter === 'feedback_app' ? 'is-active' : ''}" data-dir-filter="feedback_app">Feedback App</button>
          </div>

          <div class="list-stack">
            ${
              msgs.length > 0
                ? msgs
                    .map(
                      (m) => `
                <div class="message-thread-card">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <strong style="font-size:0.94rem">${escapeHtml(m.assunto)}</strong>
                    <span class="badge ${m.tipo === 'feedback_app' ? 'badge--info' : 'badge--pendente'}">
                      ${m.tipo === 'feedback_app' ? 'Feedback App' : 'Direção'}
                    </span>
                  </div>
                  <div style="font-size:0.76rem;color:var(--text-muted)">
                    ${isAdmin ? `De: ${escapeHtml(m.remetente_nome || 'Médium')} · ` : ''}${formatDateBR(m.created_at)}
                  </div>
                  <p style="margin:0;font-size:0.86rem;line-height:1.45;color:var(--text-primary)">${escapeHtml(m.mensagem)}</p>
                  ${
                    m.resposta_direcao
                      ? `<div class="message-reply-box">
                          <strong>Resposta da Direção:</strong> ${escapeHtml(m.resposta_direcao)}
                        </div>`
                      : isAdmin
                      ? `<div>
                          <button type="button" class="btn-chip btn-chip--primary" data-reply-msg="${escapeHtml(m.id)}">Responder</button>
                        </div>`
                      : `<div style="font-size:0.78rem;color:var(--text-muted)">Aguardando retorno da Direção.</div>`
                  }
                </div>
              `
                    )
                    .join('')
                : `<div class="empty-state-box">Nenhuma mensagem registrada neste filtro.</div>`
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderReportsPlaceholderView() {
  const { adminStats } = store.state;
  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.chart}</span>
        <span>Relatórios Financeiros</span>
      </h1>
      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <div class="fee-breakdown-row"><span>Médiuns ativos</span><strong>${adminStats.mediunsAtivos}</strong></div>
        <div class="fee-breakdown-row"><span>Mensalidades pagas</span><strong style="color:var(--success)">${adminStats.mensalidadesPagas}</strong></div>
        <div class="fee-breakdown-row"><span>Mensalidades pendentes</span><strong style="color:var(--danger)">${adminStats.mensalidadesPendentes}</strong></div>
        <div class="fee-breakdown-row"><span>Total recebido</span><strong>${formatBRL(adminStats.totalRecebidoMes)}</strong></div>
      </div>
    </div>
  `;
}

export function renderMenuView() {
  const user = store.state.user;
  const isAdmin = user?.perfil === 'admin';
  const isActive = store.isActiveUser();

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.menu}</span>
        <span>Menu da Casa</span>
      </h1>
      <div class="list-stack">
        <button type="button" class="row-item" data-go="${isAdmin ? 'admin-dashboard' : 'medium-home'}">
          <strong>Início</strong>
          <span>${icons.arrowRight}</span>
        </button>
        ${
          isAdmin
            ? `
          <button type="button" class="row-item" data-go="mediuns">
            <strong>Médiuns, Obrigações e Barcos</strong>
            <span>${icons.arrowRight}</span>
          </button>
          <button type="button" class="row-item" data-go="reports">
            <strong>Relatórios Financeiros</strong>
            <span>${icons.arrowRight}</span>
          </button>
        `
            : ''
        }
        ${
          isActive
            ? `
          <button type="button" class="row-item" data-go="apostila">
            <strong>Apostila Digital Protegida</strong>
            <span>${icons.arrowRight}</span>
          </button>
        `
            : ''
        }
        <button type="button" class="row-item" data-go="calendar">
          <strong>Calendário da Casa</strong>
          <span>${icons.arrowRight}</span>
        </button>
        <button type="button" class="row-item" data-go="comunicados">
          <strong>Comunicados</strong>
          <span>${icons.arrowRight}</span>
        </button>
        <button type="button" class="row-item" data-go="fee-details">
          <strong>Detalhes da Mensalidade</strong>
          <span>${icons.arrowRight}</span>
        </button>
        <button type="button" class="row-item" data-go="direcao">
          <strong>Falar com a Direção / Enviar Feedback</strong>
          <span>${icons.arrowRight}</span>
        </button>
        <button type="button" class="row-item" data-go="profile">
          <strong>Meu Perfil &amp; Diário Espiritual</strong>
          <span>${icons.arrowRight}</span>
        </button>
      </div>
      <button type="button" class="btn-secondary" data-action="logout">Sair do aplicativo</button>
    </div>
  `;
}

export function bindSecondaryEvents(container) {

  container.querySelectorAll('[data-share-wa]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const com = store.state.comunicados.find((item) => item.id === btn.dataset.shareWa);
      if (!com) return;
      const text = `*TUPTA — ${com.titulo}*\n${com.resumo}\n_(Tenda de Umbanda Pai Tomé das Almas)_`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    });
  });

  container.querySelector('#btn-new-comunicado')?.addEventListener('click', () => {
    openModal({
      title: 'Publicar Comunicado',
      bodyHtml: `
        <form id="new-comunicado-form" class="login-form">
          <div class="input-group">
            <label class="input-label">Título *</label>
            <div class="input-box"><input id="com-titulo" type="text" placeholder="Ex.: Gira de Preto Velho" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Visibilidade *</label>
            <div class="input-box">
              <select id="com-visibilidade">
                <option value="mediuns">Interno (Apenas Médiuns Ativos)</option>
                <option value="publico">Público (Consulentes e Médiuns)</option>
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Mensagem / Resumo *</label>
            <div class="input-box input-box--textarea"><textarea id="com-resumo" required placeholder="Texto do comunicado..."></textarea></div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Publicar Comunicado</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#new-comunicado-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const res = await supabaseService.createComunicado({
            titulo: root.querySelector('#com-titulo').value,
            visibilidade: root.querySelector('#com-visibilidade').value,
            resumo: root.querySelector('#com-resumo').value
          });
          close();
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          router.render();
          showToast('Comunicado publicado!');
        });
      }
    });
  });

  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => router.navigate(btn.dataset.go));
  });

  container.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await supabaseService.signOut();
      router.navigate('public-area', { resetHistory: true });
      showToast('Sessão encerrada.');
    });
  });

  container.querySelector('#diario-espiritual-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = container.querySelector('#diario-espiritual-input').value;
    const btn = container.querySelector('#btn-save-diario');
    btn.disabled = true;
    const res = await supabaseService.saveSpiritualDiary(text);
    btn.disabled = false;
    if (!res.ok) {
      showToast(`Erro ao salvar diário: ${res.error}`);
      return;
    }
    showToast('Diário Espiritual salvo com segurança!');
  });

  container.querySelectorAll('[data-sign-term]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openSignatureModal({
        tipoTermo: btn.dataset.signTerm,
        onSuccess: () => router.render()
      });
    });
  });

  container.querySelector('#direcao-msg-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tipo = container.querySelector('#dir-tipo').value;
    const assunto = container.querySelector('#dir-assunto').value;
    const mensagem = container.querySelector('#dir-mensagem').value;
    const res = await supabaseService.sendDirectionMessage({ tipo, assunto, mensagem });
    if (!res.ok) {
      showToast(`Erro ao enviar: ${res.error}`);
      return;
    }
    router.render();
    showToast('Mensagem privada enviada para a Direção!');
  });

  container.querySelectorAll('[data-dir-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      direcaoFilter = btn.dataset.dirFilter;
      router.render();
    });
  });

  container.querySelectorAll('[data-reply-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msgId = btn.dataset.replyMsg;
      openModal({
        title: 'Responder Mensagem',
        bodyHtml: `
          <form id="reply-dir-form" class="login-form">
            <div class="input-group">
              <label class="input-label">Resposta da Direção</label>
              <div class="input-box input-box--textarea">
                <textarea id="reply-dir-text" required placeholder="Escreva sua orientação..."></textarea>
              </div>
            </div>
            <button type="submit" class="btn-primary btn-primary--centered">Enviar Resposta</button>
          </form>
        `,
        onMount: (root, close) => {
          root.querySelector('#reply-dir-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const text = root.querySelector('#reply-dir-text').value;
            const res = await supabaseService.replyDirectionMessage(msgId, text);
            close();
            if (!res.ok) {
              showToast(`Erro: ${res.error}`);
              return;
            }
            router.render();
            showToast('Resposta enviada!');
          });
        }
      });
    });
  });
}
