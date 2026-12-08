import { dataset, decompose, metrics, range, share } from './model.mjs';
import { fmt, signed, series, heroChart, timeline, waterfall } from './charts.mjs';

const $ = id => document.getElementById(id);
const tileRows = [
  'AK .. .. .. .. .. .. .. .. .. .. ME',
  'WA ID MT ND MN WI .. MI .. VT NH ..',
  'OR NV WY SD IA IL IN OH PA NY MA ..',
  'CA UT CO NE MO KY WV VA MD NJ CT RI',
  '.. AZ NM KS AR TN NC SC DE .. .. ..',
  'HI .. .. OK LA MS AL GA .. .. .. ..',
  '.. .. .. TX .. .. .. FL .. .. .. ..',
];

const diverging = ['#245c55', '#78b2a1', '#f1efe2', '#eab294', '#9b4c33'];
const green = ['#f1efe2', '#d8e3bd', '#a7c994', '#65a38a', '#245c55'];
const rust = ['#f1efe2', '#f0d5af', '#e2a778', '#bc714a', '#8f4532'];
const mapMetrics = {
  coal: {name: 'coal share change', unit: 'pp', thresholds: [-40, -10, 10, 40],
    bins: ['<−40', '−40 to <−10', '−10 to <10', '10 to <40', '≥40'], colors: diverging, signed: true},
  windSolar: {name: 'wind + solar share', unit: '%', thresholds: [5, 15, 30, 50],
    bins: ['<5', '5 to <15', '15 to <30', '30 to <50', '≥50'], colors: green},
  intensity: {name: 'emissions intensity', unit: 'gCO₂e/kWh', thresholds: [200, 400, 600, 800],
    bins: ['<200', '200 to <400', '400 to <600', '600 to <800', '≥800'], colors: rust},
  emissions: {name: 'total emissions change', unit: 'MtCO₂e', thresholds: [-30, -5, 5, 30],
    bins: ['<−30', '−30 to <−5', '−5 to <5', '5 to <30', '≥30'], colors: diverging, signed: true},
};

