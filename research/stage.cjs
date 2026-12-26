const fs = require("node:fs");
process.chdir(__dirname);
if (process.argv[2] !== "--refresh-hook") {
  fs.mkdirSync("pilot");
  for (const f of [
    "public",
    "src",
    "next.config.mjs",
    "package.json",
    "package-lock.json",
    "jsconfig.json",
    "postcss.config.mjs",
  ])
    fs.cpSync("../frontend/" + f, "pilot/" + f, { recursive: true });
  for (const f of ["study.html", "study.js", "logger.js"])
    fs.copyFileSync(f, "pilot/public/" + f);
  fs.copyFileSync("logger.js", "pilot/src/hooks/logger.js");
}
const path = "pilot/src/hooks/useDriverLocation.js";
let src = fs.readFileSync("../frontend/src/hooks/useDriverLocation.js", "utf8");
function change(a, b) {
  if (src.split(a).length !== 2) throw Error("Hook changed: " + a);
  src = src.replace(a, b);
}
change(
  "import { useEffect",
  'import {gps as captureFix,status,log} from "./logger";\nimport { useEffect',
);
change(
  'gpsMark(traceId,"pending_fix_expired',
  'status(item.ref,"expired_or_old"); gpsMark(traceId,"pending_fix_expired',
);
change(
  "lastSubmitted = timestamp;",
  'lastSubmitted = timestamp; status(item.ref,"sending");',
);
change(
  'gpsMark(traceId,"http_response"',
  'status(item.ref,"accepted",updated?._gpsTrace?.serverReceivedAt); gpsMark(traceId,"http_response"',
);
change(
  'gpsMark(traceId,"http_error"',
  'status(item.ref,error.response?.status||"network_or_abort"); gpsMark(traceId,"http_error"',
);
change(
  "if (!active || permissionDenied || accessEnded) return;",
  'const ref=captureFix(coords,timestamp); if (!active || permissionDenied || accessEnded){status(ref,"inactive");return;}',
);
change(
  'gpsMark(traceId,"fix_rejected_quality"',
  'status(ref,"quality"); gpsMark(traceId,"fix_rejected_quality"',
);
change(
  'gpsMark(traceId,"fix_rejected_order"',
  'status(ref,"order"); gpsMark(traceId,"fix_rejected_order"',
);
change(
  "if (!navigator.onLine) { report",
  'if (!navigator.onLine) { status(ref,"offline"); report',
);
change(
  "if (pending) gpsMark",
  'if(pending)status(pending.ref,"replaced"); if (pending) gpsMark',
);
change("pending = {coords", "pending = {ref,coords");
change("}, error => {", '}, error => { log("gps_error",{code:error.code});');
change(
  "if (permissionDenied) pending = null;",
  'if (permissionDenied){status(pending?.ref,"permission");pending=null;}',
);
change(
  "signalRevision++; pending=null;",
  'signalRevision++;status(pending?.ref,"disconnected");pending=null;',
);
change(
  "active=false; pending=null;",
  'active=false;status(pending?.ref,"cleanup");pending=null;',
);
change(
  "|| accessEnded) pending = null;",
  '|| accessEnded){status(pending?.ref,"cancelled");pending=null;}',
);
change(
  "if (!window.isSecureContext || !navigator.geolocation) {",
  'if (!window.isSecureContext || !navigator.geolocation) {log("unavailable");',
);
fs.writeFileSync(path, src);
