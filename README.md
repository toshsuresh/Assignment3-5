# Grid Shift · What replaced coal?

Grid Shift is an interactive explainer for readers who want to understand why falling coal use can look so different from one state to the next. It separates shifts in generation mix from changes in total output and estimated emissions.

## Run locally

From this repository:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open <http://127.0.0.1:4173/>. No packages, build step, API key, or internet connection are needed to run the app. It uses native HTML, CSS, JavaScript modules, SVG, and a local JSON snapshot. Stop the server with Ctrl+C.

## What to try

1. Start in **Texas** and scroll to the emissions ledger. Electricity generation rose from 371.711 to 596.319 TWh between 2001 and 2025, while estimated emissions fell only 8.549 MtCO₂e. Use the ledger buttons to see what pushed the total up and down.
2. Switch to **Iowa** and color the map by **Wind + solar share**. Compare Iowa’s generation history with another state using the tile map or the geography menu.
3. Select **Maryland** to see coal give way as gas grew and overall in-state production shrank. Move the year sliders or play the series to see how choosing an earlier endpoint changes the picture.

The **emissions ledger** is the creativity feature. The waterfall splits the difference between the two observed emissions totals into an output effect and an intensity effect. Using the average of the two endpoints in each term makes the attribution symmetric and exactly additive before rounding. It does not claim that one fuel directly displaced another or simulate a policy counterfactual.

## Data and processing

- [Ember U.S. Electricity Data](https://ember-energy.org/data/us-electricity-data/) provides annual estimates based on EIA data. Ember data is attributed under CC BY 4.0. The [annual CSV](https://files.ember-energy.org/public-downloads/generation/outputs/release_us_subnational_generation_yearly.csv) was downloaded December 7, 2026.
- `data/power.json` has **1,275 geography-years** for the 50 states and Ember’s published U.S. aggregate, from 2001 through 2025. The aggregate is read from the source, not recalculated from the displayed states. DC and Puerto Rico are not shown as tiles or separate series.
- Each place stores `code`, `name`, and rows in `years` order. Each row contains published total generation (TWh), estimated total generation emissions (MtCO₂e), and generation in TWh for nine non-overlapping fuel categories. The `columns` array records the order.
- The data preparation script selects the annual total and individual fuel rows, discards other aggregates to avoid double counting, and treats absent fuel rows as zero. It preserves signed net generation values and the source’s precision. The app derives shares, differences, and intensity (1,000 × emissions ÷ generation, in gCO₂e/kWh).
- These figures describe where power was generated, not where it was consumed or which plants supplied a state’s imports. Estimated emissions are not direct measurements. Fuel values and totals can differ slightly because the source is rounded.

| Geography | Year | Total TWh | MtCO₂e | Coal TWh | Gas TWh | Wind TWh | Solar TWh |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Texas | 2001 | 371.711 | 234.765 | 135.100 | 190.111 | 1.188 | 0 |
| Texas | 2025 | 596.319 | 226.216 | 68.889 | 288.179 | 129.458 | 64.073 |
| Maryland | 2025 | 39.352 | 11.597 | 2.294 | 16.015 | 0.685 | 3.010 |

To rebuild the snapshot, download the annual CSV and run `python3 scripts/prepare_data.py /path/to/annual.csv`. The output records the source URL and input SHA-256. Since Ember may revise historical estimates, the committed snapshot is authoritative for this version.

## Verify

```sh
node --test model.test.mjs
```

The tests check scope, published readings, signed net generation, the year controls, and ledger reconciliation for every possible pair of years across all 51 geographies.

Before submission, add your team’s names in the About section of `index.html`. Hosting, the demo, and the submission PDF are outside this local build.
