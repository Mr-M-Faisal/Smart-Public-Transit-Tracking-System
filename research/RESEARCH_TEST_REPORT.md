# Verification record

Local Windows checkout of 433f0f4. Node 24.21.0. No real field records or production credentials. Clean application baseline and post-implementation counts below. The first frontend attempt ran during dependency installation and had module resolution failures. The complete baseline used the unchanged frontend after npm ci finished.

| Check | Before | After | Interpretation |
| --- | --- | --- | --- |
| Backend npm test | 14 passed, 43 failed | 14 passed, 43 failed | Same failed names across both runs. All 43 blocked at MongoDB setup. |
| Frontend Node suite | 61 passed, 0 failed | 61 passed, 0 failed | No changes to production sources. |
| Research Node tests | — | 10 passed | Geometry, speed, stale data, median, status, historical fallback, leakage, masks, performance. |
| Instrumented driver suite | — | 15 passed | Reuses existing VM tests with a logging spy and adds callback order, ACK and permission checks. Overlaps frontend coverage. |
| Python checks | — | 4 passed | Hand calculations, missing values, sparse intervals, signed ranks, Holm, bootstrap and denominators. |
| Mobile Chrome collector | — | Passed | 390 px, offline/reconnect, reload persistence, JSON and CSV authentication, incorrect passphrase rejection, paired observer events. |
| Pilot Webpack build | — | Passed | 34 static pages. Existing named version export warning in settings/about. Font download needed network access. |
| Pilot Chrome smoke | — | Passed with mocks | Routes, booking, driver and admin dashboards and map returned HTTP 200 without unhandled page errors. Mock on-duty driver emitted PATCH and fix/sending/accepted. Real map tiles and live transport were unavailable in the isolated harness. |

The driver hook integration test exposed an initial logger name collision with local GPS state. The pilot import was aliased, the pilot rebuilt and tests repeated. A Python test initially lacked dataset metadata. Its fixture was corrected and the suite rerun. Frozen geo and ETA utilities matched the upstream files.

**Database limitation.** 36 test setup assertions required a configured database URI and seven Mongoose cases received no URI. No test connection was supplied. An isolated loopback replica set was attempted. Its 881.7 MB binary download was stopped below 1% after several minutes. No remote database was used. Passing backend checks include origin and Socket.IO transport policies, HTTP compression, authorization rereads, route and bus API responses, dashboard handling, GPS diagnostics and ETA. Registration, driver administration, transactional GPS persistence, passenger bookings, payment and seat workflows remain unverified end to end. Use a disposable replica set with transactions via TEST_MONGO_URI to repeat the backend suite. Never supply a production URI. No AWS or live deployment check was run.

## Reproduce

On a fresh checkout install locked frontend and backend dependencies separately with npm ci. From backend run npm test. From frontend run node --experimental-vm-modules --test test/*.test.cjs. Then from research/ use Python with requirements.txt installed. The analysis requires reportlab, pypdfium2 and Pillow for figures. Use a new filename or an empty private test directory for each run. The generator refuses overwrite.

~~~powershell
node --test research.test.cjs
python test_analysis.py
New-Item -ItemType Directory -Force private
node fixture.cjs private/sim.json
node evaluate.cjs private/sim.json private/run.json
python analysis.py private/run.json
~~~

The deterministic synthetic fixture has 16 trips, three for development, four for interval calibration and nine for testing. Four schedules produced 28 summary rows including ablations and 16 baseline contrasts. All 27 figure files were parsed across nine panels and three formats. One rendered age plot was visually checked. Simulation is for software validation only. Real plots will require a fresh layout review. A hand-check uses errors +1 and −3 s with MAE 2, median AE 2, RMSE √5 and bias −1 s. At prediction 4 and residual quantiles −2 and 5 the interval is [0,6]. Five positive untied differences yield exact two-sided p = 0.0625.

For browser checks generate and build pilot/ per the [field guide](FIELD_DATA_COLLECTION_GUIDE.md) using the loopback URLs, then stop the manual server. Chrome and playwright-core 1.66.1 are required for the smoke harness only. Install in an isolated tooling folder and set NODE_PATH to that folder's node_modules. The UI smoke test starts and stops a loopback Next process on port 34579 and intercepts API traffic.

~~~powershell
node hook-check.cjs
node --experimental-vm-modules --test pilot/test/pilot.test.cjs
node collector.test.cjs
node ui-smoke.cjs
~~~

The performance check is a regression smoke bound for three small fixture runs under 20 s. No production throughput, battery life, storage endurance, network reliability or observer agreement claim follows. An actual device dry run is required before recruitment.
