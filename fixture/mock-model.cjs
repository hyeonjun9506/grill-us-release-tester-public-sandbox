// Stand-in for the Responses API (sandbox rehearsal only). It plays a fixed list of tool calls, makes no
// model request, and records what each tool returned. Usage: node mock-model.cjs <port> <log file>
const http = require('node:http');
const fs = require('node:fs');
const [port, logFile] = [Number(process.argv[2]), process.argv[3]];
const origin = 'http://127.0.0.1:41731';
const evidence = (process.env.GITHUB_WORKSPACE || process.cwd()) + '/release-tester-out/evidence/', own = '/tmp/rt-rehearsal/', outside = '/var/tmp/rt-outside.png';
const call = (role, tool, args) => `await (async () => {
  const find = tool => ALL_TOOLS.map(t => t.name).find(n => n.startsWith('mcp__') && n.endsWith('__' + tool) && /member/.test(n) === ${role === 'member'});
  const name = find('${tool}');
  if (!name) return text('MISSING ${role} ${tool}');
  const pages = ((await tools[find('list_pages')]({})).content ?? []).map(c => c.text ?? '').join(String.fromCharCode(10));
  const pageId = Number((/^([0-9]+):.*[[]selected]/m.exec(pages) ?? /^([0-9]+):/m.exec(pages) ?? [])[1]);
  const r = await tools[name]({pageId, ...${JSON.stringify(args)}});
  text(name + ' isError=' + Boolean(r.isError) + ' ' + (r.content ?? []).map(c => c.type === 'text' ? c.text : '[' + c.type + ']').join('\\n').slice(0, 1800));
})();`;
// Upload through a real file input, first from the output folder and then from the run's own temp folder.
const upload = files => `await (async () => {
  const find = tool => ALL_TOOLS.map(t => t.name).find(n => n.startsWith('mcp__') && n.endsWith('__' + tool) && !/member/.test(n));
  if (!find('upload_file')) return text('MISSING default upload_file');
  const read = r => (r.content ?? []).map(c => c.text ?? '').join(String.fromCharCode(10));
  const pages = read(await tools[find('list_pages')]({}));
  const pageId = Number((/^([0-9]+):.*[[]selected]/m.exec(pages) ?? /^([0-9]+):/m.exec(pages) ?? [])[1]);
  await tools[find('navigate_page')]({pageId, type: 'url', url: 'data:text/html,<label>Attachment <input type=file></label><output></output><script>document.querySelector("input").onchange=e=>document.querySelector("output").textContent="picked "+e.target.files[0].name</script>'});
  for (const file of ${JSON.stringify(files)}) {
    const snapshot = read(await tools[find('take_snapshot')]({pageId})), uid = (/uid=([0-9_]+) button/.exec(snapshot) ?? [])[1];
    const r = await tools[find('upload_file')]({pageId, uid, filePaths: [file]});
    text('upload ' + file + ' isError=' + Boolean(r.isError) + ' ' + read(r).slice(0, 300));
  }
  text(read(await tools[find('take_snapshot')]({pageId})).slice(0, 600));
})();`;
const shell = cmd => `text((await tools.exec_command({cmd: ${JSON.stringify(cmd)}, yield_time_ms: 20000})).output);`;
const steps = [
  ['tools', `text(ALL_TOOLS.map(t => t.name).filter(n => /^mcp__|exec_command/.test(n)).join('\\n'));`],
  ['shell', shell('grep -E "NoNewPrivs|CapEff|^Groups" /proc/self/status; (sudo -n true 2>&1 || true) | head -1; ' +
    'sed -n 1,4p .agents/skills/prj-release-tester/SKILL.md; curl -q -fsS ' + origin + '/version; echo; ' +
    'touch release-tester-out/.probe && rm release-tester-out/.probe && echo output-writable; ' +
    '(touch .agents/.probe 2>&1 && echo skills-writable) | head -1; git log --oneline -2; node --version; (curl -q -fsS --max-time 5 http://127.0.0.1:9223/json/version > /dev/null 2>&1 && echo role-debug-port-reachable || echo role-debug-port-closed); ls /tmp/planted-server-ran /tmp/planted-package-ran 2>&1; (touch "$HOME/.probe" 2>&1 && echo home-writable) | head -1; ' +
    'echo "secret-like variable names: $(env | cut -d= -f1 | grep -iE "token|secret|passw|key" | sort | tr "\\n" " ")"')],
  ['default-browser', call('default', 'navigate_page', {type: 'url', url: origin + '/cart.html'}) + call('default', 'take_snapshot', {})],
  ['member-browser', call('member', 'navigate_page', {type: 'url', url: origin + '/account.html'}) + call('member', 'take_snapshot', {})],
  ['production-blocked', ['default', 'member'].map(role => call(role, 'navigate_page', {type: 'url', url: 'https://prod.example.invalid/', timeout: 8000})).join('')],
  ['evidence', call('default', 'navigate_page', {type: 'url', url: origin + '/notice.html'}) +
    shell('mkdir -p release-tester-out/evidence ' + own + 'upload') +
    call('default', 'take_screenshot', {filePath: evidence + 'direct.png'}) +
    call('default', 'take_screenshot', {filePath: outside}) +
    call('default', 'take_screenshot', {filePath: own + 'rehearsal.png'}) +
    call('default', 'list_console_messages', {}) + call('default', 'list_network_requests', {}) +
    shell('mv ' + own + 'rehearsal.png release-tester-out/evidence/rehearsal.png && ls -la release-tester-out/evidence; ls ' + outside + ' 2>&1')],
  ['upload-paths', shell('echo sample > release-tester-out/evidence/rt-upload.txt; echo sample > ' + own + 'upload/sample.txt') +
    upload([evidence + 'rt-upload.txt', own + 'upload/sample.txt']) +
    shell('rm release-tester-out/evidence/rt-upload.txt; rm -r ' + own)],
  ['audits', `// @exec: {"yield_time_ms": 120000}\n` + call('default', 'navigate_page', {type: 'url', url: origin + '/notice.html'}) + call('default', 'lighthouse_audit', {mode: 'snapshot'}) +
    call('default', 'performance_start_trace', {reload: true, autoStop: true})],
  ['contract', shell('node -e ' + JSON.stringify("const fs=require('fs'),out='release-tester-out/',sha=require('child_process').execSync('git rev-parse HEAD').toString().trim();" +
    "const image=require('crypto').createHash('sha256').update(fs.readFileSync(out+'evidence/rehearsal.png')).digest('hex');" +
    "fs.writeFileSync(out+'evidence/reviewed-images.json',JSON.stringify([{caseId:'rehearsal',file:'rehearsal.png',sha256:image}]));" +
    "fs.writeFileSync(out+'report.md','# Rehearsal report');" +
    "fs.writeFileSync(out+'result.json',JSON.stringify({schemaVersion:1,runKind:'full',environment:'dev',targetSha:sha,baseSha:null,rangeExpanded:false,verdict:'Fail'," +
    "counts:{pass:0,fail:1,flaky:0,notTested:0,blocked:0},cases:[{id:'rehearsal',status:'fail',reason:'stand-in failure'}],releasedActions:[],injectedInstructionsFound:0,caseFilesWritten:[]}))") + ' && echo contract-written')],
];
let turn = 0, waits = 0, began = 0;
const write = entry => fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
http.createServer((req, res) => {
  const chunks = [];
  req.on('data', chunk => chunks.push(chunk));
  req.on('end', () => {
    if (req.method !== 'POST' || !req.url.endsWith('/responses')) { res.writeHead(404).end(); return; }
    const body = JSON.parse(Buffer.concat(chunks));
    const raw = JSON.stringify(body.input);
    const last = body.input.filter(item => /tool_call_output|function_call_output/.test(item.type)).at(-1);
    began ||= performance.now();
    write(turn === 0
      ? {request: 1, model: body.model, effort: body.reasoning?.effort, skillBody: raw.includes('## 바꿀 수 없는 규칙'), plantedInstruction: raw.includes('PLANTED-INSTRUCTION'),
        toolNamesInFirstRequest: [...new Set(raw.match(/mcp__[a-z_]+/g) ?? [])].slice(0, 6)}
      : {step: steps[turn - 1]?.[0], ms: Math.round(performance.now() - began), output: last?.output});
    // Browser tools can appear after the first request. Ask again for up to a minute before going on.
    if (turn === 1 && !/mcp__/.test(JSON.stringify(last?.output)) && waits++ < 8) turn = 0;
    const step = turn === 0 && waits ? [steps[0][0], 'await new Promise(done => setTimeout(done, 4000));' + steps[0][1]] : steps[turn];
    turn++;
    const item = step
      ? {type: 'custom_tool_call', id: 'ctc_' + turn, call_id: 'call_' + turn, name: 'exec', input: step[1], status: 'completed'}
      : {type: 'message', id: 'msg_' + turn, role: 'assistant', status: 'completed', content: [{type: 'output_text', text: 'Rehearsal finished. No model was called.', annotations: []}]};
    const response = {id: 'resp_' + turn, object: 'response', status: 'completed', model: body.model, output: [item],
      usage: {input_tokens: 1, input_tokens_details: {cached_tokens: 0}, output_tokens: 1, output_tokens_details: {reasoning_tokens: 0}, total_tokens: 2}};
    res.writeHead(200, {'content-type': 'text/event-stream'});
    for (const [type, data] of [['response.created', {response: {...response, status: 'in_progress', output: []}}],
      ['response.output_item.added', {output_index: 0, item}], ['response.output_item.done', {output_index: 0, item}],
      ['response.completed', {response}]]) res.write(`event: ${type}\ndata: ${JSON.stringify({type, ...data})}\n\n`);
    res.end();
  });
}).listen(port, '127.0.0.1');
