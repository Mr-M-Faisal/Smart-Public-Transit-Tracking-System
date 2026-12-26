# Smart Safar • manuscript handoff

**Evidence status:** No consented field trips, independent arrival logs or real-trace replays supplied. No valid performance numbers, statistical findings, sample size or production claims. Keep Tables A and B pending. Synthetic fixtures test code only. Retain the method and evaluation design framing.

## Revise Sections IV–VI

- The checked-out origin/main matched 433f0f43c0fac7b056f89d7c69feaa668825fecf. Distinguish the original static inspection from subsequent local testing. The proposed method now exists in an offline research branch. Normal app behavior is unchanged.
- watchPosition requests high accuracy with 10 s maximumAge and 20 s timeout. Client requires ≤100 m and capture age 0–30 s. HTTP PATCH uploads, one active and one replaceable pending. Socket.IO broadcasts. Server accepts omitted accuracy and substitutes receipt time for missing legacy capture timestamps. Stored capture order is strict. A 50 m geofence advances one nonterminal target per fresh update. Terminal sets a flag. ETA reads do not advance.
- B0 seconds = 3600 dH(km) / mean last five supplied km/h. Empty history defaults to 20. Withhold below 1 km/h, over 7200 s or age over 30 s. Preserve rounded 0.1 min only for display parity. B1 changes distance to directed arc. B2 uses median consecutive projected m/s. B3 uses development median departure-to-arrival times × remaining segment fraction by direction, with AM/PM only for ≥10 trips and pooled fallback.
- P uses a = max(0,t−c), Δ = min(a,cap), D = max(0,S−s−vΔ), ETA = D/v in SI units. Withhold stale, missing or slow estimates. At zero remaining distance require arc and radial consistency for approaching. Status-only outputs are unanswered. No intermediate dwell for next stop. Replace next-stop dwell ablation with no-age and mean-speed alternatives.
- Use chronological development, interval calibration and test partitions. Lock pilot choices before testing. On each 5 s travel grid, supply observer target only. Score time until first service halt or signed-point pass. Report geofence misses and wrong targets separately. Distinguish ACK delay from server receipt. Natural conditions and 10/20/30 s offline replay masks are separate.
- For e = predicted − observed use [max(0,predicted−q90), max(0,predicted−q10)] by method, scenario, age and accuracy, with pooled sparse fallback. Nominal 80%, 75–85% prospective criterion. Five-way common answers for accuracy. All eligible for availability. Paired trip median AE differences P minus baseline, two-sided signed ranks, four-way Holm, Walsh effect and trip bootstrap. No coverage guarantee.

## Suggested captions after data collection

1. Mean absolute error on common next-stop queries with trip-bootstrap 95% intervals.
2. Median absolute error on the same queries with trip-bootstrap 95% intervals.
3. Signed errors, median and 10th–90th percentiles.
4. Mean absolute error by fix-age band.
5. Common-query MAE under recorded timing and three update masks.
6. Observed interval coverage against 80% nominal and mean width in seconds, shown as two panels.
7. Numeric ETA availability over all eligible queries.
8. Paired per-trip median AE differences with 95% intervals. Negative values favor P.

Before submission document consent, clock uncertainty, phone/browser conditions, missing records, route dependence and actual trip counts. A 10–15-trip pilot is planned. Local tests cannot establish empirical advantage. Database-dependent tests remain blocked. See EXPERIMENTAL_PROTOCOL.md for provisional constants and RESEARCH_TEST_REPORT.md for test scope.
