# Video demo talk track

Target total: 8–9 minutes, with each initial overview under five minutes. Keep the recording unlisted and show the running portal in the first part.

## Part 1 — Client presentation (about 4 minutes)

**0:00–0:35 | Set the scene**  
“Day-ahead procurement starts with a view of what wind will deliver. Wind Desk takes the latest national Elexon wind forecast available at the selected decision point and makes it easy to compare with what actually happened. This pilot reviews January 2026.”

**0:35–1:20 | Orient the client**  
Show the date selector and cutoff. “We choose a delivery day and set the time on the prior UK calendar day at which we want to freeze the information set. For each half-hour, the product uses the most recent forecast published by that point. The default is 10:00 UK time for this pilot and is configurable.”

**1:20–2:05 | Explain the scorecard**  
Point to January MAE, RMSE, WAPE, bias, and wind shortfall. “MAE gives the average size of the miss in megawatts. RMSE makes larger misses count more heavily. WAPE scales absolute error by the total actual wind generation. Bias tells us whether forecasts tended to be high or low. The shortfall metric shows the average positive actual-minus-forecast contribution.”

**2:05–2:55 | Explore the daily trend and a day**  
Click a point in the daily error trend, then inspect the delivery profile. “This quickly identifies days where the signal was less reliable. The half-hour view makes it possible to see when the day’s forecast diverged, rather than hiding the shape inside a daily average.”

**2:55–3:35 | Make the operational caveat useful**  
Show the procurement signal and scope note. “A wind shortfall can increase the amount of other supply needed relative to the wind forecast. This pilot does not include customer demand, contracted positions, or plant availability, so it does not claim to calculate the total volume the team must buy.”

**3:35–4:00 | Close**  
“The next step for a live pilot is to confirm the exact desk decision cutoff and validate the historical forecast vintage against the team’s process. The product gives the team a consistent, auditable wind input for that discussion.”

## Part 2 — Technical lead review (about 4 minutes)

**0:00–0:35 | Architecture**  
Show the repo tree. “The React/Vite client calls a FastAPI service. The service reads only Elexon FUELHH and WINDFOR, performs the cutoff-aware matching, and serves the built frontend from the same origin in Docker.”

**0:35–1:20 | Data retrieval**  
Open `backend/app/main.py`. “The backend requests January FUELHH actuals and a forecast publication window beginning on 31 December so the first delivery day has its prior-day information set. The response parser supports Elexon’s array and metadata-envelope shapes. Retrieval is cached in memory for 15 minutes.”

**1:20–2:10 | Vintage selection and data quality**  
Show `create_analysis`. “Timestamps are normalized to UTC and converted to Europe/London for delivery-date and cutoff comparisons. Each slot keeps its most recent forecast no later than the cutoff. Missing pairs are excluded from accuracy metrics and coverage is reported separately; there is no imputation.”

**2:10–2:55 | Metrics**  
“MAE is mean absolute error in MW. RMSE penalizes larger misses. WAPE divides total absolute error by total actual wind. Bias is forecast minus actual, so a positive value means overforecast. Average shortfall uses positive actual-minus-forecast values only. The January WINDFOR response has hourly timestamps while FUELHH is half-hourly, so the app scores exact timestamp matches and leaves intervening half-hours unfilled.”

**2:55–3:35 | Frontend and practices**  
Show the dashboard, mobile layout, empty/error state, and `docker-compose.yml`. “The client distinguishes missing data from zero, labels units and timezone, gives the cutoff assumption visibility, and explains the no-demand scope boundary. Docker gives a single-origin runtime and the same image can be used with Heroku’s container stack.”

**3:35–4:00 | Review limits and next step**  
“Before operational use, verify the precise gate/decision timestamp and the upstream query contract against live Elexon responses, then validate completeness and metric outputs against an independent sample. The next product scope would need approved demand and position data before showing a total procurement requirement.”

## Recording checklist

- Total runtime below 10 minutes; keep each part below five minutes.
- Hide personal browser tabs, account details, and notifications.
- Use a desktop-size browser window and show the portal in the customer section.
- Upload as **Unlisted**, then open the video link in an incognito window to check access.
- Include the public GitHub repository and deployed app URLs in the form only after each opens without authentication in an incognito window.
