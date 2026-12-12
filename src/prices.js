export const HOUR = 60 * 60 * 1000;
export const AREAS = ['DK1', 'DK2'];
export const TIME_ZONE = 'Europe/Copenhagen';

const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});
const hourFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE, hour: '2-digit', hourCycle: 'h23',
});

export const dayOf = time => dayFormat.format(time);
export const hourOf = time => Number(hourFormat.format(time));

export function nextDay(day) {
  return new Date(Date.parse(day) + 24 * HOUR).toISOString().slice(0, 10);
}

export function priceView(hours, area, now) {
  const today = dayOf(now);
  const tomorrow = nextDay(today);
  const todayHours = hours.filter(row => dayOf(row.time) === today);
  const tomorrowHours = hours.filter(row =>
    dayOf(row.time) === tomorrow && hourOf(row.time) < 14
  );
  const points = [...todayHours, ...tomorrowHours].map(row => ({
    time: row.time,
    price: row[area],
  }));
  const current = points.findIndex(row => row.time <= now && now < row.time + HOUR);
  const average = todayHours.length
    ? todayHours.reduce((sum, row) => sum + row[area], 0) / todayHours.length
    : null;

  return { points, current, average, dayLength: todayHours.length };
}

export function validCache(data) {
  return Number.isFinite(data?.updated) && Array.isArray(data.hours) && data.hours.length > 0 &&
    data.hours.every((row, i) =>
      Number.isSafeInteger(row?.time) && row.time % HOUR === 0 &&
      (i === 0 || data.hours[i - 1].time + HOUR === row.time) &&
      AREAS.every(area => Number.isFinite(row[area]))
    );
}