async function startApp() {
  const response = await fetch('./data/power.json');
  if (!response.ok) throw new Error(`Data request returned ${response.status}`);
  const data = dataset(await response.json());
  const first = data.years[0], last = data.years.at(-1);
  let code = 'TX', period = [first, last], mapMode = 'coal', ledgerMode = 'all';
  let mapHover = null, yearHover = null, timer = null, tabTile = 'TX';

  const buttons = new Map();
  const valueAt = (key, start, end) => metrics(data.at(key, start), data.at(key, end))[mapMode];
  const endpoints = () => period.map(year => data.at(code, year));
  const fullPeriod = () => period[0] === first && period[1] === last;

  function choosePlace(place, resetYears = false) {
    stop();
    code = place;
    if (place !== 'US') tabTile = place;
    if (resetYears) {
      period = [first, last];
      ledgerMode = 'all';
    }
    yearHover = mapHover = null;
    render();
  }

  function mapValue(value) {
    const meta = mapMetrics[mapMode];
    const number = meta.signed ? signed(value) : fmt(value, mapMode === 'intensity' ? 0 : 1);
    return `${number}${meta.unit === '%' ? '' : ' '}${meta.unit}`;
  }

  function renderMapDetail() {
    const key = mapHover ?? code;
    const meta = mapMetrics[mapMode];
    const years = meta.signed ? period.join('–') : period[1];
    $('map-detail').innerHTML = `<strong>${data.byCode.get(key).name}</strong> · ${mapValue(valueAt(key, ...period))} · ${years}`;
  }

  function renderMap() {
    const {thresholds, bins, colors, name, unit} = mapMetrics[mapMode];
    for (const [key, button] of buttons) {
      const value = valueAt(key, ...period);
      const bin = thresholds.filter(threshold => value >= threshold).length;
      button.style.setProperty('--tile', colors[bin]);
      const dark = bin === 4 || (bin === 0 && colors === diverging);
      button.style.setProperty('--tile-ink', dark ? '#fffdf7' : '#172b26');
      button.setAttribute('aria-pressed', String(key === code));
      button.setAttribute('aria-label', `${data.byCode.get(key).name}, ${mapValue(value)} ${name}`);
      button.tabIndex = key === tabTile ? 0 : -1;
    }
    $('map-legend').innerHTML = `<strong>${unit === 'pp' ? 'Percentage points' : unit}</strong>` + bins.map((bin, i) =>
      `<span><i style="background:${colors[i]}"></i>${bin}</span>`).join('');
    renderMapDetail();
  }

  function updateTrend() {
    const place = data.byCode.get(code);
    const [a, b] = endpoints();
    const point = data.at(code, yearHover ?? b.year);
    $('timeline-title').textContent = place.name;
    timeline($('trend'), place.series, a.year, b.year, yearHover);
    const values = series.map(item => `${item.label} ${fmt(share(point, ...item.fuels))}%`).join(' · ');
    $('year-detail').innerHTML = `<strong>${point.year}</strong> · ${values}`;
    $('trend').setAttribute('aria-label', `${place.name} annual electricity generation share. ${point.year}. ${values}. Use the year controls above to change the comparison.`);
  }

  function storyText(a, b, place) {
    const coalStart = fmt(share(a, 'Coal'));
    const coalEnd = fmt(share(b, 'Coal'));
    if (code === 'TX' && fullPeriod()) {
      return `Gas generation rose by ${fmt(b.fuels.Gas - a.fuels.Gas)} TWh, even as wind and solar added ${fmt(b.fuels.Wind + b.fuels.Solar - a.fuels.Wind - a.fuels.Solar)} TWh. Both changes matter in the <a href="#ledger">emissions ledger</a>.`;
    }
    if (code === 'IA' && fullPeriod()) {
      return `Wind alone generated ${fmt(b.fuels.Wind)} TWh in ${b.year}, more than double coal’s ${fmt(b.fuels.Coal)} TWh.`;
    }
    if (code === 'MD' && fullPeriod()) {
      return `Coal fell from ${coalStart}% to ${coalEnd}% of Maryland’s output. Gas rose, but total in-state generation fell from ${fmt(a.generation)} to ${fmt(b.generation)} TWh.`;
    }
    const [fuel, gain] = fuelChanges(a, b)[0];
    return `${place}’s coal share went from ${coalStart}% to ${coalEnd}%. ${gain >= .05
      ? `${fuel} had the largest gain in output (${signed(gain)} TWh).`
      : 'No fuel had an increase of at least 0.05 TWh.'}`;
  }

  function fuelChanges(a, b) {
    return data.fuels.map(fuel => [fuel, b.fuels[fuel] - a.fuels[fuel]]).sort((x, y) => y[1] - x[1]);
  }

  function renderFuels(a, b) {
    const changes = fuelChanges(a, b);
    const magnitude = Math.max(.001, ...changes.map(([, value]) => Math.abs(value)));
    $('fuels').innerHTML = changes.map(([fuel, value]) => {
      const width = Math.abs(value) / magnitude * 50;
      const left = value < 0 ? 50 - width : 50;
      return `<div class="fuel-row"><span>${fuel}</span><span class="fuel-track" aria-hidden="true"><i style="left:${left}%;width:${width}%;--fuel:${value < 0 ? '#a84b2f' : '#137a63'}"></i></span><output>${signed(value, 2)}</output></div>`;
    }).join('');
  }

  function updateLedger() {
    const [a, b] = endpoints();
    const d = decompose(a, b);
    const place = data.byCode.get(code).name;
    $('ledger-place').textContent = `${place} · ${a.year}–${b.year}`;
    $('ledger-delta').textContent = `${signed(d.delta)} MtCO₂e`;
    waterfall($('ledger-chart'), d, a.year, b.year, ledgerMode);
    $('ledger-chart').setAttribute('aria-label', `Emissions in million metric tons of carbon dioxide equivalent. ${a.year}: ${fmt(d.start)}. Electricity generated effect: ${signed(d.volume)}. Emissions per unit effect: ${signed(d.intensity)}. ${b.year}: ${fmt(d.end)}.`);
    for (const button of document.querySelectorAll('[data-ledger]')) {
      button.setAttribute('aria-pressed', String(button.dataset.ledger === ledgerMode));
    }
    const same = Math.abs(d.delta) < .05;
    const opposed = d.volume * d.intensity < 0 && Math.min(Math.abs(d.volume), Math.abs(d.intensity)) >= .05;
    const netTitle = same ? 'Total emissions barely changed.'
      : opposed ? 'The two effects pulled in opposite directions.'
      : d.delta < 0 ? 'Total emissions fell.' : 'Total emissions rose.';
    const net = `From ${a.year} to ${b.year}, generation emissions changed from ${fmt(d.start)} to ${fmt(d.end)} MtCO₂e (${signed(100 * d.delta / d.start)}%). ${opposed ? (d.volume > 0 ? "Higher output added emissions while lower intensity reduced them." : "Lower output reduced emissions while higher intensity added them.") : 'The two effects add up to that change.'}`;
    const explanations = {
      volume: ['How much power was made.', `Annual output went from ${fmt(a.generation)} to ${fmt(b.generation)} TWh. Valuing that change at the average of the two years’ emissions intensities gives ${signed(d.volume)} MtCO₂e.`],
      intensity: ['How carbon-intensive it was.', `Emissions per kWh went from ${fmt(a.intensity, 0)} to ${fmt(b.intensity, 0)} gCO₂e. Multiplying that change by average output for the two years gives ${signed(d.intensity)} MtCO₂e.`],
      all: [netTitle, net],
    };
    [$('ledger-insight').textContent, $('ledger-detail').textContent] = explanations[ledgerMode];
    $('ledger-values').innerHTML = [
      ['Electricity generated', `${fmt(a.generation)} → ${fmt(b.generation)} TWh`],
      ['Emissions per unit', `${fmt(a.intensity, 0)} → ${fmt(b.intensity, 0)} g/kWh`],
      ['Total emissions', `${fmt(d.start)} → ${fmt(d.end)} MtCO₂e`],
    ].map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('');
  }

  function render() {
    const [a, b] = endpoints();
    $('place').value = code;
    $('metric').value = mapMode;
    $('start').value = $('start-value').value = a.year;
    $('end').value = $('end-value').value = b.year;
    $('start').setAttribute('aria-valuetext', String(a.year));
    $('end').setAttribute('aria-valuetext', String(b.year));
    for (const button of document.querySelectorAll('[data-story]')) {
      button.setAttribute('aria-pressed', String(button.dataset.story === code && fullPeriod()));
    }
    renderMap();
    updateTrend();
    $('story-detail').innerHTML = storyText(a, b, data.byCode.get(code).name);
    renderFuels(a, b);
    updateLedger();
  }

  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    $('play').textContent = '▶ Play years';
  }

  function chooseYear(which, year) {
    stop();
    period = range(which, year, period, data.years);
    yearHover = null;
    render();
  }

  $('place').replaceChildren(...data.places.map(({code: key, name}) => new Option(name, key)));
  $('place').addEventListener('change', e => choosePlace(e.target.value));
  $('metric').addEventListener('change', e => {
    mapMode = e.target.value;
    renderMap();
  });
  for (const button of document.querySelectorAll('[data-story]')) {
    button.addEventListener('click', () => choosePlace(button.dataset.story, true));
  }
  for (const button of document.querySelectorAll('[data-ledger]')) {
    button.addEventListener('click', () => {
      ledgerMode = button.dataset.ledger;
      updateLedger();
    });
  }
  for (const which of ['start', 'end']) {
    $(which).addEventListener('input', e => chooseYear(which, Number(e.target.value)));
  }
  $('play').addEventListener('click', () => {
    if (timer !== null) return stop();
    if (period[1] === last) period[1] = period[0] + 1;
    yearHover = null;
    render();
    if (period[1] === last) return;
    $('play').textContent = '❚❚ Pause';
    timer = setInterval(() => {
      period[1]++;
      render();
      if (period[1] === last) stop();
    }, 390);
  });

  tileRows.forEach((row, y) => row.split(' ').forEach((key, x) => {
    if (key === '..') return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tile';
    button.textContent = key;
    button.dataset.x = x;
    button.dataset.y = y;
    button.style.gridArea = `${y + 1} / ${x + 1}`;
    button.addEventListener('click', () => choosePlace(key));
    const preview = () => { mapHover = key; renderMapDetail(); };
    const unpreview = () => { if (mapHover === key) mapHover = null; renderMapDetail(); };
    button.addEventListener('pointerenter', preview);
    button.addEventListener('pointerleave', unpreview);
    button.addEventListener('focus', preview);
    button.addEventListener('blur', unpreview);
    buttons.set(key, button);
    $('state-map').append(button);
  }));
  $('state-map').addEventListener('keydown', event => {
    const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    const direction = directions[event.key];
    if (!direction || !event.target.matches('.tile')) return;
    const [dx, dy] = direction;
    const {x, y} = event.target.dataset;
    const candidates = [...buttons].map(([key, button]) => {
      const xx = button.dataset.x - x, yy = button.dataset.y - y;
      return {key, button, along: dx * xx + dy * yy, cross: Math.abs(dy * xx + dx * yy)};
    }).filter(item => item.along > 0).sort((a, b) => a.along + 2 * a.cross - (b.along + 2 * b.cross));
    event.preventDefault();
    if (!candidates.length) return;
    tabTile = candidates[0].key;
    renderMap();
    candidates[0].button.focus();
  });

  $('trend-legend').innerHTML = series.map(item => `<span><i class="key-line" style="--key:${item.color};border-top-style:${item.dash ? (item.label === 'Gas' ? 'dashed' : 'dotted') : 'solid'}"></i>${item.label}</span>`).join('');
  const trend = $('trend');
  const yearAtPointer = (event) => {
    const left = Number(trend.dataset.plotStart), right = Number(trend.dataset.plotEnd);
    const ratio = (event.clientX - trend.getBoundingClientRect().left - left) / (right - left);
    return Math.round(first + (last - first) * Math.min(1, Math.max(0, ratio)));
  };
  trend.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const year = yearAtPointer(event);
    if (year !== yearHover) { yearHover = year; updateTrend(); }
  });
  trend.addEventListener('pointerleave', () => { yearHover = null; updateTrend(); });
  trend.addEventListener('click', event => chooseYear('end', yearAtPointer(event)));

  $('load-status').remove();
  $('interactive').hidden = false;
  render();
  const observer = new ResizeObserver(entries => {
    for (const {target} of entries) {
      if (target === $('hero-chart')) heroChart(target, data.byCode.get('US').series);
      if (target === trend) updateTrend();
      if (target === $('ledger-chart')) {
        const [a, b] = endpoints();
        waterfall(target, decompose(a, b), a.year, b.year, ledgerMode);
      }
    }
  });
  for (const chart of [$('hero-chart'), trend, $('ledger-chart')]) observer.observe(chart);
}

startApp().catch(error => {
  console.error(error);
  const status = $('load-status');
  if (status) status.textContent = 'Could not load the electricity data. Start the local server from the project folder and reload this page.';
});
