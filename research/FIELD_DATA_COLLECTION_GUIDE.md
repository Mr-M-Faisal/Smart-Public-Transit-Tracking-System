# Field collection and import

Run commands from research/ with Node 24 and Python 3.11+ in an isolated environment. The checked-out app remains unchanged. The local pilot/ copy in this workspace is for loopback testing only. On a fresh checkout generate it once with the commands below. No production deployment is needed.

## Rehearse first

~~~powershell
python -m pip install -r requirements.txt
node stage.cjs
Set-Location pilot
npm.cmd ci --ignore-scripts --no-audit --no-fund
$env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:5000"
$env:NEXT_PUBLIC_SOCKET_URL = "http://127.0.0.1:5000"
npm.cmd run build -- --webpack
npm.cmd run start -- -H 127.0.0.1 -p 3000
~~~

The build fetches the existing Google font. Use /study.html on the pilot origin. The observer and reference screens also work with only study.html, study.js and logger.js served together from an approved secure origin. A phone cannot use another computer's localhost. For field use, provision a restricted HTTPS pilot origin and an approved isolated test API with test accounts, a bus assignment, route and active shift. Set the two build-time origins to that API without an /api suffix. Confirm CORS, secure context, test database and client pairing before leaving. Do not point this build at the live fleet. The collector adds no upload endpoint. Normal tracking still writes to whichever API the pilot operator configured.

## Before departure

- Get consent, supervisor approval and any required institutional review. Keep approval records separate. Use locked, encrypted research devices, one tab per role, no shared profiles. Disable cloud backup of downloads. Set an authorized retention and deletion date. Use short random trip codes. Avoid personal names, account IDs, vehicle numbers and free-text passenger notes.
- Survey the directed roadway in travel order. Make each stop an explicit vertex, including separate indices for repeated coordinates. Prepare a different path for the opposite direction. Confirm origin index 0 and a final stop at the last vertex. The primary geofence reconstruction assumes an initial target of 0. Record a new traversal separately. Verify the live starting index for return trips and flag any mismatch.
- Enable automatic time. Compare each device to one trusted study clock before and after the trip. For a time endpoint record at least five send/return pairs. Estimate correction as server UTC milliseconds minus midpoint of phone send and return. Use the minimum-round-trip sample and save half RTT, correction and post-trip drift privately. Enter the signed correction in each screen. Freeze an acceptable uncertainty limit before collection. If it is exceeded quarantine the trip for documented sensitivity analysis. Do not infer one-way server latency from an HTTP response.
- Use the same pseudonym, route and direction on each phone. Codes allow letters, digits, hyphen and underscore. The optional device entry is a model only. Select the role and verify the consent box. Keep a separate log for weather, device conditions, observer training, errors and interruptions. Rehearse with a stationary vehicle.

## During each trip

1. A researcher selects driver and starts logging before starting the shift. Open the driver dashboard **in that same tab** by navigating to /driver/dashboard. The pilot hook records callbacks, errors, filtering, queue replacement, sends and ACKs. The driver must never interact with the research interface while moving.
2. An independent observer selects observer and taps Start trip as the vehicle begins moving from stop 0. Record **Arrival** at the first complete halt serving the signed stop. Ignore a queue halt short of the boarding point. Record **Departure** at first sustained movement away. When the vehicle passes without stopping, tap **Pass** as its front crosses the signed stop line. Pass sets equal arrival and departure. Departure and Pass increment the stop index. Confirm the index at each stop. Record traffic, detour or incident markers independently. At the terminal record Arrival or Pass then End trip. Never use an ETA, geofence or interpolated location as an observed arrival.
3. Optionally start a separate reference phone. The reference role records independent browser coordinates. A native GNSS file can instead be retained separately with its own clock correction. Neither is exact arrival truth. Do not pair reference records as the driver. Reference accuracy analysis requires separate alignment and quality review.
4. At a safe stop end tracking, allow outstanding requests to settle and navigate the driver tab back to /study.html to end the recording. Confirm counts and no loss warning. Session identity survives reload in the same tab. A closed tab may leave only recoverable stored records. Do not resume a different trip into these records. Record lost events and incomplete trips. Browser suspension can suppress events entirely.
5. Download encrypted JSON for each role and optionally encrypted CSV. Use a strong randomly generated shared study passphrase of at least 16 characters for a batch. Transfer key separately. JSON is canonical. Files use a 16-byte salt, 12-byte IV, PBKDF2-SHA256 with 600000 iterations and AES-256-GCM with a trailing 16-byte tag. Device IndexedDB is plaintext inside the browser profile. Restrict the origin and device. Verify authenticated recovery and backup before clearing the local trip. Clear each phone before reuse. Never commit field data.

