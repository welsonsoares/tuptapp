import { icons } from '../utils/icons.js';
import { escapeHtml, formatCompetencia, formatDateBR, formatDayMonthPill, formatHorarioEvento, shiftCompetencia } from '../utils/format.js';
import { store } from '../store.js';
import { supabaseService } from '../services/supabase.service.js';
import { closeModal, openModal, showToast } from '../components/shell.js';
import { router } from '../router.js';
import { selectFilaGiraSession } from './fila-gira.view.js';

function renderCalendarEventForm(event = null) {
  const isEditing = Boolean(event);
  const tipo = event?.tipo || 'gira';
  const visibilidade = event?.visibilidade || 'publico';
  const imageRatio = event?.imagemProporcao === '1:1' ? '1:1' : '16:9';
  const imageUrl = event?.imagemUrl || '';
  const queueSession = event
    ? store.getFilaGiraSessoes().find((session) => session.eventoId === event.id)
    : null;
  const cambonos = store.state.mediums.filter(
    (medium) => medium.role === 'medium' && medium.status === 'ativo'
  );
  const cambonoOptions = cambonos
    .map(
      (medium) =>
        `<option value="${escapeHtml(medium.id)}">${escapeHtml(medium.nome)}</option>`
    )
    .join('');
  const queueOption = queueSession
    ? `<div class="calendar-queue-existing card-soft">
        <strong>Fila da Consulência criada</strong>
        <span>${escapeHtml(queueSession.horaAbertura || '--:--')}–${escapeHtml(queueSession.horaFechamento || '--:--')} · Cambono: ${escapeHtml(cambonos.find((medium) => medium.id === queueSession.cambonoId)?.nome || 'Responsável selecionado')}</span>
      </div>`
    : `<section class="calendar-queue-setup">
        <label class="calendar-queue-toggle" for="ev-create-queue">
          <input id="ev-create-queue" type="checkbox" ${cambonos.length ? '' : 'disabled'} />
          <span>
            <strong>Criar Fila da Consulencia</strong>
            <small>Agende os horários e escolha o cambono responsável.</small>
          </span>
        </label>
        ${
          cambonos.length
            ? `<div class="calendar-queue-fields" id="ev-queue-fields" hidden>
                <div class="input-group">
                  <label class="input-label" for="ev-queue-open">Horário de abertura da fila *</label>
                  <div class="input-box"><input id="ev-queue-open" type="time" step="60" lang="pt-BR" /></div>
                </div>
                <div class="input-group">
                  <label class="input-label" for="ev-queue-close">Horário de fechamento da fila *</label>
                  <div class="input-box"><input id="ev-queue-close" type="time" step="60" lang="pt-BR" /></div>
                </div>
                <div class="input-group">
                  <label class="input-label" for="ev-queue-cambono">Selecionar Cambono *</label>
                  <div class="input-box">
                    <select id="ev-queue-cambono">
                      <option value="">Selecione o médium responsável</option>
                      ${cambonoOptions}
                    </select>
                  </div>
                </div>
              </div>`
            : '<small class="calendar-queue-warning">Cadastre ou ative um médium antes de criar a fila.</small>'
        }
      </section>`;

  return `
    <form id="calendar-event-form" class="login-form">
      <div class="input-group">
        <label class="input-label" for="ev-titulo">Título do Evento *</label>
        <div class="input-box"><input id="ev-titulo" type="text" value="${escapeHtml(event?.titulo || '')}" placeholder="Ex.: Gira de Caboclos" required /></div>
      </div>
      <div class="input-group">
        <label class="input-label" for="ev-data">Data *</label>
        <div class="input-box"><input id="ev-data" type="date" value="${escapeHtml(event?.data || `${store.state.selectedCalendarMonth}-15`)}" required /></div>
      </div>
      <section class="calendar-event-image-field">
        <label class="input-label" for="ev-image">Imagem do Evento (opcional)</label>
        <input id="ev-image" type="file" accept="image/jpeg,image/png,image/webp" />
        <small>JPG, PNG ou WEBP, até 5 MB. Imagens são exibidas somente em eventos públicos.</small>
        <label class="input-label" for="ev-image-ratio">Formato de exibição</label>
        <select id="ev-image-ratio">
          <option value="16:9" ${imageRatio === '16:9' ? 'selected' : ''}>Horizontal — 16:9</option>
          <option value="1:1" ${imageRatio === '1:1' ? 'selected' : ''}>Quadrado — 1:1</option>
        </select>
        <div class="calendar-event-image-preview" data-ratio="${imageRatio}">
          <img id="ev-image-preview" src="${escapeHtml(imageUrl)}" alt="Prévia da imagem do evento" ${imageUrl ? '' : 'hidden'} />
          <span id="ev-image-placeholder" ${imageUrl ? 'hidden' : ''}>A prévia da imagem aparecerá aqui</span>
        </div>
      </section>
      ${queueOption}
      ${
        isEditing
          ? `
        <div class="input-group">
          <label class="input-label" for="ev-horario">Horário e abertura dos portões</label>
          <div class="input-box"><input id="ev-horario" type="text" value="${escapeHtml(event.horario || '')}" placeholder="19:00 · Portões às 18:30" /></div>
        </div>
      `
          : `
        <div class="input-group">
          <label class="input-label" for="ev-horario">Horário de início (24 h)</label>
          <div class="input-box"><input id="ev-horario" type="time" step="60" lang="pt-BR" placeholder="19:00" /></div>
        </div>
        <div class="input-group">
          <label class="input-label" for="ev-portoes">Abertura dos portões (24 h, opcional)</label>
          <div class="input-box"><input id="ev-portoes" type="time" step="60" lang="pt-BR" placeholder="18:30" /></div>
        </div>
      `
      }
      <div class="input-group">
        <label class="input-label" for="ev-tipo">Tipo</label>
        <div class="input-box">
          <select id="ev-tipo">
            <option value="gira" ${tipo === 'gira' ? 'selected' : ''}>Gira</option>
            <option value="reuniao" ${tipo === 'reuniao' ? 'selected' : ''}>Reunião</option>
            <option value="evento" ${tipo === 'evento' ? 'selected' : ''}>Evento / Festa</option>
          </select>
        </div>
      </div>
      <div class="input-group">
        <label class="input-label" for="ev-visibilidade">Visibilidade</label>
        <div class="input-box">
          <select id="ev-visibilidade">
            <option value="publico" ${visibilidade === 'publico' ? 'selected' : ''}>Público (Consulentes e Médiuns)</option>
            <option value="mediuns" ${visibilidade === 'mediuns' ? 'selected' : ''}>Interno (Apenas Médiuns Ativos)</option>
          </select>
        </div>
      </div>
      <div class="input-group">
        <label class="input-label" for="ev-descricao">Descrição</label>
        <div class="input-box input-box--textarea"><textarea id="ev-descricao" placeholder="Orientações e detalhes...">${escapeHtml(event?.descricao || '')}</textarea></div>
      </div>
      <button type="submit" class="btn-primary btn-primary--centered">${isEditing ? 'Salvar Alterações' : 'Salvar Evento'}</button>
    </form>
  `;
}

