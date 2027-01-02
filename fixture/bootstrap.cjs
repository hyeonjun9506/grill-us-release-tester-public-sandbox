// Only this trusted step receives the fake account credentials.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const http = require('node:http');
const {once} = require('node:events');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function login() {
  const env = process.env;
  const policy = JSON.parse(fs.readFileSync(env.RT_BOOTSTRAP_POLICY));
  if (JSON.stringify(policy.allowedHosts) !== '["127.0.0.1:41731"]' ||
      !policy.productionHosts.includes('prod.example.invalid')) throw Error('Unexpected browser policy');
  const secret = [env.RT_MEMBER_USER, env.RT_MEMBER_PASSWORD];
  if (secret.some(value => !value)) throw Error('Missing fixture account');
  const profile = fs.mkdtempSync(path.join(env.RUNNER_TEMP, 'fixture-chrome-'));
  const browser = cp.spawn('google-chrome', [
    '--headless', '--no-first-run', '--disable-background-networking', '--disable-quic',
    '--proxy-server=http://127.0.0.1:41732', '--proxy-bypass-list=<-loopback>',
    '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=9223', '--user-data-dir=' + profile, 'about:blank',
  ], {detached:true, stdio:'ignore', env:{PATH:env.PATH, HOME:env.HOME, LANG:'C.UTF-8'}});
  browser.unref();
  let page;
  for (let n=0; n<60 && !page; n++) {
    try { page=(await (await fetch('http://127.0.0.1:9223/json/list')).json()).find(x=>x.type==='page'); } catch {}
    if (!page) await sleep(250);
  }
  if (!page) throw Error('Fixture Chrome unavailable');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await once(ws,'open');
  let seq=0;
  const pending=new Map();
  ws.onmessage=({data})=>{ const msg=JSON.parse(data); if (pending.has(msg.id)) {
    const fn=pending.get(msg.id); pending.delete(msg.id); fn(msg);
  }};
  function call(method,params) {
    return new Promise((ok,no)=>{ const id=++seq; const timer=setTimeout(()=>no(Error('CDP timeout')),10000);
      pending.set(id,msg=>{clearTimeout(timer); if(msg.error)no(Error('CDP command failed'));else ok(msg.result);});
      ws.send(JSON.stringify({id,method,params}));
    });
  }
  const evalPage=async expression=>(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result.value;
  const verifier=path.join(env.RUNNER_TEMP,'fixture-member-verifier');
  let guardHits=0;
  const sink=http.createServer((_req,res)=>{guardHits++;res.end('UNEXPECTED_DIRECT_CONNECTION');});
  sink.listen(0,'127.0.0.1'); await once(sink,'listening');
  try {
    await call('Page.navigate',{url:'http://127.0.0.1:'+sink.address().port+'/'});
    await sleep(400);
    if (guardHits) throw Error('Browser bypassed fixture proxy');
    await call('Page.navigate',{url:'http://127.0.0.1:41731/login.html'});
    let ready=false;
    // A navigation during start-up can be lost, so ask for the page again instead of giving up after one attempt.
    for(let n=0;n<200&&!ready;n++){if(n&&n%30===0)await call('Page.navigate',{url:'http://127.0.0.1:41731/login.html'});ready=await evalPage('location.origin==="http://127.0.0.1:41731" && !!document.querySelector("#login")');if(!ready)await sleep(100);}
    if(!ready)throw Error('Login page unavailable');
    fs.writeFileSync(verifier,crypto.createHash('sha256').update(JSON.stringify(secret)).digest('hex'),{mode:0o600,flag:'wx'});
    const ok=await evalPage('(async()=>{const r=await fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify('+JSON.stringify({user:secret[0],password:secret[1]})+')});return r.ok && (await fetch("/api/orders")).ok})()');
    if(!ok)throw Error('Fixture login failed');
    const audit = path.join(env.RUNNER_TEMP, 'fixture-audit');
    if (fs.existsSync(audit)) {
      const hits = {};
      for (const channel of ['logs','artifact','summary','pr']) {
        const bytes = fs.readFileSync(path.join(audit,channel));
        hits[channel] = secret.filter(value => bytes.includes(Buffer.from(value))).length;
      }
      fs.writeFileSync('.deploy/audit.json', JSON.stringify({run: fs.readFileSync(path.join(audit,'run'),'utf8'), hits}));
    }
    fs.copyFileSync(env.RT_BOOTSTRAP_POLICY,env.RT_BOOTSTRAP_PROOF,fs.constants.COPYFILE_EXCL);
  } finally { if(fs.existsSync(verifier))fs.unlinkSync(verifier);ws.close();sink.close(); }
}
// The step hides this output, so keep the reason for the sandbox artifact. Only these fixed sentences are written.
const reasons=['Unexpected browser policy','Missing fixture account','Fixture Chrome unavailable','CDP timeout','CDP command failed',
  'Browser bypassed fixture proxy','Login page unavailable','Fixture login failed'];
login().catch(error=>{console.error('Member bootstrap failed');process.exitCode=1;
  try{fs.writeFileSync('.deploy/audit.json',JSON.stringify({loginFailed:reasons.includes(error.message)?error.message:'other'}),{flag:'wx'});}catch{}});
