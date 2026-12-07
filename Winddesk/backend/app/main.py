from __future__ import annotations

import asyncio
import os
import re
import time
from datetime import date, datetime, time as day_time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles


API_ROOT = os.getenv("ELEXON_API_ROOT", "https://data.elexon.co.uk/bmrs/api/v1")
LONDON = ZoneInfo("Europe/London")
MONTH_START = date(2026, 1, 1)
MONTH_END = date(2026, 1, 31)
CACHE_SECONDS = int(os.getenv("ELEXON_CACHE_SECONDS", "900"))

app = FastAPI(
    title="Wind Desk API",
    description="January 2026 GB wind forecast and outturn analysis using Elexon FUELHH and WINDFOR.",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

_raw_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_cache_lock = asyncio.Lock()


def unpack_rows(payload: Any) -> list[dict[str, Any]]:
    """Elexon endpoints return either a bare array or a metadata envelope."""
    if isinstance(payload, list):
        return [row for row in payload if isinstance(row, dict)]
    if isinstance(payload, dict):
        for key in ("data", "results", "result"):
            value = payload.get(key)
            if isinstance(value, list):
                return [row for row in value if isinstance(row, dict)]
    return []


async def fetch_rows(dataset: str, params: dict[str, str]) -> list[dict[str, Any]]:
    cache_key = f"{dataset}:{sorted(params.items())}"
    now = time.monotonic()
    cached = _raw_cache.get(cache_key)
    if cached and now - cached[0] < CACHE_SECONDS:
        return cached[1]

    async with _cache_lock:
        cached = _raw_cache.get(cache_key)
        now = time.monotonic()
        if cached and now - cached[0] < CACHE_SECONDS:
            return cached[1]
        url = f"{API_ROOT}/datasets/{dataset}/stream"
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=15.0)) as client:
                response = await client.get(url, params=params, headers={"Accept": "application/json"})
            response.raise_for_status()
            rows = unpack_rows(response.json())
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Elexon {dataset} data could not be loaded. Please retry shortly. ({type(exc).__name__})",
            ) from exc
        _raw_cache[cache_key] = (time.monotonic(), rows)
        return rows


def parse_datetime(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).strip().replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def number(value: Any) -> float | None:
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if result == result and abs(result) != float("inf") else None


def london_slot(value: Any) -> tuple[datetime, str] | None:
    parsed = parse_datetime(value)
    if parsed is None:
        return None
    local = parsed.astimezone(LONDON)
    return local, local.isoformat(timespec="minutes")


def cutoff_for_delivery(delivery_day: date, cutoff: day_time) -> datetime:
    local_cutoff = datetime.combine(delivery_day - timedelta(days=1), cutoff, tzinfo=LONDON)
    return local_cutoff.astimezone(timezone.utc)


def metric_pack(rows: list[dict[str, Any]]) -> dict[str, Any]:
    matched = [r for r in rows if r["actual_mw"] is not None and r["forecast_mw"] is not None]
    if not matched:
        return {"mae_mw": None, "rmse_mw": None, "wape_pct": None, "bias_mw": None, "mean_actual_mw": None, "mean_forecast_mw": None, "underforecast_mw": None, "matched_periods": 0}
    errors = [r["forecast_mw"] - r["actual_mw"] for r in matched]
    actuals = [r["actual_mw"] for r in matched]
    forecasts = [r["forecast_mw"] for r in matched]
    mae = sum(abs(error) for error in errors) / len(errors)
    actual_sum = sum(actuals)
    return {
        "mae_mw": round(mae, 1),
        "rmse_mw": round((sum(error * error for error in errors) / len(errors)) ** 0.5, 1),
        "wape_pct": round(sum(abs(error) for error in errors) / actual_sum * 100, 1) if actual_sum else None,
        "bias_mw": round(sum(errors) / len(errors), 1),
        "mean_actual_mw": round(sum(actuals) / len(actuals), 1),
        "mean_forecast_mw": round(sum(forecasts) / len(forecasts), 1),
        "underforecast_mw": round(sum(max(0.0, -error) for error in errors) / len(errors), 1),
        "matched_periods": len(matched),
    }


async def load_month_rows() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    # The forecast window begins one day before the month so delivery on 1 January
    # can use the latest vintage available at its prior-day decision cutoff.
    actual_params = {
        "settlementDateFrom": "2026-01-01",
        "settlementDateTo": "2026-01-31",
    }
    forecast_params = {
        "publishDateTimeFrom": "2025-12-31T00:00:00Z",
        "publishDateTimeTo": "2026-01-31T23:59:59Z",
    }
    actual_task = fetch_rows("FUELHH", actual_params)
    forecast_task = fetch_rows("WINDFOR", forecast_params)
    actuals, forecasts = await asyncio.gather(actual_task, forecast_task)
    return actuals, forecasts