function bindCalendarEventForm(root, close, event = null) {
  const imageInput = root.querySelector('#ev-image');
  const imageRatio = root.querySelector('#ev-image-ratio');
  const imagePreview = root.querySelector('.calendar-event-image-preview');
  const imagePreviewElement = root.querySelector('#ev-image-preview');
  const imagePlaceholder = root.querySelector('#ev-image-placeholder');
  let previewObjectUrl = '';
  const revokePreviewObjectUrl = () => {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = '';
    }
  };
  imageRatio?.addEventListener('change', () => {
    if (imagePreview) imagePreview.dataset.ratio = imageRatio.value;
  });
  imageInput?.addEventListener('change', () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Selecione uma imagem JPG, PNG ou WEBP.');
      imageInput.value = '';
      return;
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      showToast('A imagem do evento deve ter até 5 MB.');
      imageInput.value = '';
      return;
    }
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(file);
    imagePreviewElement.src = previewObjectUrl;
    imagePreviewElement.hidden = false;
    imagePlaceholder.hidden = true;
  });

  const queueToggle = root.querySelector('#ev-create-queue');
  const queueFields = root.querySelector('#ev-queue-fields');
  const queueInputs = [
    root.querySelector('#ev-queue-open'),
    root.querySelector('#ev-queue-close'),
    root.querySelector('#ev-queue-cambono')
  ].filter(Boolean);
  const updateQueueFields = () => {
    const enabled = Boolean(queueToggle?.checked);
    if (queueFields) queueFields.hidden = !enabled;
    queueInputs.forEach((input) => {
      input.required = enabled;
    });
  };
  queueToggle?.addEventListener('change', updateQueueFields);
  updateQueueFields();

  root.querySelector('#calendar-event-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitButton = form.querySelector('[type="submit"]');
    const inicio = form.querySelector('#ev-horario').value;
    const portoes = form.querySelector('#ev-portoes')?.value;
    const values = {
      titulo: form.querySelector('#ev-titulo').value,
      data: form.querySelector('#ev-data').value,
      horario: event ? inicio : inicio && portoes ? `${inicio} · Portões às ${portoes}` : inicio,
      tipo: form.querySelector('#ev-tipo').value,
      visibilidade: form.querySelector('#ev-visibilidade').value,
      descricao: form.querySelector('#ev-descricao').value,
      imagemFile: imageInput?.files?.[0] || null,
      imagemProporcao: imageRatio?.value || '16:9'
    };

    let queueConfig = null;
    if (queueToggle?.checked) {
      const horaAbertura = root.querySelector('#ev-queue-open')?.value || '';
      const horaFechamento = root.querySelector('#ev-queue-close')?.value || '';
      const cambonoId = root.querySelector('#ev-queue-cambono')?.value || '';
      if (horaAbertura >= horaFechamento) {
        showToast('O fechamento da fila deve ser posterior à abertura.');
        return;
      }
      queueConfig = { horaAbertura, horaFechamento, cambonoId };
    }

    submitButton.disabled = true;
    try {
      const result = event
        ? await supabaseService.updateCalendarEvent(event.id, values)
        : await supabaseService.createCalendarEvent(values);
      if (!result.ok) {
        showToast(`Erro: ${result.error}`);
        return;
      }

      let queueResult = null;
      if (queueConfig) {
        queueResult = await supabaseService.saveFilaGiraSession({
          ...queueConfig,
          eventoId: result.record.id,
          titulo: result.record.titulo,
          data: result.record.data
        });
      }
      close();
      router.render();
      if (result.warning) {
        showToast(result.warning);
      } else if (queueResult && !queueResult.ok) {
        showToast(`Evento salvo, mas a fila não foi criada: ${queueResult.error}. Edite o evento para tentar novamente.`);
      } else if (queueResult?.localOnlyWarning) {
        showToast('Evento e fila salvos neste dispositivo; não foram sincronizados com o Supabase.');
      } else {
        showToast(event ? 'Evento atualizado no calendário!' : 'Evento publicado no calendário!');
      }
    } catch (error) {
      showToast(`Não foi possível salvar o evento: ${error.message || 'Tente novamente.'}`);
      } finally {
      submitButton.disabled = false;
    }
  });
  return revokePreviewObjectUrl;
}

