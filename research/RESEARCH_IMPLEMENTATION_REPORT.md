# Smart Safar research implementation

**Status — software verified on synthetic inputs. Field evidence pending.** No matched phone and independent observer dataset was present. The pilot has not run. No production user or database was accessed.

## Scope and version

The local research/eta-experimental-evaluation branch starts at [433f0f43c0fac7b056f89d7c69feaa668825fecf](https://github.com/Mr-M-Faisal/Smart-Public-Transit-Tracking-System/commit/433f0f43c0fac7b056f89d7c69feaa668825fecf), also the checked-out origin/main and the manuscript revision. The six requested files have no revision differences. README contribution guidance and frontend/AGENTS.md, CLAUDE.md and the installed Next client directive guide were checked. All additions are under research. No changes to the normal frontend, backend, deployment, secrets or CI. No push, merge or deployment.

## Audit against Section IV

| Evidence in source | Finding and manuscript detail |
| --- | --- |
| backend/src/utils/geo.js and eta.js | Haversine with 6371 km radius. ETA in minutes equals 60 times km divided by mean km/h. Only the empty array defaults to 20. Invalid entries outside 0–144 are filtered. A wholly invalid nonempty array yields no ETA. Mean below 1 or ETA over 120 withholds. Rounding is Math.round(minutes × 10) / 10. Both boundaries are inclusive. |
| backend/src/utils/gps.js | Fresh active location requires valid coordinates and capture age in [0,30000] ms. A missing server-side timestamp defaults to receipt time. Accuracy is optional there, limited to [0,100] m if supplied. Client requires it. |
| frontend/src/hooks/useDriverLocation.js and lib/transit/driverGps.js | Secure browser watchPosition, high accuracy requested, maximumAge 10000 ms, timeout 20000 ms. Coordinates, capture time, accuracy and order checked. Finite 0–40 m/s becomes km/h by multiplying by 3.6, otherwise speed is omitted. Single request plus latest waiting slot. Revalidation before send. Offline clears the slot. Recovery restarts the watch subject to permission, visibility and access. |
| frontend/src/services/busService.js and backend/src/controllers/busController.js | PATCH /api/buses/:id/location, 8 s client timeout. The README description of inbound Socket.IO is inaccurate. Authorization and active shift checks, transaction, capture no earlier than shift and strictly newer than stored fix. Latest coordinates, capture date and last five supplied speeds persisted. Accuracy omitted. Socket.IO locationUpdate to bus room after transaction. There is no paired research archive. |
| backend/src/services/shiftService.js and busController.js | New shift begins outbound at index 0 with empty speeds and no last update. Return reverses stops. A fresh fix within 0.05 km advances at most one nonterminal index. The terminal sets a flag. ETA reads disable advancement. Missing speed retains past readings. Map geometry is absent from B0. |

## Implementation map

- frozen/ contains exact copies of the two baseline utilities. estimators.cjs uses the original rounded minutes and a parallel unrounded seconds value. The replay adapter reconstructs the five-sample buffer and geofence state. It cannot reconstruct an unacknowledged database commit. The supplied target is an experimental control.
- stage.cjs creates an ignored pilot copy using explicit frontend paths. It inserts logging only there, checking each insertion point. logger.js and study.html / study.js implement local recording, encrypted downloads and independent observer/reference roles. import.cjs authenticates encrypted files and aligns timestamps. diagnostics.py summarizes raw driver observations.
- evaluate.cjs validates trips, selects parameters and fits historical segment times using development trips, then generates separate calibration and test queries. analysis.py scores the queries and figures.py renders figures. pilot-size.py supports prospective planning. See [protocol](EXPERIMENTAL_PROTOCOL.md) for definitions and [field guide](FIELD_DATA_COLLECTION_GUIDE.md) for commands.
- [Results](EXPERIMENTAL_RESULTS.md), experimental_results.csv, experimental_results.json and statistical_analysis.csv are pending templates. New results go under ignored private/ by dataset. Inspect counts, inclusion decisions and privacy before release. Do not replace the templates with test fixtures.
- [Tests](RESEARCH_TEST_REPORT.md) cover the methodology and remaining gaps. [Paper handoff](CLAUDE_RESEARCH_PAPER_HANDOFF.md) summarizes manuscript changes.

## Boundaries

The branch supports one directed next-stop traversal per recording. Start at a surveyed origin and use the actual ordered road geometry. A long loss, a repeated alignment or a route diversion can leave ambiguous or unrecoverable progress. The selector is the shared reconstructed production geofence. Correct-target answer rates are a tracking diagnostic, not a test of a newly deployed selector. Server receipt is unavailable in ordinary responses. Acknowledgement timing includes return-path latency. Device suspension can prevent all callbacks, including transition events. Logging cannot recover events the browser never delivered.
