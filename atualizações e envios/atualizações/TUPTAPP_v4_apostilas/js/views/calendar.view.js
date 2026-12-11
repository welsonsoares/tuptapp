import { icons } from '../utils/icons.js';
import { formatCompetencia, formatDateBR, formatDayMonthPill, shiftCompetencia } from '../utils/format.js';
import { store } from '../store.js';
import { supabaseService } from '../services/supabase.service.js';
import { openModal, showToast } from '../components/shell.js';
import { router } from '../router.js';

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
                <button type="button" class="event-card" data-event-id="${ev.id}">
                  <div class="event-date-pill ${pillClass}">
                    <strong>${pill.day}</strong>
                    <span>${pill.month}</span>
                  </div>
                  <div class="event-info">
                    <h4>${ev.titulo}</h4>
                    <p>${ev.horario}</p>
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
    </div>
  `;
}

export function bindCalendarEvents(container) {

  container.querySelector('#btn-new-event')?.addEventListener('click', () => {
    openModal({
      title: 'Novo Evento no Calendário',
      bodyHtml: `
        <form id="new-event-form" class="login-form">
          <div class="input-group">
            <label class="input-label">Título do Evento *</label>
            <div class="input-box"><input id="ev-titulo" type="text" placeholder="Ex.: Gira de Caboclos" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Data *</label>
            <div class="input-box"><input id="ev-data" type="date" value="${store.state.selectedCalendarMonth}-15" required /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Horário</label>
            <div class="input-box"><input id="ev-horario" type="text" placeholder="Ex.: A partir das 19h" /></div>
          </div>
          <div class="input-group">
            <label class="input-label">Tipo</label>
            <div class="input-box">
              <select id="ev-tipo">
                <option value="gira">Gira</option>
                <option value="reuniao">Reunião</option>
                <option value="evento">Evento / Festa</option>
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Visibilidade</label>
            <div class="input-box">
              <select id="ev-visibilidade">
                <option value="publico">Público (Consulentes e Médiuns)</option>
                <option value="mediuns">Interno (Apenas Médiuns Ativos)</option>
              </select>
            </div>
          </div>
          <div class="input-group">
            <label class="input-label">Descrição</label>
            <div class="input-box input-box--textarea"><textarea id="ev-descricao" placeholder="Orientações e detalhes..."></textarea></div>
          </div>
          <button type="submit" class="btn-primary btn-primary--centered">Salvar Evento</button>
        </form>
      `,
      onMount: (root, close) => {
        root.querySelector('#new-event-form')?.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const res = await supabaseService.createCalendarEvent({
            titulo: root.querySelector('#ev-titulo').value,
            data: root.querySelector('#ev-data').value,
            horario: root.querySelector('#ev-horario').value,
            tipo: root.querySelector('#ev-tipo').value,
            visibilidade: root.querySelector('#ev-visibilidade').value,
            descricao: root.querySelector('#ev-descricao').value
          });
          close();
          if (!res.ok) {
            showToast(`Erro: ${res.error}`);
            return;
          }
          router.render();
          showToast('Evento publicado no calendário!');
        });
      }
    });
  });

  container.querySelector('#cal-prev-month')?.addEventListener('click', () => {
    store.state.selectedCalendarMonth = shiftCompetencia(store.state.selectedCalendarMonth, -1);
    store.save();
    router.render();
  });

  container.querySelector('#cal-next-month')?.addEventListener('click', () => {
    store.state.selectedCalendarMonth = shiftCompetencia(store.state.selectedCalendarMonth, 1);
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
      openModal({
        title: ev.titulo,
        bodyHtml: `
          <div class="list-stack">
            <div class="card-soft">
              <strong>Data:</strong> ${formatDateBR(ev.data)}<br />
              <strong>Horário:</strong> ${ev.horario}
            </div>
            <p style="margin:0;font-size:0.9rem;line-height:1.5;color:var(--text-secondary)">${ev.descricao}</p>
          </div>
        `
      });
    });
  });
}
