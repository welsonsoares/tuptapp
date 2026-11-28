import { icons } from '../utils/icons.js';
import { formatCompetencia, formatDateBR, formatDayMonthPill, shiftCompetencia } from '../utils/format.js';
import { store } from '../store.js';
import { openModal } from '../components/shell.js';
import { router } from '../router.js';

export function renderCalendarView() {
  const ym = store.state.selectedCalendarMonth;
  const [year, month] = ym.split('-').map(Number);
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const isActive = store.isActiveUser();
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
