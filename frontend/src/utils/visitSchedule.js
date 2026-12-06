// Match Django's TIME_ZONE for board-day queries, independent of the device zone.
const boardDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit',
});

const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export function kyivBoardDay(value = new Date()) {
  const date = parseDate(value);
  if (!date) return '';
  const { year, month, day } = Object.fromEntries(
    boardDateFormat.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${year}-${month}-${day}`;
}

export function visitBoardDay(visit) {
  return kyivBoardDay(visit?.scheduled_datetime || visit?.created_at || null);
}

export function visitScheduleLabel(visit, timeOnly = false) {
  const date = parseDate(visit?.scheduled_datetime);
  if (!date) return 'Не заплановано';
  const time = { hour: '2-digit', minute: '2-digit' };
  return timeOnly ? date.toLocaleTimeString('uk-UA', time) :
    date.toLocaleString('uk-UA', { ...time, day: '2-digit', month: 'short', year: 'numeric' });
}
