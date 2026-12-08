export function dataset(snapshot) {
  const years = snapshot.years;
  const fuels = snapshot.columns.slice(2);
  const places = snapshot.places.map(({code, name, rows}) => ({
    code, name: code === 'US' ? 'United States' : name,
    series: rows.map(([generation, emissions, ...values], i) => ({
      year: years[i], generation, emissions,
      intensity: 1000 * emissions / generation,
      fuels: Object.fromEntries(fuels.map((fuel, j) => [fuel, values[j]])),
    })),
  }));
  const byCode = new Map(places.map(place => [place.code, place]));
  return {years, fuels, places, byCode, at: (code, year) => byCode.get(code)?.series[year - years[0]]};
}

export function share(row, ...fuels) {
  return 100 * fuels.reduce((sum, fuel) => sum + row.fuels[fuel], 0) / row.generation;
}

export function metrics(a, b) {
  return {
    coal: share(b, 'Coal') - share(a, 'Coal'),
    windSolar: share(b, 'Wind', 'Solar'),
    intensity: b.intensity,
    emissions: b.emissions - a.emissions,
  };
}

export function decompose(a, b) {
  // Average the two possible calculation orders, splitting the interaction term evenly.
  return {
    start: a.emissions,
    volume: (b.generation - a.generation) * (a.intensity + b.intensity) / 2000,
    intensity: (b.intensity - a.intensity) * (a.generation + b.generation) / 2000,
    end: b.emissions,
    delta: b.emissions - a.emissions,
  };
}

export function range(which, value, [start, end], years) {
  return which === 'start'
    ? [Math.max(years[0], Math.min(value, end - 1)), end]
    : [start, Math.min(years.at(-1), Math.max(value, start + 1))];
}