function openCalendarEventEditor(event) {
  let cleanupPreview = null;
  openModal({
    title: 'Editar Evento do Calendário',
    bodyHtml: renderCalendarEventForm(event),
    onMount: (root, close) => {
      cleanupPreview = bindCalendarEventForm(root, close, event);
    },
    onClose: () => cleanupPreview?.()
  });
}

function openCalendarEventDeleteConfirmation(event) {
  openModal({
    title: 'Excluir Evento',
    bodyHtml: `
      <div class="list-stack">
        <p>Deseja excluir <strong>${escapeHtml(event.titulo)}</strong> do calendário da casa? Esta ação não pode ser desfeita.</p>
        <div class="calendar-event-modal-actions">
          <button type="button" class="btn-secondary" data-close-modal>Cancelar</button>
          <button type="button" class="btn-chip calendar-event-delete-btn" id="btn-confirm-delete-event">Excluir Evento</button>
        </div>
      </div>
    `,
    onMount: (root, close) => {
      root.querySelector('#btn-confirm-delete-event')?.addEventListener('click', async (e) => {
        const button = e.currentTarget;
        button.disabled = true;
        const result = await supabaseService.deleteCalendarEvent(event.id);
        if (!result.ok) {
          button.disabled = false;
          showToast(`Erro: ${result.error}`);
          return;
        }

        close();
        router.render();
        showToast(result.warning || 'Evento excluído do calendário.');
      });
    }
  });
}