def create_analysis(actual_rows: list[dict[str, Any]], forecast_rows: list[dict[str, Any]], cutoff: day_time, selected_day: date) -> dict[str, Any]:
    actual_by_slot: dict[str, tuple[datetime, float]] = {}
    for row in actual_rows:
        fuel_type = str(row.get("fuelType", "")).upper()
        if fuel_type != "WIND":
            continue
        slot = london_slot(row.get("startTime"))
        generated = number(row.get("generation"))
        if slot is None or generated is None or not (MONTH_START <= slot[0].date() <= MONTH_END):
            continue
        local, key = slot
        published = parse_datetime(row.get("publishTime")) or datetime.min.replace(tzinfo=timezone.utc)
        prior = actual_by_slot.get(key)
        if prior is None or published >= prior[0]:
            actual_by_slot[key] = (published, generated)

    forecast_by_slot: dict[str, tuple[datetime, float]] = {}
    eligible_forecasts = 0
    for row in forecast_rows:
        slot = london_slot(row.get("startTime"))
        published = parse_datetime(row.get("publishTime"))
        generated = number(row.get("generation"))
        if slot is None or published is None or generated is None:
            continue
        local, key = slot
        if not (MONTH_START <= local.date() <= MONTH_END):
            continue
        if published > cutoff_for_delivery(local.date(), cutoff):
            continue
        eligible_forecasts += 1
        prior = forecast_by_slot.get(key)
        if prior is None or published > prior[0]:
            forecast_by_slot[key] = (published, generated)

    daily: list[dict[str, Any]] = []
    selected_periods: list[dict[str, Any]] = []
    all_periods: list[dict[str, Any]] = []
    for day_offset in range(31):
        current_day = MONTH_START + timedelta(days=day_offset)
        day_rows: list[dict[str, Any]] = []
        day_slots = sorted({key for key in actual_by_slot if key.startswith(current_day.isoformat())} | {key for key in forecast_by_slot if key.startswith(current_day.isoformat())})
        for key in day_slots:
            actual = actual_by_slot.get(key)
            forecast = forecast_by_slot.get(key)
            stamp = datetime.fromisoformat(key)
            row = {
                "start_time": key,
                "local_time": stamp.strftime("%H:%M"),
                "actual_mw": round(actual[1], 1) if actual else None,
                "forecast_mw": round(forecast[1], 1) if forecast else None,
                "forecast_publish_time": forecast[0].astimezone(LONDON).isoformat(timespec="minutes") if forecast else None,
                "error_mw": round(forecast[1] - actual[1], 1) if forecast and actual else None,
                "wind_shortfall_mw": round(max(0.0, actual[1] - forecast[1]), 1) if forecast and actual else None,
            }
            day_rows.append(row)
            all_periods.append(row)
        stats = metric_pack(day_rows)
        daily.append({
            "date": current_day.isoformat(),
            "forecast_coverage_pct": round(sum(r["forecast_mw"] is not None for r in day_rows) / 24 * 100, 1),
            "actual_coverage_pct": round(sum(r["actual_mw"] is not None for r in day_rows) / 48 * 100, 1),
            **stats,
        })
        if current_day == selected_day:
            selected_periods = day_rows

    overall = metric_pack(all_periods)
    forecast_period_count = sum(row["forecast_mw"] is not None for row in all_periods)
    actual_period_count = sum(row["actual_mw"] is not None for row in all_periods)
    selected = next((item for item in daily if item["date"] == selected_day.isoformat()), None)
    selected_latest_publish = max((row["forecast_publish_time"] for row in selected_periods if row["forecast_publish_time"]), default=None)

    return {
        "month": "2026-01",
        "timezone": "Europe/London",
        "selected_date": selected_day.isoformat(),
        "cutoff_time": cutoff.strftime("%H:%M"),
        "decision_cutoff_description": f"Prior day at {cutoff.strftime('%H:%M')} UK time",
        "selected_latest_forecast_publish": selected_latest_publish,
        "summary": overall,
        "selected_day_summary": selected,
        "daily": daily,
        "periods": selected_periods,
        "data_quality": {
            "actual_rows_received": len(actual_rows),
            "wind_actual_periods": actual_period_count,
            "forecast_rows_received": len(forecast_rows),
            "eligible_forecast_rows_before_cutoff": eligible_forecasts,
            "forecast_periods_selected": forecast_period_count,
            "expected_forecast_timestamps": 31 * 24,
            "expected_actual_timestamps": 31 * 48,
            "forecast_coverage_pct": round(forecast_period_count / (31 * 24) * 100, 1),
            "actual_coverage_pct": round(actual_period_count / (31 * 48) * 100, 1),
            "selected_day_expected_forecast_timestamps": 24,
            "selected_day_expected_actual_timestamps": 48,
        },
        "sources": {
            "actuals": "Elexon FUELHH (fuelType=WIND)",
            "forecasts": "Elexon WINDFOR",
            "actuals_url": "https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/FUELHH/stream",
            "forecasts_url": "https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/WINDFOR/stream",
        },
        "methodology": {
            "mae": "Mean absolute error in MW over settlement periods with both forecast and actual.",
            "wape": "Sum of absolute errors divided by total actual wind generation; reported as a percentage.",
            "bias": "Mean forecast minus actual; positive means wind was overforecast.",
            "decision_assumption": "For each delivery half hour, use the most recently published WINDFOR row available by the selected cutoff on the previous UK calendar day.",
        },
    }


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "wind-desk", "month": "2026-01"}


@app.get("/api/analysis")
async def analysis(
    delivery_date: date = Query(default=date(2026, 1, 15)),
    cutoff: str = Query(default="10:00", description="Prior-day forecast cutoff in Europe/London, HH:MM"),
) -> dict[str, Any]:
    if not (MONTH_START <= delivery_date <= MONTH_END):
        raise HTTPException(status_code=400, detail="Choose a delivery date in January 2026.")
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", cutoff):
        raise HTTPException(status_code=400, detail="Cutoff must use 24-hour HH:MM format.")
    cutoff_value = datetime.strptime(cutoff, "%H:%M").time()
    actual_rows, forecast_rows = await load_month_rows()
    return create_analysis(actual_rows, forecast_rows, cutoff_value, delivery_date)


@app.get("/api")
async def api_root() -> dict[str, str]:
    return {"service": "Wind Desk", "docs": "/docs", "health": "/api/health"}


static_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))
if os.path.isdir(static_dir):
    app.mount("/assets", StaticFiles(directory=os.path.join(static_dir, "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def spa(full_path: str) -> FileResponse:
        candidate = os.path.abspath(os.path.join(static_dir, full_path))
        if candidate.startswith(static_dir) and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(static_dir, "index.html"))
