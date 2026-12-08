"""Turn Ember's published yearly CSV into an offline browser snapshot."""
import argparse
import csv
import hashlib
import json
from pathlib import Path

URL = 'https://files.ember-energy.org/public-downloads/generation/outputs/release_us_subnational_generation_yearly.csv'
YEARS = range(2001, 2026)
FUELS = ['Coal', 'Gas', 'Wind', 'Solar', 'Nuclear', 'Hydro', 'Bioenergy',
         'Other fossil', 'Other renewables']
TOTAL = 'Total generation'


def prepare(source):
    places = {}
    with source.open(encoding='utf-8-sig', newline='') as file:
        for row in csv.DictReader(file):
            code, year, fuel = row['State code'], int(row['Year']), row['Electricity source']
            if code in {'DC', 'PR'} or year not in YEARS or fuel not in [TOTAL, *FUELS]:
                continue
            place = places.setdefault(code, {'code': code, 'name': row['State'], 'rows': {}})
            values = place['rows'].setdefault(year, {})
            if fuel in values:
                raise ValueError(f'Duplicate {code}, {year}, {fuel}')
            values[fuel] = (float(row['Generation (TWh)']), float(row['Emissions (MtCO2e)']))
    if len(places) != 51 or 'US' not in places:
        raise ValueError('Expected 50 states and the national series')
    for place in places.values():
        series = place['rows']
        if set(series) != set(YEARS):
            raise ValueError(f'Incomplete annual series for {place["code"]}')
        place['rows'] = [
            [*series[year][TOTAL], *(series[year].get(fuel, (0, 0))[0] for fuel in FUELS)]
            for year in YEARS
        ]
        if any(row[0] <= 0 or abs(sum(row[2:]) - row[0]) > .005 for row in place['rows']):
            raise ValueError(f'Fuel values do not reconcile for {place["code"]}')
    return {
        'source': URL,
        'sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
        'years': list(YEARS),
        'columns': ['Generation (TWh)', 'Emissions (MtCO2e)', *FUELS],
        'places': sorted(places.values(), key=lambda p: (p['code'] != 'US', p['name'])),
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv', type=Path)
    parser.add_argument('--output', type=Path, default=Path('data/power.json'))
    args = parser.parse_args()
    args.output.write_text(json.dumps(prepare(args.csv), separators=(',', ':')) + '\n')