## Data layout

The append-only log uses seq as record order and uid as the event ID. Upload ref points to the fix uid. Start/end events and every row carry trip metadata and local at in epoch ms. A fix has capture c, p = [latitude, longitude], acc metres, v m/s or null and heading. Upload result includes sending, accepted, failure code or rejection/replacement reason. Nullable receipt is for actual absolute server time when available. Visibility and online state are recorded on each event and as transitions. A 256-event write backlog, 30000 records and six hours bound each session. Storage faults set a loss flag where possible. Do not treat absence of a flag as proof of completeness.

Create an ignored private/ folder. Keep encrypted inputs, decrypted files and summaries on access-controlled encrypted storage. Example private/manifest.json below shows schema only. Replace every placeholder. Approval and consent must remain false until verified. Cutoffs are epoch ms. Include one pair per trip, driver first, with every eligible trip across all three partitions. The example is intentionally incomplete.

~~~json
{
  "kind": "field",
  "id": "PILOT_01",
  "approved": false,
  "consent": false,
  "developmentEnd": 0,
  "calibrationEnd": 0,
  "routes": {
    "R/outbound": {
      "line": [[31.0,73.0],[31.001,73.0],[31.002,73.0]],
      "stops": [0,1,2]
    }
  },
  "pairs": [["private/T1-driver.json.enc","private/T1-observer.json.enc"]]
}
~~~

Use PowerShell 7. Read the key interactively in a private session. Do not save it in source, a command argument or a production environment. The file importer refuses overwrites. Give each verified run a unique dataset ID.

~~~powershell
$env:SAFAR_EXPORT_KEY = Read-Host "Export passphrase" -MaskInput
try {
  node import.cjs private/T1-driver.json.enc private/T1-driver.json
  node import.cjs private/T1-observer.json.enc private/T1-observer.json
  node import.cjs private/T1-driver.csv.enc private/T1-driver.csv
  node import.cjs private/manifest.json private/trips.json
} finally {
  Remove-Item Env:SAFAR_EXPORT_KEY
}
python diagnostics.py private/T1-driver.json > private/diagnostics.json
node evaluate.cjs private/trips.json private/queries.json
python analysis.py private/queries.json
~~~

Omit the CSV command if not collected. Pass all decrypted driver JSON filenames to diagnostics.py for a batch. Review duplicate timestamps, callback gaps, unknown outcomes, device state, correction and clock drift before locking the dataset. Keep a screening log and the original encrypted exports. The importer rejects mismatched roles, IDs, order, incomplete stop pairs, recorded loss and invalid timing at import or evaluation. Resolve discrepancies against independent notes. Do not fill missing ground truth with model predictions.

Use python pilot-size.py private/queries.json DELTA_SECONDS only on a PILOT_ dataset, replacing DELTA_SECONDS with the prespecified practical difference. For the final experiment use a fresh ID, approved cutoffs and held-out trips. Inspect private/field-ID/ for results, CSV, statistics and vector/raster figures. Do not publish per-trip coordinates, device strings or small identifying strata. A separate disclosure review is necessary.