export function renderCalendarView() {
  const ym = store.state.selectedCalendarMonth;
  const [year, month] = ym.split('-').map(Number);
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const isActive = store.isActiveUser();
  const isAdmin = store.state.user?.perfil === 'admin';
  const visibleEvents = store.state.eventos.filter(
    (ev) => (ev.visibilidade || 'publico') === 'publico' || isActive
  );
  const monthEvents = visibleEvents.filter((ev) => ev.data.startsWith(ym));
  const eventByDay = new Map();
  monthEvents.forEach((ev) => {
    const dayNum = Number(ev.data.split('-')[2]);
    eventByDay.set(dayNum, ev);
  });

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push(`<span class="calendar-day calendar-day--empty"></span>`);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const ev = eventByDay.get(d);
    const typeClass = ev ? (ev.tipo === 'reuniao' ? 'calendar-day--reuniao' : 'calendar-day--gira') : '';
    const selectedClass = store.state.selectedCalendarDay === d ? 'calendar-day--selected' : '';
    cells.push(`
      <button type="button" class="calendar-day ${typeClass} ${selectedClass}" data-cal-day="${d}">
        ${d}
      </button>
    `);
  }

  return `
    <div class="page-pad">
      <h1 class="screen-heading">
        <span style="color:var(--brand-brown);display:inline-flex">${icons.calendar}</span>
        <span>Calendário da Casa</span>
      </h1>

      <div class="two-col-desktop">
        <div class="card">
          <div class="calendar-month-bar">
            <button type="button" class="month-arrow-btn" id="cal-prev-month" aria-label="Mês anterior">
              ${icons.chevronLeft}
            </button>
            <span class="calendar-month-title">${formatCompetencia(ym)}</span>
            <button type="button" class="month-arrow-btn" id="cal-next-month" aria-label="Próximo mês">
              ${icons.chevronRight}
            </button>
          </div>

          <div class="calendar-weekdays">
            <span>D</span><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span>
          </div>

          <div class="calendar-days">
            ${cells.join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          <h2 class="section-title">
            <span class="section-title-left">${icons.clock} Próximos Eventos</span>
            ${isAdmin ? `<button type="button" class="btn-secondary" id="btn-new-event" style="min-height:34px;padding:6px 12px;font-size:0.78rem">${icons.plus} Novo Evento</button>` : ''}
          </h2>

          <div class="event-list">
            ${
              monthEvents.length > 0
                ? monthEvents
                    .map((ev) => {
                      const pill = formatDayMonthPill(ev.data);
                      const pillClass = ev.tipo === 'reuniao' ? 'event-date-pill--brown' : '';
                      return `
                <button type="button" class="event-card" data-event-id="${escapeHtml(ev.id)}">
                  <div class="event-date-pill ${pillClass}">
                    <strong>${pill.day}</strong>
                    <span>${pill.month}</span>
                  </div>
                  <div class="event-info">
                    <h4>${escapeHtml(ev.titulo)}</h4>
                    <p>${escapeHtml(formatHorarioEvento(ev.horario))}</p>
                  </div>
                  <span style="color:var(--text-secondary)">${icons.arrowRight}</span>
                </button>
              `;
                    })
                    .join('')
                : `<div class="card-soft" style="font-size:0.86rem;color:var(--text-secondary)">Nenhum evento programado para este mês.</div>`
            }
          </div>
        </div>
      </div>

      ${
        isActive
          ? `
        <div class="card" style="display:flex;flex-direction:column;gap:12px;margin-top:8px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <h2 class="section-title" style="margin:0">
              <span class="section-title-left">${icons.sparkles} Escala de Limpeza &amp; Voluntários (Quartas e Sábados · 13h)</span>
            </h2>
            ${isAdmin ? `<button type="button" class="btn-chip btn-chip--primary" id="btn-new-escala">${icons.plus} Nova Escala</button>` : ''}
          </div>

          <div class="responsive-cards-grid">
            ${
              (store.state.escalasLimpeza || []).length > 0
                ? (store.state.escalasLimpeza || [])
                    .map(
                      (esc) => `
                  <div class="card-soft" style="display:flex;flex-direction:column;gap:6px">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                      <strong>${formatDateBR(esc.data)} · ${escapeHtml(esc.turno)}</strong>
                      <button type="button" class="btn-link" data-share-escala="${escapeHtml(esc.id)}" style="font-size:0.76rem">WhatsApp</button>
                    </div>
                    <div style="font-size:0.82rem;color:var(--brand-brown-dark)"><strong>Setor:</strong> ${escapeHtml(esc.setor)}</div>
                    <div style="font-size:0.82rem;color:var(--text-primary)"><strong>Escalados:</strong> ${escapeHtml((esc.voluntarios || []).join(', '))}</div>
                    ${esc.observacoes ? `<div style="font-size:0.76rem;color:var(--text-secondary)">${escapeHtml(esc.observacoes)}</div>` : ''}
                  </div>
                `
                    )
                    .join('')
                : `<div class="empty-state-box">Nenhuma escala de limpeza publicada ainda.</div>`
            }
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;
}

