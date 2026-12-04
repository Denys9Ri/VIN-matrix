const dateFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

export function visitDateTimeDisplay(type, value) {
  const raw = String(value || '');
  if (type === 'date') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const date = new Date(raw + 'T12:00:00Z');
      if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === raw) {
        return dateFormatter.format(date);
      }
    }
    return 'Оберіть дату';
  }
  if (type === 'time') {
    return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(raw)
      ? raw.slice(0, 5) : 'Оберіть час';
  }
  return raw;
}
