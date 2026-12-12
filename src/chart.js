import { HOUR, hourOf } from './prices.js';

export function renderChart(chart, { points, current, dayLength }, formatPrice) {
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  const left = 44;
  const right = width - 14;
  const top = 52;
  const bottom = height - 31;
  const step = (right - left) / points.length;
  const x = index => left + index * step;
  const prices = points.map(row => row.price);
  const low = Math.min(0, ...prices);
  const high = Math.max(0.01, ...prices);
  const tickCount = height < 240 ? 3 : 4;
  const tick = Math.ceil((high - low) * 100 / tickCount) / 100;
  const min = Math.floor(low / tick) * tick;
  const max = Math.ceil(high / tick) * tick;
  const y = price => bottom - (price - min) / (max - min) * (bottom - top);
  const hour = time => String(hourOf(time)).padStart(2, '0');
  const end = points.at(-1).time + HOUR;
  const hasTomorrow = points.length > dayLength;

  const grid = [];
  for (let i = 0; i <= Math.round((max - min) / tick); i++) {
    const value = min + i * tick;
    const pos = y(value);
    grid.push(`
      <line x1="${left}" y1="${pos}" x2="${right}" y2="${pos}" class="grid"/>
      <text x="${left - 10}" y="${pos + 4}" text-anchor="end">${formatPrice(value)}</text>`);
  }

  const labels = [];
  const spacing = [2, 3, 4, 6, 8, 12].find(n => step * n >= 42) ?? 12;
  let previous = -Infinity;
  for (const [i, point] of points.entries()) {
    if (hourOf(point.time) % spacing || x(i) - previous < 30 || right - x(i) < 30) continue;
    labels.push(`<text x="${x(i)}" y="${height - 6}">${hour(point.time)}</text>`);
    previous = x(i);
  }
  labels.push(`<text x="${right}" y="${height - 6}">${hour(end)}</text>`);

  const line = points.map((row, i) => `${x(i)},${y(row.price)}`).join(' ') + ` ${right},${y(prices.at(-1))}`;
  const midnight = x(dayLength);
  const title = hasTomorrow ? 'Timepriser i dag og i morgen til klokken 14' : 'Dagens timepriser';
  chart.innerHTML = `
    <svg width="${width}" height="${height}" role="img" aria-label="${title} i kroner pr. kWh">
      <defs>
        <linearGradient id="shade" x2="0" y2="1">
          <stop stop-color="var(--green)" stop-opacity=".24"/>
          <stop offset="1" stop-color="var(--green)" stop-opacity=".01"/>
        </linearGradient>
        <clipPath id="past"><rect width="${x(current)}" height="${height}"/></clipPath>
      </defs>
      ${grid.join('')}
      ${hasTomorrow ? `
        <line x1="${midnight}" y1="30" x2="${midnight}" y2="${bottom}" class="midnight"/>
        <text x="${midnight + 8}" y="42" text-anchor="start" class="tomorrow">I morgen</text>` : ''}
      <polygon points="${left},${bottom} ${line} ${right},${bottom}" fill="url(#shade)"/>
      <polyline points="${line}" class="line"/>
      <polyline points="${line}" class="line past" clip-path="url(#past)"/>
      ${labels.join('')}
      <g id="marker"></g>
      <g id="selection"></g>
    </svg>`;

  function marker(index, active) {
    const px = x(index);
    const py = y(prices[index]);
    const boxWidth = 110;
    const center = Math.max(boxWidth / 2, Math.min(width - boxWidth / 2, px));
    const label = active ? 'Nu' : hour(points[index].time) + '.00';
    return `
      <g class="${active ? 'active' : 'selected'}">
        <line x1="${px}" y1="30" x2="${px}" y2="${bottom}"/>
        <circle cx="${px}" cy="${py}" r="11" opacity=".18"/>
        <circle cx="${px}" cy="${py}" r="6" stroke="var(--panel)" stroke-width="2"/>
        <rect x="${center - boxWidth / 2}" width="${boxWidth}" height="28" rx="8"/>
        <text x="${center}" y="19">${label} · ${formatPrice(prices[index])}</text>
      </g>`;
  }

  const currentMarker = chart.querySelector('#marker');
  const selection = chart.querySelector('#selection');
  currentMarker.innerHTML = marker(current, true);
  let resetTimer;
  function reset() {
    clearTimeout(resetTimer);
    currentMarker.style.opacity = 1;
    selection.replaceChildren();
  }
  function inspect(event) {
    clearTimeout(resetTimer);
    const px = event.clientX - chart.getBoundingClientRect().left;
    const index = Math.max(0, Math.min(points.length - 1, Math.round((px - left) / step)));
    if (index === current) return reset();
    currentMarker.style.opacity = Math.abs(index - current) * step < 120 ? 0 : 1;
    selection.innerHTML = marker(index, false);
  }
  chart.onpointerdown = inspect;
  chart.onpointermove = inspect;
  chart.onpointerleave = event => {
    if (event.pointerType === 'touch') {
      resetTimer = setTimeout(reset, 4000);
    } else {
      reset();
    }
  };
  chart.onpointercancel = reset;
}