export function bindCalendarEvents(container) {

  container.querySelectorAll('[data-share-escala]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const esc = (store.state.escalasLimpeza || []).find((item) => item.id === btn.dataset.shareEscala);
      if (!esc) return;
      const text = `*Escala de Limpeza T.U.P.T.A.*\nData: ${formatDateBR(esc.data)} (${esc.turno})\nSetor: ${esc.setor}\nVoluntários: ${(esc.voluntarios || []).join(', ')}\n_${esc.observacoes || 'Seguir o Passo a Passo de Limpeza da casa.'}_`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    });
  });

  container.querySelector('#btn-new-escala')?.addEventListener('click', () => {
    openModal({
      title: 'Publicar Escala de Limpeza / Voluntários',
      bodyHtml: `
        <form id="new-escala-form" class="login-form">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="input-group">
              <label class="input-label">Data *</label>
              <div class="input-box"><input id="esc-data" type="date" required /></div>
            </div>
            <div class="input-group">
              <label class="input-label">Turno *</label>
              <div class="input-box"><input id="esc-turno" type="text" value="Sábado · 13h00" required /></div>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Setor da Casa *</label>
            <div class="input-box"><input id="esc-setor" type="text" value="Congá, Tronqueira e Salão Principal" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Voluntários Escalados (separados por vírgula) *</label>
            <div class="input-box"><input id="esc-voluntarios" type="text" placeholder="Ex.: Ana Clara, Carlos Eduardo" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Observações</label>
            <div class="input-box"><input id="esc-obs" type="text" value="Seguir ordem da Apostila 3 (do Congá para a entrada)." /></div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Salvar Escala</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#new-escala-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const res = await supabaseService.createEscalaLimpeza({
            data: root.querySelector('#esc-data').value,
            turno: root.querySelector('#esc-turno').value,
            setor: root.querySelector('#esc-setor').value,
            voluntarios: root.querySelector('#esc-voluntarios').value,
            observacoes: root.querySelector('#esc-obs').value
          });
          close();
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          router.render();
          showToast('Escala de limpeza publicada!');
        });
      }
    });
  });

  container.querySelector('#btn-new-event')?.addEventListener('click', () => {
    let cleanupPreview = null;
    openModal({
      title: 'Novo Evento no Calendário',
      bodyHtml: renderCalendarEventForm(),
      onMount: (root, close) => {
        cleanupPreview = bindCalendarEventForm(root, close);
      },
      onClose: () => cleanupPreview?.()
    });
  });

  container.querySelector('#cal-prev-month')?.addEventListener('click', () => {
    const nextYm = shiftCompetencia(store.state.selectedCalendarMonth, -1);
    const [y, m] = nextYm.split('-').map(Number);
    const maxDays = new Date(y, m, 0).getDate();
    store.state.selectedCalendarMonth = nextYm;
    if (store.state.selectedCalendarDay > maxDays) store.state.selectedCalendarDay = maxDays;
    store.save();
    router.render();
  });

  container.querySelector('#cal-next-month')?.addEventListener('click', () => {
    const nextYm = shiftCompetencia(store.state.selectedCalendarMonth, 1);
    const [y, m] = nextYm.split('-').map(Number);
    const maxDays = new Date(y, m, 0).getDate();
    store.state.selectedCalendarMonth = nextYm;
    if (store.state.selectedCalendarDay > maxDays) store.state.selectedCalendarDay = maxDays;
    store.save();
    router.render();
  });

  container.querySelectorAll('[data-cal-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.state.selectedCalendarDay = Number(btn.dataset.calDay);
      store.save();
      router.render();
    });
  });

  container.querySelectorAll('[data-event-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = store.state.eventos.find((item) => item.id === btn.dataset.eventId);
      if (!ev) return;
      const isAdmin = store.state.user?.perfil === 'admin';
      const queueSession = store.getFilaGiraSessoes().find((session) => session.eventoId === ev.id);
      openModal({
        title: ev.titulo,
        bodyHtml: `
          <div class="list-stack">
            <div class="card-soft">
              <strong>Data:</strong> ${formatDateBR(ev.data)}<br />
              <strong>Horário:</strong> ${escapeHtml(formatHorarioEvento(ev.horario))}
            </div>
            <p style="margin:0;font-size:0.9rem;line-height:1.5;color:var(--text-secondary)">${escapeHtml(ev.descricao)}</p>
            ${
              queueSession
                ? `<button type="button" class="btn-primary" id="btn-calendar-event-queue">
                    ${icons.queue}<span>Acessar Fila da Consulência</span>
                  </button>`
                : ''
            }
            ${
              isAdmin
                ? `
              <div class="calendar-event-modal-actions">
                <button type="button" class="btn-secondary" id="btn-edit-calendar-event">
                  ${icons.pen}
                  <span>Editar Evento</span>
                </button>
                <button type="button" class="btn-secondary calendar-event-delete-btn" id="btn-delete-calendar-event">
                  ${icons.trash}
                  <span>Excluir Evento</span>
                </button>
              </div>
            `
                : ''
            }
          </div>
        `,
        onMount: (root) => {
          root.querySelector('#btn-calendar-event-queue')?.addEventListener('click', () => {
            closeModal();
            selectFilaGiraSession(queueSession.id);
            router.navigate('fila-gira');
          });
          root.querySelector('#btn-edit-calendar-event')?.addEventListener('click', () => {
            openCalendarEventEditor(ev);
          });
          root.querySelector('#btn-delete-calendar-event')?.addEventListener('click', () => {
            openCalendarEventDeleteConfirmation(ev);
          });
        }
      });
    });
  });
}
