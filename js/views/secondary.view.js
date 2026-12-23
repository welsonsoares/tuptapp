import { icons } from '../utils/icons.js';
import { escapeHtml, formatBRL, formatDateBR, formatHorario24 } from '../utils/format.js';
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
let banhoFinalidadeFilter = 'todos';

const FINALIDADE_LABELS = {
  descarrego: 'Descarrego & Limpeza',
  equilibrio: 'Equilíbrio & Ori',
  firmeza: 'Firmeza & Vitalidade',
  prosperidade: 'Prosperidade & Abertura'
};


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
              <p>${escapeHtml(formatHorario24(c.resumo))}</p>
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

function renderMediumProfileOverview(user, isActive) {
  const orixas = user?.orixas_guias?.frente || user?.orixas_guias?.guiaChefe;

  return `
    <div class="medium-profile-overview">
      <section class="card medium-profile-summary" aria-label="Resumo do perfil">
        <div class="medium-profile-avatar">
          <span class="medium-profile-avatar-placeholder" data-profile-photo-placeholder>${icons.user}</span>
          <img data-profile-photo-image alt="Foto de perfil de ${escapeHtml(user?.nome || 'Médium')}" hidden />
          ${
            isActive
              ? `<button type="button" class="medium-profile-photo-trigger" data-profile-photo-trigger aria-label="Alterar foto de perfil">${icons.camera}</button>
                 <input class="sr-only" type="file" data-profile-photo-input accept="image/jpeg,image/png,image/webp" aria-label="Selecionar foto de perfil" />`
              : ''
          }
        </div>
        <div class="medium-profile-summary-copy">
          <span class="medium-profile-eyebrow">Perfil do médium</span>
          <h2>${escapeHtml(user?.nome || 'Médium')}</h2>
          <p>${escapeHtml(user?.funcaoCasa || 'Médium de Corrente')}</p>
        </div>
        <span class="badge ${isActive ? 'badge--pago' : 'badge--inativo'}">
          ${isActive ? 'Cadastro ativo' : 'Inativo'}
        </span>
        ${isActive ? `<button type="button" class="medium-profile-edit-icon" data-profile-edit aria-label="Editar meus dados">${icons.pen}</button>` : ''}
      </section>
      <p class="medium-profile-photo-status" data-profile-photo-status aria-live="polite" hidden></p>

      <section class="card medium-profile-data">
        <h2 class="section-title"><span class="section-title-left">${icons.user} Meus dados</span></h2>
        <dl class="medium-profile-data-list">
          <div><dt>Nome completo</dt><dd>${escapeHtml(user?.nome || '—')}</dd></div>
          <div><dt>Data de nascimento</dt><dd>${user?.data_nascimento ? formatDateBR(user.data_nascimento) : 'Não informada'}</dd></div>
          <div><dt>Endereço</dt><dd>${escapeHtml(user?.endereco || 'Não informado')}</dd></div>
          <div><dt>CEP</dt><dd>${escapeHtml(user?.cep || 'Não informado')}</dd></div>
          <div><dt>E-mail</dt><dd>${escapeHtml(user?.email || 'Não informado')}</dd></div>
          <div><dt>Telefone</dt><dd>${escapeHtml(user?.telefone || 'Não informado')}</dd></div>
          ${orixas ? `<div><dt>Orixás / Guia</dt><dd>${escapeHtml(user.orixas_guias.frente || '—')}${user.orixas_guias.guiaChefe ? ` · ${escapeHtml(user.orixas_guias.guiaChefe)}` : ''}</dd></div>` : ''}
        </dl>
        ${
          isActive
            ? `<button type="button" class="btn-primary medium-profile-edit" data-profile-edit><span>${icons.pen}</span><span>Editar meus dados</span><span class="btn-arrow">${icons.arrowRight}</span></button>`
            : `<p class="medium-profile-help">O cadastro está inativo. Para atualizar seus dados, procure a Direção.</p>`
        }
      </section>

      <section class="card medium-profile-actions">
        <button type="button" class="medium-profile-action" data-profile-password-reset ${user?.email ? '' : 'disabled'}>
          <span class="medium-profile-action-icon">${icons.lock}</span>
          <span class="medium-profile-action-label">Alterar senha</span>
          ${icons.chevronRight}
        </button>
        <button type="button" class="medium-profile-action" data-action="logout">
          <span class="medium-profile-action-icon">${icons.arrowRight}</span>
          <span class="medium-profile-action-label">Sair da conta</span>
          ${icons.chevronRight}
        </button>
      </section>

      <aside class="card medium-profile-notice">
        <span class="medium-profile-notice-icon">${icons.info}</span>
        <div><strong>Importante!</strong><p>Mantenha seus dados sempre atualizados. Em caso de alterações, informe também à Direção.</p></div>
        <span class="medium-profile-notice-mark" aria-hidden="true">${icons.sparkles}</span>
      </aside>
    </div>
  `;
}

function renderStandardProfileCard(user, isActive) {
  return `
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
  `;
}

