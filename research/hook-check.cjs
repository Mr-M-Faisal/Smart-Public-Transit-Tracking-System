const fs = require("node:fs");
process.chdir(__dirname);
const original = fs.readFileSync(
  "../frontend/test/driver-gps.test.cjs",
  "utf8",
);
const source = original.replace(
  '{ react, "../lib/transit/gpsDiagnostics"',
  '{ react, "./logger": logger, "../lib/transit/gpsDiagnostics"',
);
if (source === original) throw Error("Driver harness changed");
fs.mkdirSync("pilot/test", { recursive: true });
fs.writeFileSync(
  "pilot/test/pilot.test.cjs",
  `
const audit=[]
const logger={gps:(coords,c)=>{audit.push(['fix',c]);return c},status:(ref,result)=>audit.push([result,ref]),log:(event)=>audit.push([event])}
` +
    source +
    `
test('logs callbacks before filtering and links accepted upload',async()=>{
 const rig=await setup()
 const old=Date.now()-60000,valid=fix()
 audit.length=0
 await rig.success({...fix(),timestamp:old})
 await rig.success(valid)
 assert.deepEqual(audit.slice(0,5),[['fix',old],['quality',old],['fix',valid.timestamp],['sending',valid.timestamp],['accepted',valid.timestamp]])
 rig.failure({code:1})
 assert(audit.some(([event])=>event==='gps_error'))
 rig.cleanup()
})
`,
);
