# Grid Shift: What replaced coal?

Grid Shift is an interactive visualization of how electricity generation changed across U.S. states from 2001 to 2025. It shows how cleaner generation can coexist with changes in total emissions.

Team members: Anitej Suklikar and Santosh Sureshkumar.

## Run locally

From the project folder, start a local server:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open <http://127.0.0.1:4173/>. The app loads D3 v7 from jsDelivr, so an internet connection is needed. The data is included in the repository.

## Data source

The data comes from [Ember’s U.S. Electricity Data](https://ember-energy.org/data/us-electricity-data/), based on U.S. Energy Information Administration data and shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The snapshot contains 50 states and Ember’s published U.S. total, with annual generation, estimated emissions, and nine fuel categories from 2001 to 2025.