export function renderProfileView() {
  const user = store.state.user;
  const isMedium = user?.perfil === 'medium';
  const isActive = store.isActiveUser();
  const myObrigacoes = isActive
    ? store.state.obrigacoes.filter((o) => o.medium_id === user?.uid)
    : [];
  const myTermos = isActive
    ? store.state.termosAssinados.filter((t) => t.profile_id === user?.uid)
    : [];

  return `
    <div class="page-pad ${isMedium ? 'medium-profile-page' : ''}">
      ${
        isMedium
          ? `<header class="medium-profile-heading"><span class="medium-profile-heading-icon">${icons.user}</span><div><h1>Meu Perfil</h1><p>Área do Médium</p></div></header>
             ${renderMediumProfileOverview(user, isActive)}
             <h2 class="medium-profile-section-heading">Minha área espiritual</h2>`
          : `<h1 class="screen-heading"><span style="color:var(--brand-brown);display:inline-flex">${icons.user}</span><span>Meu Perfil</span></h1>`
      }

      <div class="two-col-desktop">
        <div style="display:flex;flex-direction:column;gap:16px">
          ${isMedium ? '' : renderStandardProfileCard(user, isActive)}

          <div class="card" style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <h2 class="section-title" style="margin:0">
                <span class="section-title-left">${icons.sparkles} Guia de Banhos e Ervas de Axé</span>
              </h2>
              ${
                user?.perfil === 'admin'
                  ? `<button type="button" class="btn-chip btn-chip--primary" id="btn-novo-banho-ervas">${icons.plus} Novo Banho</button>`
                  : ''
              }
            </div>
            <div class="filter-tabs" role="tablist" aria-label="Filtrar banhos por finalidade">
              <button type="button" class="filter-tab ${banhoFinalidadeFilter === 'todos' ? 'is-active' : ''}" data-banho-filter="todos">Todos</button>
              <button type="button" class="filter-tab ${banhoFinalidadeFilter === 'descarrego' ? 'is-active' : ''}" data-banho-filter="descarrego">Descarrego</button>
              <button type="button" class="filter-tab ${banhoFinalidadeFilter === 'equilibrio' ? 'is-active' : ''}" data-banho-filter="equilibrio">Equilíbrio</button>
              <button type="button" class="filter-tab ${banhoFinalidadeFilter === 'firmeza' ? 'is-active' : ''}" data-banho-filter="firmeza">Firmeza</button>
              <button type="button" class="filter-tab ${banhoFinalidadeFilter === 'prosperidade' ? 'is-active' : ''}" data-banho-filter="prosperidade">Prosperidade</button>
            </div>
            <div class="list-stack" style="gap:8px">
              ${(store.state.banhoErvas || [])
                .filter((b) => (b.visibilidade === 'publico' || isActive) && (banhoFinalidadeFilter === 'todos' || b.finalidade === banhoFinalidadeFilter))
                .map(
                  (b) => `
                  <div class="card-soft" style="display:flex;flex-direction:column;gap:6px">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap">
                      <div>
                        <strong>${escapeHtml(b.nome)}</strong>
                        <div class="text-muted" style="font-size:0.75rem">${escapeHtml(FINALIDADE_LABELS[b.finalidade] || b.finalidade)}${b.orixasLinhas ? ` • ${escapeHtml(b.orixasLinhas)}` : ''}</div>
                      </div>
                      ${
                        user?.perfil === 'admin'
                          ? `<button type="button" class="btn-chip btn-chip--danger" data-del-banho="${escapeHtml(b.id)}">Excluir</button>`
                          : ''
                      }
                    </div>
                    <div style="font-size:0.82rem"><strong>Ervas:</strong> ${escapeHtml(b.ervas)}</div>
                    <div style="font-size:0.82rem"><strong>Preparo:</strong> ${escapeHtml(b.preparo)}</div>
                    ${b.restricoes ? `<div style="font-size:0.78rem;color:var(--brand-brown-dark)"><strong>Fundamento / Cuidados:</strong> ${escapeHtml(b.restricoes)}</div>` : ''}
                  </div>
                `
                )
                .join('')}
            </div>
          </div>

                    <div class="card" style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <h2 class="section-title" style="margin:0">
                <span class="section-title-left">${icons.pen} Meu Diário Espiritual (Privado)</span>
              </h2>
              <span class="badge badge--info">Só você vê</span>
            </div>
            <p style="margin:0;font-size:0.8rem;color:var(--text-secondary)">
              Registro confidencial das suas giras, entidades em desenvolvimento, pontos riscados, firmezas e banhos recomendados.
            </p>
            ${
              isActive
                ? `
              <form id="diario-entry-form" class="login-form card-soft">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
                  <div class="input-group">
                    <label class="input-label">Data da Gira *</label>
                    <div class="input-box"><input id="dia-data" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></div>
                  </div>
                  <div class="input-group">
                    <label class="input-label">Linha de Trabalho *</label>
                    <div class="input-box">
                      <select id="dia-linha">
                        <option value="Caboclos">Caboclos</option>
                        <option value="Pretos Velhos">Pretos Velhos</option>
                        <option value="Boiadeiros">Boiadeiros</option>
                        <option value="Erês / Crianças">Erês / Crianças</option>
                        <option value="Marinheiros">Marinheiros</option>
                        <option value="Baianos">Baianos</option>
                        <option value="Exu / Pombagira">Exu / Pombagira</option>
                        <option value="Outra Linha">Outra Linha</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div class="input-group">
                  <label class="input-label">Entidade / Nome em Desenvolvimento</label>
                  <div class="input-box"><input id="dia-entidade" type="text" placeholder="Ex.: Caboclo Sete Flechas / Pai Joaquim" /></div>
                </div>
                <div class="input-group">
                  <label class="input-label">Orientações e Sensações da Gira *</label>
                  <div class="input-box input-box--textarea">
                    <textarea id="dia-orientacoes" required placeholder="Anote conselhos recebidos, evolução da incorporação, pontos cantados..."></textarea>
                  </div>
                </div>
                <div class="input-group">
                  <label class="input-label">Firmezas / Banhos Recomendados</label>
                  <div class="input-box"><input id="dia-firmezas" type="text" placeholder="Ex.: Banho de alecrim e arruda; vela branca" /></div>
                </div>
                <button type="submit" class="btn-primary btn-primary--centered">Adicionar Registro no Diário</button>
              </form>

              <div class="list-stack">
                ${
                  (store.state.diarioEntries || []).filter((d) => d.medium_id === user?.uid).length > 0
                    ? (store.state.diarioEntries || [])
                        .filter((d) => d.medium_id === user?.uid)
                        .map(
                          (d) => `
                      <div class="card-soft" style="display:flex;flex-direction:column;gap:6px">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                          <div>
                            <strong style="font-size:0.88rem">${escapeHtml(d.linha)}${d.entidade ? ` · ${escapeHtml(d.entidade)}` : ''}</strong>
                            <div style="font-size:0.74rem;color:var(--text-muted)">${formatDateBR(d.data_gira)}</div>
                          </div>
                          <button type="button" class="btn-chip btn-chip--danger" data-del-diario="${escapeHtml(d.id)}" style="padding:4px 8px;font-size:0.72rem">Excluir</button>
                        </div>
                        <p style="margin:0;font-size:0.84rem;line-height:1.45;color:var(--text-primary)">${escapeHtml(d.orientacoes)}</p>
                        ${d.firmezas ? `<div style="font-size:0.78rem;color:var(--brand-brown)"><strong>Firmeza/Banho:</strong> ${escapeHtml(d.firmezas)}</div>` : ''}
                      </div>
                    `
                        )
                        .join('')
                    : `<div class="empty-state-box">Nenhuma anotação espiritual registrada ainda.</div>`
                }
              </div>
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

      ${isMedium ? '' : '<button type="button" class="btn-secondary" data-action="logout">Sair da conta</button>'}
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

let balancetePeriodo = 'mensal';

function getFilteredCaixaByPeriodo(fluxoCaixa, periodo) {
  const dates = fluxoCaixa.map((i) => i.data).filter(Boolean).sort();
  const latest = dates[dates.length - 1] || new Date().toISOString().slice(0, 10);
  const refDate = new Date(`${latest}T23:59:59`);
  const cutoff = new Date(refDate);
  if (periodo === 'mensal') {
    cutoff.setMonth(cutoff.getMonth() - 1);
  } else if (periodo === 'semestral') {
    cutoff.setMonth(cutoff.getMonth() - 6);
  } else {
    cutoff.setFullYear(cutoff.getFullYear() - 1);
  }
  const isoCut = cutoff.toISOString().slice(0, 10);
  const filtered = fluxoCaixa.filter((i) => !i.data || i.data >= isoCut);
  return filtered.length > 0 ? filtered : fluxoCaixa;
}

export function renderReportsPlaceholderView() {
  if (store.state.user?.perfil !== 'admin') {
    return `
      <div class="page-pad">
        <div class="card empty-state-box">
          <strong>Acesso Restrito</strong>
          <p style="margin:8px 0 0">O balancete financeiro, fluxo de caixa e conciliação bancária são exclusivos da Direção.</p>
        </div>
      </div>
    `;
  }

  const { adminStats, fluxoCaixa = [], fundoTerrenoMeta = 25000 } = store.state;
  const itemsPeriodo = getFilteredCaixaByPeriodo(fluxoCaixa, balancetePeriodo);
  const totalEntradas = itemsPeriodo.filter((i) => i.tipo === 'entrada').reduce((s, i) => s + Number(i.valor || 0), 0);
  const totalSaidas = itemsPeriodo.filter((i) => i.tipo === 'saida').reduce((s, i) => s + Number(i.valor || 0), 0);
  const saldoCaixa = totalEntradas - totalSaidas;
  const totalTerreno = store.getFundoTerrenoTotal();
  const pctTerreno = Math.min(100, Math.round((totalTerreno / fundoTerrenoMeta) * 100));
  const maxBar = Math.max(totalEntradas, totalSaidas, 1);
  const pctEnt = Math.round((totalEntradas / maxBar) * 100);
  const pctSai = Math.round((totalSaidas / maxBar) * 100);

  return `
    <div class="page-pad" id="balancete-report-root">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <h1 class="screen-heading" style="margin:0">
          <span style="color:var(--brand-brown);display:inline-flex">${icons.chart}</span>
          <span>Balancete, Fluxo de Caixa &amp; Fundo Pró-Terreno</span>
        </h1>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-chip" id="btn-export-balancete-csv">${icons.download} Exportar CSV</button>
          <button type="button" class="btn-chip" id="btn-export-balancete-pdf">${icons.download} Exportar PDF</button>
          <button type="button" class="btn-chip" id="btn-import-extrato-ofx">${icons.upload} Importar OFX / CSV</button>
          <button type="button" class="btn-chip btn-chip--primary" id="btn-new-caixa-entry">${icons.plus} Lançar Movimento</button>
        </div>
      </div>

      <div class="filter-tabs" role="tablist" aria-label="Período do balancete">
        <button type="button" class="filter-tab ${balancetePeriodo === 'mensal' ? 'is-active' : ''}" data-balancete-periodo="mensal">Mensal</button>
        <button type="button" class="filter-tab ${balancetePeriodo === 'semestral' ? 'is-active' : ''}" data-balancete-periodo="semestral">Semestral</button>
        <button type="button" class="filter-tab ${balancetePeriodo === 'anual' ? 'is-active' : ''}" data-balancete-periodo="anual">Anual</button>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <strong style="font-size:0.95rem">Comparativo Receitas x Despesas (${balancetePeriodo.toUpperCase()})</strong>
        <div style="display:flex;flex-direction:column;gap:8px">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px">
              <span>Receitas / Entradas</span>
              <strong style="color:var(--success)">${formatBRL(totalEntradas)}</strong>
            </div>
            <div class="progress-track"><div class="progress-fill progress-fill--done" style="width:${pctEnt}%"></div></div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px">
              <span>Despesas / Saídas</span>
              <strong style="color:var(--danger)">${formatBRL(totalSaidas)}</strong>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${pctSai}%;background:var(--danger)"></div></div>
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--green">${icons.check}</span>
            <span class="kpi-value kpi-value--money">${formatBRL(totalEntradas)}</span>
          </div>
          <span class="kpi-label">Total Entradas</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--red">${icons.clock}</span>
            <span class="kpi-value kpi-value--money">${formatBRL(totalSaidas)}</span>
          </div>
          <span class="kpi-label">Total Saídas</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--gold">${icons.wallet}</span>
            <span class="kpi-value kpi-value--money">${formatBRL(saldoCaixa)}</span>
          </div>
          <span class="kpi-label">Saldo em Caixa</span>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-icon kpi-icon--amber">${icons.users}</span>
            <span class="kpi-value">${adminStats.mediunsAtivos}</span>
          </div>
          <span class="kpi-label">Médiuns Ativos</span>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <strong style="color:var(--brand-brown-dark)">Fundo Pró-Terreno T.U.P.T.A. (Doações &amp; Eventos)</strong>
          <span class="badge badge--pago">${formatBRL(totalTerreno)} / ${formatBRL(fundoTerrenoMeta)} (${pctTerreno}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill progress-fill--done" style="width:${pctTerreno}%"></div>
        </div>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:10px">
        <strong style="font-size:0.95rem">Movimentações Recentes do Caixa</strong>
        <div class="list-stack">
          ${
            fluxoCaixa.length > 0
              ? fluxoCaixa
                  .map(
                    (cx) => `
              <div class="payment-item">
                <div>
                  <div class="payment-item-title">${escapeHtml(cx.descricao)}</div>
                  <div class="payment-item-sub">
                    ${formatDateBR(cx.data)} · ${escapeHtml(cx.categoria)}
                    ${cx.fundo_terreno ? ' · <strong>Fundo Terreno</strong>' : ''}
                  </div>
                </div>
                <strong style="color:${cx.tipo === 'entrada' ? 'var(--success)' : 'var(--danger)'}">
                  ${cx.tipo === 'entrada' ? '+' : '-'} ${formatBRL(cx.valor)}
                </strong>
              </div>
            `
                  )
                  .join('')
              : `<div class="empty-state-box">Nenhum lançamento registrado.</div>`
          }
        </div>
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
      <div class="menu-directory">
        <section class="menu-section">
          <h2 class="menu-section-title">Início</h2>
          <button type="button" class="row-item" data-go="${isAdmin ? 'admin-dashboard' : 'medium-home'}">
            <strong>Painel inicial</strong>
            <span>${icons.arrowRight}</span>
          </button>
        </section>

        ${
          isAdmin
            ? `
          <section class="menu-section">
            <h2 class="menu-section-title">Administração</h2>
            <button type="button" class="row-item" data-go="mediuns">
              <strong>Médiuns, Obrigações e Barcos</strong>
              <span>${icons.arrowRight}</span>
            </button>
            <button type="button" class="row-item" data-go="reports">
              <strong>Relatórios Financeiros</strong>
              <span>${icons.arrowRight}</span>
            </button>
          </section>
        `
            : ''
        }

        <section class="menu-section">
          <h2 class="menu-section-title">Serviços da Casa</h2>
          <button type="button" class="row-item" data-go="fila-gira">
            <strong>Fila de Consulentes &amp; Quadro da Gira</strong>
            <span>${icons.arrowRight}</span>
          </button>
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
        </section>

        <section class="menu-section">
          <h2 class="menu-section-title">Área pessoal</h2>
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
          <button type="button" class="row-item" data-go="profile">
            <strong>Meu Perfil &amp; Diário Espiritual</strong>
            <span>${icons.arrowRight}</span>
          </button>
          <button type="button" class="row-item" id="btn-enable-push">
            <strong>${store.state.pushEnabled ? 'Notificações Push Ativadas ✓' : 'Ativar Notificações Push no Celular'}</strong>
            <span>${icons.bell}</span>
          </button>
        </section>
      </div>

      <div class="card" style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <h2 class="section-title" style="margin:0">
            <span class="section-title-left">${icons.bell} Central de Notificações &amp; Lembretes (${store.getUnreadNotificationsCount()} novas)</span>
          </h2>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn-chip" id="btn-mark-all-notifs">Marcar lidas</button>
            ${
              isAdmin
                ? `<button type="button" class="btn-chip btn-chip--primary" id="btn-dispatch-push">${icons.plus} Disparar Aviso Push</button>`
                : ''
            }
          </div>
        </div>

        <div class="list-stack" style="gap:8px">
          ${(store.state.notificacoesApp || [])
            .filter((n) => !n.destinatarioId || n.destinatarioId === store.state.user?.uid)
            .slice(0, 8)
            .map(
              (n) => `
              <div class="card-soft" style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;border-left:4px solid ${n.lida ? 'var(--border-soft)' : 'var(--brand-gold)'}">
                <div style="flex:1">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <strong>${escapeHtml(n.titulo)}</strong>
                    ${!n.lida ? '<span class="badge badge--gold">Nova</span>' : ''}
                    <span class="text-muted" style="font-size:0.72rem">• ${escapeHtml(n.criadoEm || '')}</span>
                  </div>
                  <p style="margin:4px 0 0;font-size:0.82rem;color:var(--text-secondary)">${escapeHtml(formatHorario24(n.mensagem))}</p>
                </div>
                <div style="display:flex;gap:6px;flex-shrink:0">
                  ${
                    n.rotaDestino
                      ? `<button type="button" class="btn-chip" data-notif-open="${escapeHtml(n.id)}:${escapeHtml(n.rotaDestino)}">Abrir</button>`
                      : ''
                  }
                </div>
              </div>
            `
            )
            .join('')}
        </div>

        ${
          isAdmin
            ? `<div style="border-top:1px solid var(--border-soft);padding-top:10px;display:flex;flex-direction:column;gap:8px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                  <strong style="font-size:0.88rem">Regras de Lembretes Automáticos da Casa</strong>
                  <button type="button" class="btn-chip" id="btn-run-auto-reminders">Executar Verificação Agora</button>
                </div>
                ${(store.state.lembretesRegras || [])
                  .map(
                    (r) => `
                    <div class="card-soft" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                      <div>
                        <strong>${escapeHtml(r.titulo)}</strong>
                        <div class="text-muted" style="font-size:0.76rem">${escapeHtml(r.descricao)} (${r.antecedenciaDias === 0 ? 'Imediato' : `${r.antecedenciaDias} dia(s) antes`})</div>
                      </div>
                      <button type="button" class="btn-chip ${r.ativo ? 'btn-chip--success' : ''}" data-toggle-regra="${escapeHtml(r.chave)}">
                        ${r.ativo ? 'Ativo ✓' : 'Pausado'}
                      </button>
                    </div>
                  `
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>
      <button type="button" class="btn-secondary" data-action="logout">Sair do aplicativo</button>
    </div>
  `;
}

export function bindSecondaryEvents(container) {

  container.querySelectorAll('[data-profile-edit]').forEach((editButton) => {
    editButton.addEventListener('click', () => {
      const user = store.state.user;
      if (!user || user.perfil !== 'medium' || !store.isActiveUser()) return;

      openModal({
        title: 'Editar meus dados',
        bodyHtml: `
          <form id="form-edit-own-profile" class="login-form">
            <div class="input-group">
              <label class="input-label" for="profile-edit-name">Nome completo *</label>
              <div class="input-box"><input id="profile-edit-name" type="text" value="${escapeHtml(user.nome || '')}" required minlength="2" autocomplete="name" /></div>
            </div>
            <div class="input-group">
              <label class="input-label" for="profile-edit-birthdate">Data de nascimento</label>
              <div class="input-box"><input id="profile-edit-birthdate" type="date" value="${escapeHtml(user.data_nascimento || '')}" autocomplete="bday" /></div>
            </div>
            <div class="input-group">
              <label class="input-label" for="profile-edit-address">Endereço</label>
              <div class="input-box"><input id="profile-edit-address" type="text" value="${escapeHtml(user.endereco || '')}" maxlength="250" autocomplete="street-address" placeholder="Rua, número, complemento e bairro" /></div>
            </div>
            <div class="input-group">
              <label class="input-label" for="profile-edit-cep">CEP</label>
              <div class="input-box"><input id="profile-edit-cep" type="text" inputmode="numeric" value="${escapeHtml(user.cep || '')}" maxlength="9" autocomplete="postal-code" placeholder="00000-000" /></div>
            </div>
            <div class="input-group">
              <label class="input-label" for="profile-edit-phone">Telefone</label>
              <div class="input-box"><input id="profile-edit-phone" type="tel" value="${escapeHtml(user.telefone || '')}" autocomplete="tel" /></div>
            </div>
            <p class="medium-profile-help">O e-mail de acesso e os dados de vínculo são mantidos pela Direção.</p>
            <button type="submit" class="btn-primary btn-primary--centered">Salvar alterações</button>
          </form>
        `,
        onMount: (root, close) => {
          root.querySelector('#profile-edit-cep')?.addEventListener('input', (event) => {
            const input = event.currentTarget;
            const digits = input.value.replace(/\D/g, '').slice(0, 8);
            input.value = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
          });

          root.querySelector('#form-edit-own-profile')?.addEventListener('submit', async (event) => {
            event.preventDefault();
            const submitButton = root.querySelector('button[type="submit"]');
            const originalLabel = submitButton?.textContent;
            if (submitButton) {
              submitButton.disabled = true;
              submitButton.textContent = 'Salvando...';
            }

            const result = await supabaseService.updateOwnProfile({
              nome: root.querySelector('#profile-edit-name')?.value || '',
              data_nascimento: root.querySelector('#profile-edit-birthdate')?.value || '',
              telefone: root.querySelector('#profile-edit-phone')?.value || '',
              endereco: root.querySelector('#profile-edit-address')?.value || '',
              cep: root.querySelector('#profile-edit-cep')?.value || ''
            });
            if (!result.ok) {
              if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = originalLabel || 'Salvar alterações';
              }
              showToast(result.error || 'Não foi possível salvar seus dados.');
              return;
            }

            close();
            router.render();
            showToast('Seus dados foram atualizados.');
          });
        }
      });
    });
  });

  const profilePhotoImage = container.querySelector('[data-profile-photo-image]');
  const profilePhotoPlaceholder = container.querySelector('[data-profile-photo-placeholder]');
  const profilePhotoStatus = container.querySelector('[data-profile-photo-status]');
  const setProfilePhotoStatus = (message) => {
    if (!profilePhotoStatus) return;
    profilePhotoStatus.textContent = message;
    profilePhotoStatus.hidden = !message;
  };
  const showProfilePhoto = (url) => {
    if (!profilePhotoImage || !profilePhotoPlaceholder) return;
    profilePhotoImage.src = url;
    profilePhotoImage.hidden = false;
    profilePhotoPlaceholder.hidden = true;
    setProfilePhotoStatus('');
  };

  if (profilePhotoImage) {
    supabaseService
      .getOwnProfilePhotoUrl()
      .then((result) => {
        if (!result.ok) {
          setProfilePhotoStatus('Não foi possível carregar sua foto de perfil.');
          console.error('Falha ao carregar foto do perfil:', result.error);
          return;
        }
        if (result.url) showProfilePhoto(result.url);
      })
      .catch((error) => {
        setProfilePhotoStatus('Não foi possível carregar sua foto de perfil.');
        console.error('Falha ao carregar foto do perfil:', error);
      });
  }

  container.querySelector('[data-profile-photo-trigger]')?.addEventListener('click', () => {
    container.querySelector('[data-profile-photo-input]')?.click();
  });

  container.querySelector('[data-profile-photo-input]')?.addEventListener('change', async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const button = container.querySelector('[data-profile-photo-trigger]');
    if (button) button.disabled = true;
    setProfilePhotoStatus('');

    const uploadResult = await supabaseService.uploadOwnProfilePhoto(file);
    if (button) button.disabled = false;
    input.value = '';
    if (!uploadResult.ok) {
      setProfilePhotoStatus(uploadResult.error || 'Não foi possível enviar sua foto.');
      showToast(uploadResult.error || 'Não foi possível enviar sua foto.');
      return;
    }

    const photoResult = await supabaseService.getOwnProfilePhotoUrl();
    if (!photoResult.ok || !photoResult.url) {
      const message = photoResult.error || 'A foto foi enviada, mas não foi possível exibi-la agora.';
      setProfilePhotoStatus(message);
      showToast(message);
      return;
    }

    showProfilePhoto(photoResult.url);
    showToast('Foto de perfil atualizada.');
  });

  container.querySelector('[data-profile-password-reset]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const email = store.state.user?.email;
    if (!email) {
      showToast('Não há um e-mail de acesso cadastrado.');
      return;
    }

    button.disabled = true;
    const result = await supabaseService.sendPasswordResetForMedium(email);
    button.disabled = false;
    if (!result.ok) {
      showToast(result.error || 'Não foi possível enviar o link de redefinição.');
      return;
    }
    showToast('Enviamos um link seguro para redefinir sua senha.');
  });

  container.querySelectorAll('[data-share-wa]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const com = store.state.comunicados.find((item) => item.id === btn.dataset.shareWa);
      if (!com) return;
      const text = `*TUPTA — ${com.titulo}*\n${formatHorario24(com.resumo)}\n_(Tenda de Umbanda Pai Tomé das Almas)_`;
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

  container.querySelectorAll('[data-banho-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      banhoFinalidadeFilter = btn.dataset.banhoFilter;
      router.render();
    });
  });

  container.querySelector('#btn-novo-banho-ervas')?.addEventListener('click', () => {
    openModal({
      title: 'Cadastrar Banho / Ervas de Axé',
      bodyHtml: `
        <form id="form-novo-banho-ervas" class="login-form">
          <div class="input-group">
            <label class="input-label">Nome do Banho *</label>
            <div class="input-box"><input id="banho-nome" type="text" required placeholder="Ex.: Banho de Abertura de Caminhos" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Finalidade *</label>
            <div class="input-box">
              <select id="banho-finalidade">
                <option value="descarrego">Descarrego &amp; Limpeza</option>
                <option value="equilibrio">Equilíbrio &amp; Ori</option>
                <option value="firmeza">Firmeza &amp; Vitalidade</option>
                <option value="prosperidade">Prosperidade &amp; Abertura</option>
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Orixás / Linhas Relacionadas</label>
            <div class="input-box"><input id="banho-orixas" type="text" placeholder="Ex.: Oxóssi • Caboclos" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Ervas Necessárias *</label>
            <div class="input-box"><input id="banho-ervas" type="text" required placeholder="Ex.: Alecrim, Manjericão, Folha de Louro" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Modo de Preparo *</label>
            <div class="input-box input-box--textarea"><textarea id="banho-preparo" required placeholder="Explique se é maceração ou infusão e se pode ir na cabeça (Ori)..."></textarea></div>
          </div>
          <div class="input-group">
            <label class="input-label">Cuidados / Restrições</label>
            <div class="input-box"><input id="banho-restricoes" type="text" placeholder="Ex.: Não jogar na cabeça (Ori)" /></div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Salvar no Guia da Casa</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#form-novo-banho-ervas')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const res = await supabaseService.createBanhoErvas({
            nome: root.querySelector('#banho-nome')?.value || '',
            finalidade: root.querySelector('#banho-finalidade')?.value || 'equilibrio',
            orixasLinhas: root.querySelector('#banho-orixas')?.value || '',
            ervas: root.querySelector('#banho-ervas')?.value || '',
            preparo: root.querySelector('#banho-preparo')?.value || '',
            restricoes: root.querySelector('#banho-restricoes')?.value || ''
          });
          if (!res.ok) {
            showToast(res.error || 'Erro ao cadastrar banho.');
            return;
          }
          close();
          showToast('Banho cadastrado no Guia da Casa!');
          router.render();
        });
      }
    });
  });

  container.querySelectorAll('[data-del-banho]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.removerBanhoErvas(btn.dataset.delBanho);
      showToast('Banho removido do guia.');
      router.render();
    });
  });

  container.querySelector('#diario-entry-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await supabaseService.addDiarioEntry({
      data_gira: container.querySelector('#dia-data').value,
      linha: container.querySelector('#dia-linha').value,
      entidade: container.querySelector('#dia-entidade').value,
      orientacoes: container.querySelector('#dia-orientacoes').value,
      firmezas: container.querySelector('#dia-firmezas').value
    });
    if (!res.ok) {
      showToast(`Erro ao salvar registro: ${res.error}`);
      return;
    }
    router.render();
    showToast('Registro adicionado ao seu Diário Espiritual!');
  });

  container.querySelectorAll('[data-del-diario]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await supabaseService.deleteDiarioEntry(btn.dataset.delDiario);
      if (!res.ok) {
        showToast(`Erro: ${res.error}`);
        return;
      }
      router.render();
      showToast('Anotação removida.');
    });
  });

  container.querySelector('#btn-mark-all-notifs')?.addEventListener('click', () => {
    store.marcarTodasNotificacoesLidas();
    showToast('Todas as notificações foram marcadas como lidas.');
    router.render();
  });

  container.querySelectorAll('[data-notif-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [id, rota] = btn.dataset.notifOpen.split(':');
      store.marcarNotificacaoLida(id);
      if (rota) router.navigate(rota);
      else router.render();
    });
  });

  container.querySelector('#btn-run-auto-reminders')?.addEventListener('click', async () => {
    try {
      sessionStorage.removeItem(`tupta_auto_rem_${new Date().toISOString().slice(0, 10)}`);
    } catch {
      // ignora
    }
    const count = store.executarVerificacaoLembretesAutomaticos();
    if (count > 0) {
      await supabaseService.triggerLocalSystemNotification({
        title: 'TUPTA — Lembretes Automáticos',
        body: `${count} lembrete(s) verificado(s) e atualizado(s) na sua central.`
      });
      showToast(`${count} lembrete(s) gerado(s) com sucesso!`);
    } else {
      showToast('Nenhum lembrete pendente para hoje.');
    }
    router.render();
  });

  container.querySelectorAll('[data-toggle-regra]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const chave = btn.dataset.toggleRegra;
      const atual = (store.state.lembretesRegras || []).find((r) => r.chave === chave);
      if (!atual) return;
      await supabaseService.saveReminderRule(chave, { ativo: !atual.ativo });
      showToast(`Regra "${atual.titulo}" ${!atual.ativo ? 'ativada' : 'pausada'}.`);
      router.render();
    });
  });

  container.querySelector('#btn-dispatch-push')?.addEventListener('click', () => {
    openModal({
      title: 'Disparar Notificação Push & Aviso Geral',
      bodyHtml: `
        <form id="form-dispatch-push" class="login-form">
          <div class="input-group">
            <label class="input-label">Categoria *</label>
            <div class="input-box">
              <select id="push-cat">
                <option value="gira">Gira &amp; Escala</option>
                <option value="mensalidade">Mensalidade &amp; Tesouraria</option>
                <option value="comunicado">Comunicado Geral</option>
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Título da Notificação *</label>
            <div class="input-box"><input id="push-titulo" type="text" required placeholder="Ex.: Gira de Pretos Velhos neste sábado" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Mensagem *</label>
            <div class="input-box input-box--textarea"><textarea id="push-msg" required placeholder="Texto curto que aparecerá no celular e na central..."></textarea></div>
          </div>
          <div class="input-group">
            <label class="input-label">Tela de Destino ao Clicar</label>
            <div class="input-box">
              <select id="push-rota">
                <option value="calendar">Calendário da Casa</option>
                <option value="fee-details">Detalhes da Mensalidade</option>
                <option value="fila-gira">Fila de Consulentes</option>
                <option value="comunicados">Comunicados</option>
              </select>
            </div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Enviar Notificação Agora</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#form-dispatch-push')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const res = await supabaseService.dispatchNotification({
            categoria: root.querySelector('#push-cat')?.value || 'geral',
            titulo: root.querySelector('#push-titulo')?.value || '',
            mensagem: root.querySelector('#push-msg')?.value || '',
            rotaDestino: root.querySelector('#push-rota')?.value || 'calendar',
            sendPush: true
          });
          if (!res.ok) {
            showToast(res.error || 'Falha ao enviar.');
            return;
          }
          close();
          showToast('Notificação enviada para a central e push local!');
          router.render();
        });
      }
    });
  });

  container.querySelector('#btn-enable-push')?.addEventListener('click', async () => {
    const res = await supabaseService.registerPushSubscription();
    if (!res.ok) {
      showToast(res.error || 'Não foi possível ativar notificações.');
      return;
    }
    router.render();
    showToast('Notificações Push ativadas neste dispositivo!');
  });

  container.querySelector('#btn-export-balancete-csv')?.addEventListener('click', () => {
    const rows = [['Data', 'Tipo', 'Categoria', 'Descricao', 'Valor', 'Fundo_Terreno']];
    (store.state.fluxoCaixa || []).forEach((c) => {
      rows.push([c.data, c.tipo, c.categoria, `"${String(c.descricao).replace(/"/g, '""')}"`, c.valor, c.fundo_terreno ? 'Sim' : 'Nao']);
    });
    const csv = rows.map((r) => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `balancete-tupta-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Balancete CSV exportado!');
  });

  container.querySelector('#btn-import-extrato-ofx')?.addEventListener('click', () => {
    openModal({
      title: 'Importar Extrato Bancário (OFX / CSV) & Conciliar',
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:12px">
          <p class="text-muted" style="margin:0;font-size:0.82rem">
            Envie um arquivo <strong>.ofx</strong> ou <strong>.csv</strong> para ler os lançamentos, identificar transferências de médiuns e conciliar mensalidades ou Fluxo de Caixa sem duplicidade.
          </p>
          <div class="input-group">
            <label class="input-label" for="ofx-file-input">Arquivo de Extrato (.ofx ou .csv)</label>
            <input id="ofx-file-input" type="file" accept=".ofx,.csv,text/csv,application/x-ofx" />
          </div>
          <div id="ofx-preview-list" style="display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow-y:auto"></div>
        </div>
      `,
      onMount: (root) => {
        const fileInput = root.querySelector('#ofx-file-input');
        const listEl = root.querySelector('#ofx-preview-list');
        const mediums = store.state.mediums.filter((m) => m.status === 'ativo' && m.role !== 'consulente');
        const alreadyHashes = new Set(store.state.conciliacaoHashes || []);

        const renderTransactions = (txs) => {
          if (!txs.length) {
            listEl.innerHTML = '<div class="card"><span class="text-muted">Nenhuma transação encontrada no arquivo.</span></div>';
            return;
          }
          listEl.innerHTML = txs
            .map((tx, i) => {
              const isDup = alreadyHashes.has(tx.hash);
              const matchedMed = supabaseService.suggestMediumForTransaction(tx.descricao, mediums);
              const isCredit = tx.valor >= 0;
              return `
                <div class="card" style="padding:10px;display:flex;flex-direction:column;gap:8px;opacity:${isDup ? '0.6' : '1'}">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                    <div>
                      <strong>${escapeHtml(tx.descricao)}</strong>
                      <div class="text-muted" style="font-size:0.76rem">${escapeHtml(tx.data)} • ${isCredit ? 'Crédito' : 'Débito'}${matchedMed ? ` • Sugestão: <strong>${escapeHtml(matchedMed.nome)}</strong>` : ''}</div>
                    </div>
                    <strong style="color:${isCredit ? 'var(--success)' : 'var(--danger)'}">${formatBRL(Math.abs(tx.valor))}</strong>
                  </div>
                  ${
                    isDup
                      ? '<span class="badge badge--green">Já conciliado (sem duplicidade)</span>'
                      : `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;align-items:center">
                          <select class="input-box" style="padding:6px;min-height:34px" data-tx-acao="${i}">
                            <option value="fluxo_caixa" ${!matchedMed ? 'selected' : ''}>Lançar no Fluxo de Caixa</option>
                            ${isCredit ? `<option value="mensalidade" ${matchedMed ? 'selected' : ''}>Conciliar Mensalidade</option>` : ''}
                            <option value="ignorado">Ignorar</option>
                          </select>
                          <select class="input-box" style="padding:6px;min-height:34px" data-tx-medium="${i}">
                            ${mediums
                              .map(
                                (m) =>
                                  `<option value="${escapeHtml(m.id)}" ${matchedMed && matchedMed.id === m.id ? 'selected' : ''}>${escapeHtml(m.nome)}</option>`
                              )
                              .join('')}
                          </select>
                          <input class="input-box" style="padding:6px 8px;min-height:34px" type="text" value="2026-12" data-tx-comp="${i}" placeholder="AAAA-MM" />
                          <button type="button" class="btn-chip btn-chip--primary" data-tx-apply="${i}">Conciliar</button>
                        </div>`
                  }
                </div>
              `;
            })
            .join('');

          listEl.querySelectorAll('[data-tx-apply]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const idx = Number(btn.dataset.txApply);
              const tx = txs[idx];
              const acao = listEl.querySelector(`[data-tx-acao="${idx}"]`)?.value || 'fluxo_caixa';
              const mediumId = listEl.querySelector(`[data-tx-medium="${idx}"]`)?.value || '';
              const competencia = listEl.querySelector(`[data-tx-comp="${idx}"]`)?.value || '2026-12';
              const res = await supabaseService.reconcileStatementEntry({
                txHash: tx.hash,
                acao,
                competencia,
                mediumId,
                valor: tx.valor,
                data: tx.data,
                categoria: tx.valor >= 0 ? 'Mensalidades e Contribuições' : 'Despesas Operacionais',
                descricao: tx.descricao
              });
              if (!res.ok) {
                showToast(res.error || 'Falha ao conciliar.');
                return;
              }
              alreadyHashes.add(tx.hash);
              showToast('Transação conciliada com sucesso.');
              renderTransactions(txs);
              router.render();
            });
          });
        };

        fileInput?.addEventListener('change', async (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          const text = await file.text();
          const parsed = supabaseService.parseBankStatementFile(file.name, text);
          renderTransactions(parsed);
        });
      }
    });
  });

  container.querySelector('#btn-new-caixa-entry')?.addEventListener('click', () => {
    openModal({
      title: 'Novo Lançamento no Fluxo de Caixa',
      bodyHtml: `
        <form id="new-caixa-form" class="login-form">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="input-group">
              <label class="input-label">Tipo *</label>
              <div class="input-box">
                <select id="cx-tipo">
                  <option value="entrada">Entrada (+)</option>
                  <option value="saida">Saída (-)</option>
                </select>
              </div>
            </div>
            <div class="input-group">
              <label class="input-label">Data *</label>
              <div class="input-box"><input id="cx-data" type="date" value="${new Date().toISOString().slice(0, 10)}" required /></div>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Categoria *</label>
            <div class="input-box">
              <select id="cx-categoria">
                <option value="Mensalidades">Mensalidades</option>
                <option value="Doação Pix">Doação Pix</option>
                <option value="Evento Beneficente">Evento Beneficente</option>
                <option value="Manutenção & Velas">Manutenção &amp; Velas</option>
                <option value="Obras & Terreno">Obras &amp; Terreno</option>
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Descrição *</label>
            <div class="input-box"><input id="cx-desc" type="text" placeholder="Ex.: Feijoada Pró-Terreno ou Compra de Velas" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Valor (R$) *</label>
            <div class="input-box"><input id="cx-valor" type="number" step="0.01" min="0.01" required /></div>
          </div>
          <label class="checkbox-row">
            <input type="checkbox" id="cx-terreno" />
            <span>Destinar ao Fundo Pró-Terreno T.U.P.T.A.</span>
          </label>
          <button type="submit" class="btn-primary btn-primary--centered">Salvar Lançamento</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#new-caixa-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const res = await supabaseService.addFluxoCaixaEntry({
            tipo: root.querySelector('#cx-tipo').value,
            data: root.querySelector('#cx-data').value,
            categoria: root.querySelector('#cx-categoria').value,
            descricao: root.querySelector('#cx-desc').value,
            valor: root.querySelector('#cx-valor').value,
            fundo_terreno: root.querySelector('#cx-terreno').checked
          });
          close();
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          router.render();
          showToast('Lançamento financeiro registrado!');
        });
      }
    });
  });

  container.querySelectorAll('[data-sign-term]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openSignatureModal({
        tipoTermo: btn.dataset.signTerm,
        onSuccess: () => router.render()
      });
    });
  });

  container.querySelectorAll('[data-balancete-periodo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      balancetePeriodo = btn.dataset.balancetePeriodo;
      router.render();
    });
  });

  container.querySelector('#btn-export-balancete-pdf')?.addEventListener('click', () => {
    const { fluxoCaixa = [], fundoTerrenoMeta = 25000 } = store.state;
    const items = getFilteredCaixaByPeriodo(fluxoCaixa, balancetePeriodo);
    const totalEnt = items.filter((i) => i.tipo === 'entrada').reduce((s, i) => s + Number(i.valor || 0), 0);
    const totalSai = items.filter((i) => i.tipo === 'saida').reduce((s, i) => s + Number(i.valor || 0), 0);
    const saldo = totalEnt - totalSai;
    const terreno = store.getFundoTerrenoTotal();
    const win = window.open('', '_blank', 'width=800,height=600');
    if (!win) {
      showToast('Permita pop-ups para gerar o PDF do balancete.');
      return;
    }
    win.document.write(`
      <html><head><title>Balancete TUPTA (${balancetePeriodo.toUpperCase()})</title>
      <style>body{font-family:sans-serif;padding:24px;color:#222}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ccc;padding:8px;text-align:left}</style></head>
      <body>
        <h1>TUPTA — Balancete (${balancetePeriodo.toUpperCase()})</h1>
        <p><strong>Receitas:</strong> ${formatBRL(totalEnt)} | <strong>Despesas:</strong> ${formatBRL(totalSai)} | <strong>Saldo:</strong> ${formatBRL(saldo)}</p>
        <p><strong>Fundo Pró-Terreno:</strong> ${formatBRL(terreno)} / ${formatBRL(fundoTerrenoMeta)}</p>
        <table><thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Valor</th></tr></thead>
        <tbody>${items.map((c) => `<tr><td>${escapeHtml(c.data)}</td><td>${escapeHtml(c.tipo)}</td><td>${escapeHtml(c.categoria)}</td><td>${escapeHtml(c.descricao)}</td><td>${formatBRL(c.valor)}</td></tr>`).join('')}</tbody></table>
        <script>window.onload=()=>window.print();</script>
      </body></html>
    `);
    win.document.close();
    showToast('Janela de impressão/PDF do balancete aberta.');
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
