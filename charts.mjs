import * as d3 from 'https://cdn.jsdelivr.net/npm/d3@7/+esm';
import { share } from './model.mjs';

export const series = [
  {label: 'Coal', fuels: ['Coal'], color: '#584f55', bright: '#e3d9cc', dash: ''},
  {label: 'Gas', fuels: ['Gas'], color: '#a84b2f', bright: '#f5aa7e', dash: '7 4'},
  {label: 'Wind + solar', fuels: ['Wind', 'Solar'], color: '#137a63', bright: '#d9f2a3', dash: '2 4'},
];

export const fmt = (value, digits = 1) =>
  Intl.NumberFormat('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits})
    .format(Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value);
export const signed = (value, digits = 1) => {
  const absolute = fmt(Math.abs(value), digits);
  if (+absolute === 0) return absolute;
  return (value < 0 ? '−' : '+') + absolute;
};

const scale = (a, b, c, d) => d3.scaleLinear().domain([a, b]).range([c, d]);
const line = (x1, y1, x2, y2, color, dash = '') =>
  `<line x1="${x1}" x2="${x2}" y1="${y1}" y2="${y2}" stroke="${color}" stroke-dasharray="${dash}"/>`;
const label = (x, y, value, color, align = 'start', bold = false) =>
  `<text x="${x}" y="${y}" text-anchor="${align}" fill="${color}" class="chart-axis" font-weight="${bold ? 750 : 500}">${value}</text>`;
const point = (x, y, color, radius, fill = color) =>
  `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${color}" stroke-width="1.6"/>`;
const trendPath = (rows, item, x, y) => d3.line()
  .x(row => x(row.year))
  .y(row => y(share(row, ...item.fuels)))(rows);

function setup(svg) {
  const w = Math.round(svg.clientWidth);
  const h = Math.round(svg.clientHeight);
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  return [w, h];
}

export function heroChart(svg, rows) {
  const [w, h] = setup(svg);
  if (!w) return;
  const first = rows[0], last = rows.at(-1);
  const left = 28, right = w - 118, bottom = h - 28;
  const x = scale(first.year, last.year, left, right);
  const y = scale(0, 55, bottom, 10);
  const axis = '#bcd1c4';
  const grid = [0, 10, 20, 30, 40, 50].map(n =>
    line(left, y(n), right, y(n), '#476358') + label(left - 5, y(n) + 3, n + '%', axis, 'end')).join('');
  const labels = series.map(item => ({item, pct: share(last, ...item.fuels)})).sort((a, b) => b.pct - a.pct);
  let prior = -Infinity;
  const paths = labels.map(({item, pct}) => {
    const endY = y(pct);
    const labelY = Math.max(endY, prior + 17);
    prior = labelY;
    return `<path d="${trendPath(rows, item, x, y)}" fill="none" stroke="${item.bright}" stroke-width="2.5" stroke-dasharray="${item.dash}" stroke-linecap="round" stroke-linejoin="round"/>` +
      point(right, endY, item.bright, 3) +
      line(right + 3, endY, right + 8, labelY, item.bright) +
      label(right + 11, labelY + 3, `${item.label} ${fmt(pct, 0)}%`, item.bright, 'start', true);
  }).join('');
  svg.innerHTML = grid + paths +
    label(left, h - 8, first.year, axis) + label(right, h - 8, last.year, axis, 'end');
}

export function timeline(svg, rows, start, end, hover) {
  const [w, h] = setup(svg);
  if (!w) return;
  const left = 34, right = w - 18, top = 13, bottom = h - 24;
  const x = scale(rows[0].year, rows.at(-1).year, left, right);
  const minimum = Math.min(0, ...rows.flatMap(row => series.map(item => share(row, ...item.fuels))));
  const y = scale(minimum < 0 ? Math.floor(minimum / 5) * 5 : 0, 100, bottom, top);
  const axis = '#53655d';
  const grid = [0, 25, 50, 75, 100].map(n =>
    line(left, y(n), right, y(n), '#e4e5da') + label(left - 5, y(n) + 3, n + '%', axis, 'end')).join('');
  const years = rows.filter((_, i) => !i || i === rows.length - 1 || (w > 370 && (i === 8 || i === 16)));
  const ticks = years.map(row => label(x(row.year), h - 6, row.year, axis, 'middle')).join('');
  const bands = `<rect x="${x(start)}" y="${top}" width="${x(end) - x(start)}" height="${bottom - top}" fill="#dbead4" opacity=".45"/>`;
  const guides = [start, end].map(year => line(x(year), top, x(year), bottom, '#91a18b', '4 3')).join('');
  const active = hover ?? end;
  const dots = [...new Set([start, end, active])].map(year => {
    const row = rows[year - rows[0].year];
    return series.map(item => point(x(year), y(share(row, ...item.fuels)), item.color, year === active ? 3.7 : 2.7,
      year === start ? '#fffdf7' : item.color)).join('');
  }).join('');
  const root = d3.select(svg);
  root.selectAll('g.trend-static').data([null]).join('g')
    .attr('class', 'trend-static')
    .html(bands + grid + ticks + guides);
  root.selectAll('g.trend-series').data([null]).join('g')
    .attr('class', 'trend-series')
    .selectAll('path')
    .data(series, item => item.label)
    .join('path')
    .attr('d', item => trendPath(rows, item, x, y))
    .attr('fill', 'none')
    .attr('stroke', item => item.color)
    .attr('stroke-width', 2.3)
    .attr('stroke-dasharray', item => item.dash)
    .attr('stroke-linecap', 'round')
    .attr('stroke-linejoin', 'round');
  root.selectAll('g.trend-overlay').data([null]).join('g')
    .attr('class', 'trend-overlay')
    .html((hover == null ? '' : line(x(hover), top, x(hover), bottom, '#69796d', '2 3')) + dots);
  svg.dataset.plotStart = left;
  svg.dataset.plotEnd = right;
}

function tickStep(limit) {
  const raw = limit / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return magnitude * [1, 2, 2.5, 5, 10].find(step => step >= raw / magnitude);
}

export function waterfall(svg, d, start, end, mode) {
  const [w, h] = setup(svg);
  if (!w) return;
  const left = w < 400 ? 44 : 53, right = w - 9, bottom = h - 49;
  const intermediate = d.start + d.volume;
  const min = Math.min(0, intermediate);
  const max = Math.max(1, d.start, intermediate, d.end);
  const step = tickStep(max - min);
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step;
  const y = scale(low, high, bottom, 34);
  const barSpace = (right - left) / 4;
  const barWidth = Math.min(104, barSpace * .55);
  const axis = '#c1d2c7';
  const grid = Array.from({length: Math.round((high - low) / step) + 1}, (_, i) => low + i * step).map(n =>
    line(left, y(n), right, y(n), n ? '#486457' : '#83998b') +
    label(left - 6, y(n) + 3, fmt(n, step < 1 ? 1 : 0), axis, 'end')).join('');
  const bars = [
    {name: start, sub: 'Baseline', from: 0, to: d.start},
    {name: w < 340 ? 'Output' : 'Electricity', sub: w < 340 ? '' : 'generated', from: d.start, to: intermediate, effect: 'volume'},
    {name: w < 340 ? 'Intensity' : 'Emissions', sub: w < 340 ? '' : 'per unit', from: intermediate, to: d.end, effect: 'intensity'},
    {name: end, sub: 'Comparison', from: 0, to: d.end},
  ];
  const x = i => left + barSpace * (i + .5);
  const connectors = [d.start, intermediate, d.end].map((n, i) =>
    line(x(i) + barWidth / 2, y(n), x(i + 1) - barWidth / 2, y(n), '#abc3b4', '3 3')).join('');
  const marks = bars.map(({name, sub, from, to, effect}, i) => {
    const delta = to - from;
    const color = effect ? (delta > 0 ? '#f2ae87' : '#c8e78a') : '#b2c8bd';
    const barTop = Math.min(y(from), y(to));
    const barHeight = Math.max(2, Math.abs(y(to) - y(from)));
    const emphasis = mode === 'all' || !effect || mode === effect;
    const value = effect ? signed(delta) : fmt(to);
    return `<rect x="${x(i) - barWidth / 2}" y="${barTop}" width="${barWidth}" height="${barHeight}" rx="2" fill="${color}" opacity="${emphasis ? 1 : .32}"/>` +
      label(x(i), barTop - 7, value, '#f4faef', 'middle', true) +
      label(x(i), h - 27, name, '#f4faef', 'middle', true) +
      label(x(i), h - 13, sub, axis, 'middle');
  }).join('');
  svg.innerHTML = label(left, 14, 'MtCO₂e', axis) + grid + connectors + marks;
}
