import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const API_BASE = import.meta.env.DEV ? 'http://localhost:8000' : '';
const fmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

function formatValue(value, suffix = '') {
  return value === null || value === undefined ? '—' : `${fmt1.format(value)}${suffix}`;
}

function prettyDate(iso, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
}

function Icon({ name, size = 18 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    wind: <><path d="M3 8h12.5a2.5 2.5 0 1 0-2.4-3.2"/><path d="M2 12h17a2.5 2.5 0 1 1-2.4 3.2"/><path d="M4 16h7a2 2 0 1 1-1.9 2.6"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6.5L20 12M4 12l2 5.5A7 7 0 0 0 18.4 15"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

function MetricCard({ label, value, unit, foot, accent, icon }) {
  return <article className={`metric-card ${accent || ''}`}>
    <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon name={icon} size={17} /></span></div>
    <div className="metric-value">{value}<small>{unit}</small></div>
    <div className="metric-foot">{foot}</div>
  </article>;
}

function TrendChart({ daily, selectedDate, onSelect }) {
  const width = 760, height = 216, left = 42, right = 14, top = 18, bottom = 26;
  const values = daily.filter((d) => d.mae_mw != null).map((d) => d.mae_mw);
  const max = Math.max(100, ...values) * 1.12;
  const usableW = width - left - right;
  const usableH = height - top - bottom;
  const y = (v) => top + usableH - (v / max) * usableH;
  const x = (i) => left + (i / Math.max(1, daily.length - 1)) * usableW;
  const path = daily.map((d, i) => `${i ? 'L' : 'M'} ${x(i)} ${y(d.mae_mw ?? 0)}`).join(' ');
  const area = `${path} L ${x(daily.length - 1)} ${top + usableH} L ${x(0)} ${top + usableH} Z`;
  return <div className="trend-wrap">
    <svg className="trend-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily mean absolute forecast error in megawatts">
      {[0, 0.5, 1].map((ratio) => {
        const yy = top + usableH * ratio;
        const label = fmt.format(max * (1 - ratio));
        return <g key={ratio}><line x1={left} x2={width - right} y1={yy} y2={yy} className="grid-line"/><text x={left - 9} y={yy + 4} textAnchor="end" className="axis-label">{label}</text></g>;
      })}
      {values.length > 0 && <><path d={area} className="trend-area"/><path d={path} className="trend-line"/></>}
      {daily.map((d, i) => {
        const selected = d.date === selectedDate;
        const hasValue = d.mae_mw != null;
        return <g key={d.date} className="chart-point" onClick={() => onSelect(d.date)} role="button" tabIndex="0" aria-label={`${prettyDate(d.date, { day: 'numeric', month: 'short' })}, ${formatValue(d.mae_mw, ' MW')} MAE`} onKeyDown={(e) => e.key === 'Enter' && onSelect(d.date)}>
          <line x1={x(i)} x2={x(i)} y1={top + usableH} y2={hasValue ? y(d.mae_mw) : top + usableH} className={selected ? 'bar-stem selected' : 'bar-stem'} />
          <circle cx={x(i)} cy={hasValue ? y(d.mae_mw) : top + usableH} r={selected ? 5.5 : 3.5} className={selected ? 'point selected' : 'point'} />
          <rect x={x(i) - usableW / (daily.length - 1) / 2} y={top} width={usableW / (daily.length - 1)} height={usableH + 4} className="chart-hit" />
          {((i + 1) % 5 === 0 || i === 0 || i === daily.length - 1) && <text x={x(i)} y={height - 5} textAnchor="middle" className="axis-label">{String(i + 1).padStart(2, '0')}</text>}
        </g>;
      })}
    </svg>
    <div className="chart-caption"><span><i className="legend-dot" /> Daily MAE</span><span>MW · lower is better</span></div>
  </div>;
}

function SeriesChart({ periods }) {
  const valid = periods.filter((p) => p.actual_mw !== null || p.forecast_mw !== null);
  if (!valid.length) return <div className="empty-chart"><div className="empty-mark"><Icon name="wind" size={25} /></div><strong>No series returned for this day</strong><span>Check the source coverage panel or try another delivery date.</span></div>;
  const W = 860, H = 315, L = 48, R = 15, T = 18, B = 34;
  const vals = valid.flatMap((p) => [p.actual_mw, p.forecast_mw]).filter((v) => v !== null);
  const minV = Math.max(0, Math.floor(Math.min(...vals) / 5000) * 5000 - 5000);
  const maxV = Math.ceil(Math.max(...vals) / 5000) * 5000 + 5000;
  const x = (i) => L + (i / Math.max(1, periods.length - 1)) * (W - L - R);
  const y = (v) => T + ((maxV - v) / Math.max(1, maxV - minV)) * (H - T - B);
  const lineFor = (key) => periods.map((p, i) => p[key] == null ? null : `${i && periods[i - 1]?.[key] != null ? 'L' : 'M'} ${x(i)} ${y(p[key])}`).filter(Boolean).join(' ');
  const actualPath = lineFor('actual_mw');
  const forecastPath = lineFor('forecast_mw');
  return <svg className="series-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Actual GB wind generation compared with the latest forecast available before the selected cutoff">
    {[0, 0.5, 1].map((ratio) => {
      const value = maxV - ratio * (maxV - minV), yy = T + ratio * (H - T - B);
      return <g key={ratio}><line x1={L} x2={W - R} y1={yy} y2={yy} className="grid-line"/><text x={L - 9} y={yy + 4} textAnchor="end" className="axis-label">{fmt.format(value / 1000)}k</text></g>;
    })}
    {actualPath && <path d={actualPath} className="actual-line"/>}
    {forecastPath && <path d={forecastPath} className="forecast-line"/>}
    {periods.filter((p) => p.actual_mw != null && p.forecast_mw != null).map((p, i) => {
      const index = periods.indexOf(p);
      return <line key={`err-${p.start_time}`} x1={x(index)} x2={x(index)} y1={y(p.actual_mw)} y2={y(p.forecast_mw)} className={p.error_mw > 0 ? 'error-link over' : 'error-link under'} />;
    })}
    {periods.filter((p) => p.actual_mw != null).map((p) => <circle key={`a-${p.start_time}`} cx={x(periods.indexOf(p))} cy={y(p.actual_mw)} r="2.4" className="actual-dot"/>)}
    {periods.filter((p) => p.forecast_mw != null).map((p) => <circle key={`f-${p.start_time}`} cx={x(periods.indexOf(p))} cy={y(p.forecast_mw)} r="2.4" className="forecast-dot"/>)}
    {periods.map((p, i) => ((i % 8) === 0 || i === periods.length - 1) && <text key={`x-${p.start_time}`} x={x(i)} y={H - 8} textAnchor="middle" className="axis-label">{p.local_time}</text>)}
  </svg>;
}

function App() {
  const [selectedDate, setSelectedDate] = useState('2026-01-15');
  const [cutoffDraft, setCutoffDraft] = useState('10:00');
  const [cutoff, setCutoff] = useState('10:00');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  async function load(nextDate = selectedDate, nextCutoff = cutoff, isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/api/analysis?delivery_date=${nextDate}&cutoff=${encodeURIComponent(nextCutoff)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'Wind analysis is temporarily unavailable.');
      setData(payload);
    } catch (err) {
      setError(err.message || 'Wind analysis is temporarily unavailable.');
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }

  useEffect(() => { load(selectedDate, cutoff); }, []);

  const daily = data?.daily || [];
  const summary = data?.summary || {};
  const daySummary = data?.selected_day_summary || {};
  const selectedMonthDay = useMemo(() => prettyDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), [selectedDate]);
  const worstDay = useMemo(() => [...daily].filter((d) => d.mae_mw != null).sort((a, b) => b.mae_mw - a.mae_mw)[0], [daily]);
  const dates = Array.from({ length: 31 }, (_, i) => {
    const date = `2026-01-${String(i + 1).padStart(2, '0')}`;
    return { date, label: `${String(i + 1).padStart(2, '0')} · ${new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))}` };
  });

  function moveDate(delta) {
    const day = Number(selectedDate.slice(-2));
    const next = Math.min(31, Math.max(1, day + delta));
    const iso = `2026-01-${String(next).padStart(2, '0')}`;
    setSelectedDate(iso); load(iso, cutoff, true);
  }

  function applyCutoff() {
    setCutoff(cutoffDraft); load(selectedDate, cutoffDraft, true);
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Wind Desk home"><span className="brand-symbol"><Icon name="wind" size={22} /></span><span>wind<span className="brand-light">desk</span></span></a>
      <div className="topbar-center"><span className="breadcrumb">GB POWER <b>/</b> RENEWABLES</span><span className="topbar-divider"/><span className="period-chip"><span className="status-dot"/> JANUARY 2026</span></div>
      <div className="topbar-right"><span className="region-tag">NATIONAL VIEW</span><span className="avatar">GB</span></div>
    </header>

    <main id="top" className="main-content">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-bar"/> DAY-AHEAD PROCUREMENT INTELLIGENCE</div><h1>Wind, in view.</h1><p className="heading-sub">A clearer read on expected supply — and how much the forecast can move.</p></div>
        <div className="source-badge"><span className="source-pip"/><span><b>ELEXON CONNECTED</b><small>FUELHH + WINDFOR</small></span><a href="https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/WINDFOR/stream" target="_blank" rel="noreferrer" aria-label="Open Elexon API documentation"><Icon name="arrow" size={15}/></a></div>
      </div>

      <section className="decision-bar" aria-label="Decision settings">
        <div className="delivery-control"><div className="control-label"><Icon name="calendar" size={15}/> DELIVERY DATE</div><div className="delivery-select-row"><button className="step-button" onClick={() => moveDate(-1)} aria-label="Previous delivery day">‹</button><select value={selectedDate} onChange={(e) => { setSelectedDate(e.target.value); load(e.target.value, cutoff, true); }} aria-label="Delivery date">{dates.map((d) => <option value={d.date} key={d.date}>{d.label} JAN</option>)}</select><button className="step-button" onClick={() => moveDate(1)} aria-label="Next delivery day">›</button></div></div>
        <div className="control-separator"/>
        <div className="cutoff-control"><div className="control-label"><Icon name="clock" size={15}/> FORECAST AVAILABLE BY</div><div className="cutoff-input-row"><span>Previous day</span><input type="time" value={cutoffDraft} onChange={(e) => setCutoffDraft(e.target.value)} aria-label="Prior-day forecast cutoff"/><span className="zone-label">UK TIME</span><button className="apply-button" onClick={applyCutoff} disabled={cutoffDraft === cutoff || refreshing}>Apply</button></div></div>
        <div className="decision-note"><Icon name="info" size={16}/><span>Forecast vintage fixed at the latest publication before cutoff.</span></div>
      </section>

      {error && <div className="error-banner" role="alert"><span><b>Couldn’t load Elexon data.</b> {error}</span><button onClick={() => load(selectedDate, cutoff, true)}><Icon name="refresh" size={15}/> Retry</button></div>}

      <section className={`metrics-grid ${loading ? 'is-loading' : ''}`} aria-label="January forecast accuracy metrics">
        <MetricCard label="Mean absolute error" value={formatValue(summary.mae_mw)} unit="MW" foot="January · exact timestamp matches" icon="wind"/>
        <MetricCard label="Root mean squared error" value={formatValue(summary.rmse_mw)} unit="MW" foot="Penalises larger misses" icon="spark" accent="metric-teal"/>
        <MetricCard label="Weighted absolute error" value={formatValue(summary.wape_pct)} unit="%" foot="Error as a share of actual wind" icon="arrow"/>
        <MetricCard label="Forecast bias" value={formatValue(summary.bias_mw, ' MW')} unit="" foot={summary.bias_mw == null ? 'No matched periods' : summary.bias_mw > 0 ? 'Wind overforecast on average' : 'Wind underforecast on average'} icon="arrow" accent={summary.bias_mw > 0 ? 'metric-amber' : ''}/>
        <MetricCard label="Average shortfall contribution" value={formatValue(summary.underforecast_mw)} unit="MW" foot="Positive actual − forecast, averaged over matches" icon="clock" accent="metric-rose"/>
      </section>

      <section className="overview-grid">
        <article className="panel month-panel">
          <div className="panel-heading"><div><div className="section-kicker">MONTHLY ACCURACY</div><h2>Where the forecast moved</h2></div><span className="panel-tag">JAN 01 — 31</span></div>
          <p className="panel-intro">Daily mean absolute error at the selected day-ahead cutoff. Choose a point to inspect that delivery day.</p>
          {loading ? <div className="loading-chart"><span className="spinner"/>Pulling January data from Elexon</div> : <TrendChart daily={daily} selectedDate={selectedDate} onSelect={(d) => { setSelectedDate(d); load(d, cutoff, true); }}/>} 
          <div className="month-summary-row"><div><span className="summary-label">HIGHEST DAILY ERROR</span><strong>{worstDay ? `${prettyDate(worstDay.date, { day: 'numeric', month: 'short' })} · ${formatValue(worstDay.mae_mw, ' MW')}` : '—'}</strong></div><div><span className="summary-label">SOURCE COVERAGE</span><strong>{data ? `${data.data_quality.forecast_coverage_pct}% hourly forecast points` : '—'}</strong></div><div><span className="summary-label">SELECTED DAY</span><strong>{daySummary?.matched_periods ? `${daySummary.matched_periods}/24 forecast timestamps` : 'No matched periods'}</strong></div></div>
        </article>

        <aside className="panel signal-panel">
          <div className="signal-orb"><Icon name="spark" size={22}/></div>
          <div className="section-kicker">PROCUREMENT SIGNAL</div>
          <h2>Wind is the variable.<br/><em>Know the range.</em></h2>
          <p>Forecast error is the extra wind shortfall or surplus you could not see at the selected decision point. Use it to frame renewable uncertainty alongside your demand view.</p>
          <div className="signal-rule"/>
          <div className="signal-stat"><span>Average outturn at matched timestamps</span><b>{formatValue(daySummary.mean_actual_mw, ' MW')}</b></div>
          <div className="signal-stat"><span>Forecast at cutoff</span><b>{formatValue(daySummary.mean_forecast_mw, ' MW')}</b></div>
          <div className="signal-stat"><span>Forecast available by</span><b>{data?.selected_latest_forecast_publish ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }).format(new Date(data.selected_latest_forecast_publish)) : '—'} UK time</b></div>
          <div className="signal-foot"><span className="signal-arrow"><Icon name="arrow" size={16}/></span><span>Wind error alone is not total residual demand.</span></div>
        </aside>
      </section>

      <section className="panel day-panel">
        <div className="panel-heading day-heading"><div><div className="section-kicker">DELIVERY PROFILE</div><h2>{selectedMonthDay}</h2><p className="panel-intro">GB wind forecast vintage at {cutoff} UK time on the previous day, against recorded outturn.</p></div><button className={`refresh-button ${refreshing ? 'refreshing' : ''}`} onClick={() => load(selectedDate, cutoff, true)} disabled={refreshing}><Icon name="refresh" size={15}/>{refreshing ? 'Refreshing' : 'Refresh data'}</button></div>
        <div className="series-legend"><span><i className="legend-line actual"/>Actual wind</span><span><i className="legend-line forecast"/>Forecast at cutoff</span><span><i className="legend-error"/>Forecast error</span><small>MW · 30-minute actuals · hourly WINDFOR timestamps · Europe/London</small></div>
        {loading ? <div className="loading-chart profile-loading"><span className="spinner"/>Building half-hourly profile</div> : <SeriesChart periods={data?.periods || []}/>} 
        <div className="profile-foot"><span>Only exact WINDFOR start-time matches are scored; intermediate half-hours are left unfilled.</span><span>Positive error = wind was overforecast.</span></div>
      </section>

      <section className="bottom-grid">
        <article className="panel table-panel">
          <div className="panel-heading"><div><div className="section-kicker">PERIOD DETAIL</div><h2>At a glance</h2></div><span className="panel-tag">30 MIN · {data?.periods?.length || 0} ROWS</span></div>
          <div className="table-scroll"><table><thead><tr><th>UK time</th><th>Forecast</th><th>Actual</th><th>Error</th><th>Signal</th></tr></thead><tbody>
            {(data?.periods || []).slice(0, 12).map((p) => <tr key={p.start_time}><td className="time-cell">{p.local_time}</td><td>{p.forecast_mw == null ? '—' : fmt.format(p.forecast_mw)}</td><td>{p.actual_mw == null ? '—' : fmt.format(p.actual_mw)}</td><td className={p.error_mw == null ? '' : p.error_mw > 0 ? 'error-positive' : 'error-negative'}>{p.error_mw == null ? '—' : `${p.error_mw > 0 ? '+' : ''}${fmt.format(p.error_mw)}`}</td><td>{p.error_mw == null ? <span className="neutral-pill">No match</span> : p.error_mw > 0 ? <span className="amber-pill">Over</span> : <span className="teal-pill">Under</span>}</td></tr>)}
            {(!data?.periods?.length && !loading) && <tr><td colSpan="5" className="empty-row">No half-hourly records returned for this day.</td></tr>}
          </tbody></table></div>
          <div className="table-note">Showing the first 12 settlement periods. Error = forecast − actual.</div>
        </article>
        <article className="panel method-panel">
          <div className="section-kicker">READ THE NUMBERS</div><h2>Decision-aware<br/>by design.</h2>
          <div className="method-item"><span className="method-index">01</span><div><b>Freeze the information set</b><p>For each delivery interval, take the latest published wind forecast no later than the selected prior-day cutoff.</p></div></div>
          <div className="method-item"><span className="method-index">02</span><div><b>Compare like with like</b><p>Match each forecast to FUELHH actuals at the exact start time. January WINDFOR points are hourly while FUELHH is half-hourly; unmatched intervals are not interpolated.</p></div></div>
          <div className="method-item"><span className="method-index">03</span><div><b>Use wind error as a signal</b><p>Positive forecast bias means wind came in lower than forecast, increasing the wind-related supply gap.</p></div></div>
        </article>
      </section>

      <section className="data-note"><div className="data-note-icon"><Icon name="info" size={18}/></div><div><b>Scope note</b><p>This pilot uses only Elexon national WIND actuals and WINDFOR forecasts. It does not include utility demand, market prices, thermal availability, or other renewables. The values help quantify wind forecast uncertainty; they do not calculate total power to procure.</p></div><a href="https://bmrs.elexon.co.uk/api-documentation/endpoint/datasets/FUELHH/stream" target="_blank" rel="noreferrer">View source datasets <Icon name="arrow" size={14}/></a></section>
      <footer className="footer"><span>WIND DESK <span className="footer-dot">·</span> PILOT ANALYSIS</span><span>Data © Elexon Limited. Generated for January 2026 retrospective review.</span><span>v1.0</span></footer>
    </main>
    {loading && <div className="loading-overlay" aria-live="polite"><span className="spinner large"/><b>Loading January wind data</b><span>Connecting to Elexon FUELHH and WINDFOR</span></div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
