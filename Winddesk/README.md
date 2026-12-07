# Wind Desk

Wind Desk is a day-ahead wind forecast and forecast-accuracy pilot for a GB electricity procurement team. It focuses on January 2026 and uses only the two Elexon sources specified in the brief: FUELHH national wind generation actuals and WINDFOR forecasts.

## What the pilot shows

- January month view with daily mean absolute error (MAE).
- Delivery-day half-hourly national wind forecast versus actual outturn.
- Forecast vintage selected as the latest WINDFOR publication available by a configurable cutoff on the previous UK calendar day. The default cutoff is 10:00 Europe/London and is an explicit pilot assumption, not a representation of a market gate closure.
- MAE, RMSE, weighted absolute percentage error (WAPE), mean forecast bias, and average positive wind shortfall, calculated over matched forecast/actual periods.
- Separate forecast and actual coverage indicators so users can see whether the data supports the displayed metric.

## Data and interpretation

The app reads from the public Elexon Insights API. No API key is required.

- Actuals: [FUELHH stream documentation](https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/FUELHH/stream), filtered to `fuelType = WIND`; relevant fields are `startTime` and `generation`.
- Forecasts: [WINDFOR stream documentation](https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/WINDFOR/stream); relevant fields are `startTime`, `publishTime`, and `generation`.
- API base: `https://data.elexon.co.uk/bmrs/api/v1`.

For every January delivery timestamp, the backend selects the forecast row for that `startTime` with the latest `publishTime` no later than the previous day’s selected cutoff. In the live January 2026 Elexon response, WINDFOR has hourly timestamps while FUELHH actuals are half-hourly. The app compares exact timestamp matches only, does not interpolate the interim half-hours, and reports coverage separately. Error is forecast minus actual. Positive bias means the forecast was higher than the eventual outturn. MAE is the mean absolute error in MW. RMSE is the square root of mean squared error and gives larger misses more weight. WAPE is the sum of absolute errors divided by the sum of actual wind generation at matched timestamps. The shortfall contribution is the positive part of actual minus forecast averaged over all matched timestamps, including zero-shortfall periods.

**Scope limit:** This is a wind forecast view, not a total procurement calculator. The challenge limits inputs to national wind actuals and forecasts; it does not provide the client’s demand, contracted supply, or plant availability. Wind shortfall therefore quantifies a wind-related supply exposure only. It cannot establish total residual demand or the thermal volume the utility must buy.

January 2026 is a retrospective assessment period. For an operational production rollout, confirm the team’s exact decision timestamp, forecast cut-off, data-retention expectations, and required performance controls.

## Run locally

### Docker (recommended)

From this directory:

```sh
docker compose up --build
```

Open [http://localhost:8000](http://localhost:8000). The container serves the React app and the FastAPI routes from one origin. The Elexon source is fetched when the analysis is requested and cached in memory for 15 minutes by default.

### Without Docker

Requirements: Node.js 20+, Python 3.11+.

Terminal 1, from this directory:

```sh
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.app.main:app --reload --port 8000
```

Terminal 2:

```sh
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). In local development, the browser calls the Python service on port 8000; FastAPI permits that local Vite origin.

## API routes

- `GET /api/health` — service health and configured analysis period.
- `GET /api/analysis?delivery_date=2026-01-15&cutoff=10:00` — January metrics and the selected date’s half-hour outturn profile with hourly forecast points. `cutoff` uses 24-hour `HH:MM` in `Europe/London`.
- `GET /docs` — interactive FastAPI documentation.

## Deploy on Heroku

The repository includes a Dockerfile, `heroku.yml`, and `Procfile` for a container deployment. From a machine with the Heroku CLI installed and an authenticated Heroku account:

```sh
heroku login
heroku container:login
heroku create <your-app-name> --stack container
git push heroku main
```

Heroku will build and run the Docker image from `heroku.yml`. See Heroku’s [Docker deploy guide](https://devcenter.heroku.com/articles/build-docker-images-heroku-yml) for current account and deployment requirements. Set `ELEXON_CACHE_SECONDS` under the app’s config vars if a different cache lifetime is needed. Add the resulting public application URL to this README before submission.

## Repository map

```text
.
├── backend/
│   ├── app/
│   │   └── main.py             # FastAPI routes, Elexon retrieval, matching and metrics
│   └── requirements.txt        # Python runtime dependencies
├── frontend/
│   ├── src/
│   │   ├── main.jsx            # React dashboard and SVG charts
│   │   └── styles.css          # Responsive visual system
│   ├── index.html
│   ├── package.json
│   └── package-lock.json       # Locked frontend dependencies
├── Dockerfile                  # React build + Python runtime image
├── docker-compose.yml          # Local container launch
├── heroku.yml                  # Heroku container deployment configuration
├── Procfile                    # Heroku web process
├── .dockerignore
├── .gitignore
├── README.md
├── DEMO_SCRIPT.md              # Two-part video talk track and screen cues
└── PUBLISH.md                  # GitHub, Heroku, video, and submission steps
```

## Development notes

- AI tools were used to assist with product framing, code drafting, and documentation. All app behaviour and formulas are stated here for review.
- The API has a short in-process cache to avoid re-fetching the January history for every UI interaction.
- The code handles daylight-saving conversion through the `Europe/London` time zone. January 2026 itself uses GMT.
- Upstream failures return an actionable API error and the UI offers retry; unavailable forecast/outturn pairs stay missing rather than being imputed.

## Deployment URL

Not yet deployed. Add the public Heroku URL here after deployment.

## Demo video

Not yet recorded or uploaded. Use [DEMO_SCRIPT.md](DEMO_SCRIPT.md) to record the customer overview and technical review, keep the total under 10 minutes, upload it as Unlisted, then add the video URL before submitting the form.
