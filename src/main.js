import './style.css';
import { HOUR, TIME_ZONE, dayOf, hourOf, priceView, validCache } from './prices.js';
import { renderChart } from './chart.js';

const storageKey = 'elpriser:hours:v1';
const dateFormat = new Intl.DateTimeFormat('da-DK', {
  timeZone: TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long',
});
const updatedFormat = new Intl.DateTimeFormat('da-DK', {
  timeZone: TIME_ZONE, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const find = selector => document.querySelector(selector);
const refresh = find('#refresh');
const status = find('#status');
const chart = find('#chart');
const areaButtons = document.querySelectorAll('[data-area]');
let area = 'DK1';
let cache;
let lastAttempt = 0;
let failed = false;

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (validCache(saved)) cache = saved;
} catch {
  // Storage may be disabled in the tablet browser.
}

for (const button of areaButtons) {
  button.addEventListener('click', () => {
    area = button.dataset.area;
    render();
  });
}

refresh.addEventListener('click', loadPrices);
document.addEventListener('visibilitychange', tick);
window.addEventListener('pageshow', tick);
window.addEventListener('online', loadPrices);
new ResizeObserver(drawChart).observe(chart);

function formatPrice(price) {
  return price == null ? '—' : price.toFixed(2).replace('.', ',');
}

function interval(record) {
  if (!record) return '—';
  const clock = time => String(hourOf(time)).padStart(2, '0') + '.00';
  return `${clock(record.time)}–${clock(record.time + HOUR)}`;
}

function drawChart() {
  const view = priceView(cache?.hours ?? [], area, Date.now());
  if (view.current < 0) {
    chart.textContent = failed ? 'Kunne ikke hente dagens priser.' : 'Afventer dagens priser…';
    return;
  }
  renderChart(chart, view, formatPrice);
}

function render() {
  const now = Date.now();
  const { points, current, average, dayLength } = priceView(cache?.hours ?? [], area, now);
  const next = current >= 0 ? points[current + 1] : null;
  const hasTomorrow = points.length > dayLength;
  for (const button of areaButtons) {
    button.setAttribute('aria-pressed', String(area === button.dataset.area));
  }
  find('#date').textContent = dateFormat.format(now);
  find('#current-price').textContent = formatPrice(points[current]?.price);
  find('#current-window').textContent = interval(points[current]);
  find('#next-price').textContent = formatPrice(next?.price);
  find('#next-window').textContent = interval(next);
  find('#average-price').textContent = formatPrice(average);
  find('#range').textContent = hasTomorrow ? 'I dag og i morgen til kl. 14' : 'I dag';
  find('#extremes').textContent = '';
  if (current >= 0) {
    const prices = points.map(row => row.price);
    find('#extremes').innerHTML = `
      <span>Lavest <b>${formatPrice(Math.min(...prices))}</b></span>
      <span>Højest <b>${formatPrice(Math.max(...prices))}</b></span>`;
  }
  if (failed) {
    status.textContent = current < 0 ? 'Prøver igen om 5 min.' : 'Viser gemte priser';
  } else if (current < 0) {
    status.textContent = 'Henter priser…';
  } else if (!hasTomorrow) {
    status.textContent = hourOf(now) < 14 ? 'Nye priser kl. 14' : 'Afventer morgendagens priser';
  } else {
    status.textContent = 'Opdateret ' + updatedFormat.format(cache.updated);
  }
  drawChart();
}

async function loadPrices() {
  if (refresh.disabled) return;
  refresh.disabled = true;
  lastAttempt = Date.now();
  try {
    const response = await fetch('/prices.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!validCache(data)) throw new Error('Ugyldige prisdata');
    if (!cache || data.updated >= cache.updated) {
      cache = data;
      try {
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch {
        // Keep the in-memory copy if browser storage is unavailable.
      }
    }
    failed = false;
  } catch {
    failed = true;
  } finally {
    refresh.disabled = false;
    render();
  }
}

function tick() {
  if (document.hidden) return;
  render();
  const now = Date.now();
  const last = cache?.hours.at(-1)?.time;
  const missingToday = last == null || last + HOUR <= now;
  const waiting = hourOf(now) >= 14 && !missingToday && dayOf(last) === dayOf(now);
  const crossedRefresh = dayOf(lastAttempt) !== dayOf(now) || hourOf(lastAttempt) < 14;
  if ((waiting && crossedRefresh) ||
      ((failed || missingToday || waiting) && now - lastAttempt >= 5 * 60000)) {
    void loadPrices();
  }
}

function scheduleMinute() {
  setTimeout(() => {
    tick();
    scheduleMinute();
  }, 60000 - Date.now() % 60000);
}

render();
void loadPrices();
scheduleMinute();
