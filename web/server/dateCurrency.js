const MS_PER_DAY = 86_400_000;

export function todayEpochDay() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_PER_DAY);
}

export function currentYearMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function isoDateToEpochDay(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!match) return todayEpochDay();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function epochDayToIsoDate(epochDay) {
  const d = new Date(Number(epochDay) * MS_PER_DAY);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function epochDayToBrDate(epochDay) {
  const d = new Date(Number(epochDay) * MS_PER_DAY);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${day}/${m}/${y}`;
}

export function monthBoundsEpochDays(yearMonth) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(yearMonth || '').trim());
  const now = new Date();
  const year = match ? Number(match[1]) : now.getFullYear();
  const month = match ? Number(match[2]) : now.getMonth() + 1;
  const start = Math.floor(Date.UTC(year, month - 1, 1) / MS_PER_DAY);
  const end = Math.floor(Date.UTC(year, month, 0) / MS_PER_DAY);
  return { start, end, yearMonth: `${year}-${String(month).padStart(2, '0')}` };
}

export function lastNYearMonths(anchorYearMonth, count = 6) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(anchorYearMonth || '').trim());
  const now = new Date();
  let year = match ? Number(match[1]) : now.getFullYear();
  let month = match ? Number(match[2]) : now.getMonth() + 1;

  const list = [];
  for (let i = count - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(year, month - 1 - i, 1));
    const ym = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const shortNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    list.push({
      yearMonth: ym,
      shortLabel: shortNames[dt.getUTCMonth()],
    });
  }
  return list;
}

export function formatCentsBr(cents) {
  const num = Number(cents || 0) / 100;
  const absFormatted = Math.abs(num).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return cents < 0 ? `-R$ ${absFormatted}` : `R$ ${absFormatted}`;
}
