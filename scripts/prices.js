import { mkdir, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AREAS, dayOf, hourOf, HOUR, nextDay } from '../src/prices.js';

const QUARTER = HOUR / 4;
const VAT = 1.25;

function midnight(day) {
  // Danish midnight falls one or two hours before UTC midnight, even on DST days.
  const summer = Date.parse(day) - 2 * HOUR;
  return dayOf(summer) === day ? summer : summer + HOUR;
}

export function buildCache(records, start, end, updated) {
  const quarters = new Map();
  for (const { TimeUTC, PriceArea, DayAheadPriceDKK } of records) {
    const time = Date.parse(TimeUTC.endsWith('Z') ? TimeUTC : TimeUTC + 'Z');
    const key = PriceArea + time;
    if (!Number.isFinite(DayAheadPriceDKK) || quarters.has(key)) {
      throw new Error(`Ugyldig eller gentaget pris for ${PriceArea} kl. ${TimeUTC} UTC`);
    }
    quarters.set(key, DayAheadPriceDKK);
  }

  const hours = [];
  const until = midnight(end);
  for (let time = midnight(start); time < until; time += HOUR) {
    const row = { time };
    for (const area of AREAS) {
      let sum = 0;
      for (let i = 0; i < 4; i++) {
        const quarter = time + i * QUARTER;
        const price = quarters.get(area + quarter);
        if (price === undefined) {
          throw new Error(`Mangler pris for ${area} ${new Date(quarter).toISOString()}`);
        }
        sum += price;
      }
      row[area] = (sum / 4) * VAT / 1000;
    }
    hours.push(row);
  }
  return { updated, hours };
}

async function updatePrices() {
  const now = Date.now();
  const start = dayOf(now);
  const tomorrow = nextDay(start);
  const end = hourOf(now) >= 14 ? nextDay(tomorrow) : tomorrow;
  const params = new URLSearchParams({
    start, end, limit: '500', sort: 'TimeUTC ASC',
    filter: JSON.stringify({ PriceArea: AREAS }),
  });
  const response = await fetch(`https://api.energidataservice.dk/dataset/DayAheadPrices?${params}`, {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Energi Data Service svarede med HTTP ${response.status}`);
  const { records } = await response.json();
  const cache = buildCache(records, start, end, Date.now());
  await mkdir('public', { recursive: true });
  const temp = `public/prices.json.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(cache));
  await rename(temp, 'public/prices.json');
  console.log(`Gemte ${cache.hours.length} timepriser for Vest og Øst fra ${start}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await updatePrices();
}
