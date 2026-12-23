const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

const MONTHS_SHORT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

export function formatBRL(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(Number(value || 0));
}

export function formatCompetencia(ym) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!match) return String(ym || '—');
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return String(ym || '—');
  return `${MONTHS_PT[month - 1]}/${year}`;
}

export function shiftCompetencia(ym, delta) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!match) return String(ym || '');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = new Date(year, month - 1 + delta, 1);
  const nextMonth = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${nextMonth}`;
}

export function formatDayMonthPill(isoDate) {
  const clean = String(isoDate || '').slice(0, 10);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || !parts[1] || !parts[2] || parts[1] < 1 || parts[1] > 12) {
    return { day: '--', month: '---' };
  }
  const [, month, day] = parts;
  return {
    day: String(day).padStart(2, '0'),
    month: MONTHS_SHORT[month - 1]
  };
}

export function formatDateBR(isoDate) {
  if (!isoDate) return '—';
  const clean = String(isoDate).slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getGreeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/* ---------- Horários em 24 horas (apenas exibição; valores armazenados não são alterados) ---------- */
const pad2 = (n) => String(n).padStart(2, '0');

export function formatHorario24(text) {
  if (text === null || text === undefined) return '';
  let out = String(text);

  // 7 PM, 7:30 pm, 07:00 AM -> 24h
  out = out.replace(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?(?![a-zà-ú])/gi, (m, h, min, ap) => {
    let hour = Number(h);
    const minute = min ? Number(min) : 0;
    if (hour < 1 || hour > 12 || minute > 59) return m;
    const pm = ap.toLowerCase() === 'p';
    if (pm && hour < 12) hour += 12;
    if (!pm && hour === 12) hour = 0;
    return `${pad2(hour)}:${pad2(minute)}`;
  });

  // 19h, 19h30, 19 horas -> 19:00 / 19:30
  out = out.replace(/\b(\d{1,2})\s?h(?:(\d{2}))?(?![a-zà-ú])/gi, (m, h, min) => {
    const hour = Number(h);
    const minute = min ? Number(min) : 0;
    if (hour > 23 || minute > 59) return m;
    return `${pad2(hour)}:${pad2(minute)}`;
  });
  out = out.replace(/\b(\d{1,2})\s+horas?\b/gi, (m, h) => (Number(h) <= 23 ? `${pad2(Number(h))}:00` : m));

  // 7:30 -> 07:30
  out = out.replace(/(^|[^\d:])(\d):(\d{2})(?![\d:])/g, (m, pre, h, min) => `${pre}${pad2(h)}:${min}`);
  return out;
}

// Exibe "Início: 19:00 · Abertura dos portões: 18:30" quando o horário foi cadastrado pelo formulário
export function formatHorarioEvento(text) {
  const norm = formatHorario24(text).trim();
  const m = norm.match(/^(\d{2}:\d{2})(?:\s*·\s*Portões às (\d{2}:\d{2}))?$/);
  if (!m) return norm;
  return m[2] ? `Início: ${m[1]} · Abertura dos portões: ${m[2]}` : `Início: ${m[1]}`;
}
