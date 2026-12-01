const fs=require('node:fs');
const mode=fs.readFileSync('.deploy/e2e-mode','utf8').trim();
console.log('Synthetic E2E '+(mode==='e2e-fail'?'failed':'passed'));
process.exitCode=mode==='e2e-fail'?1:0;
