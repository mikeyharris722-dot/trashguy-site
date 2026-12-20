const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, mocks = {}, globals = {}) {
  const module = {exports: {}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022},
  }).outputText, {module, exports: module.exports, require: name => name in mocks ? mocks[name] : require(name), ...globals});
  return module.exports;
}
const state = [], effects = [];
let cursor = 0, first = true;
const react = {
  useState(initial) { const i = cursor++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], value => state[i] = typeof value === 'function' ? value(state[i]) : value]; },
  useRef(initial) { const i = cursor++; if (!(i in state)) state[i] = {current: initial}; return state[i]; },
  useEffect(fn) { if (first) effects.push(fn); },
  useMemo(fn) { return fn(); },
};
const oldDraw = {id: 'old', entries: [{username: 'old_winner'}], postUrl: 'https://x.com/trashguy__/status/123', draw: {winner: {username: 'old_winner'}, createdAt: '2026-12-20T10:00:00Z'}};
const CashWheelFace = () => null;
let localTestEntries,savedTestDraw;const actions=[],spinTimers=[];
const entriesModule=load('lib/x-giveaway.ts');
const UI = load('components/x-giveaway-admin.tsx', {
  react,
  '@/lib/site-fetch': {siteFetch: async (_url,init) => {
    let result={snapshots:[oldDraw],localTestEntries};
    if(init){const body=JSON.parse(init.body);actions.push(body);
      if(body.action==='snapshot'){savedTestDraw={id:'test-draw',entries:entriesModule.eligibleEntries(body.entries,body.author,body.excluded).entries,postUrl:'',createdAt:'2026-12-20T12:00:00Z'};result=savedTestDraw;}
      if(body.action==='draw'){savedTestDraw={...savedTestDraw,draw:{index:0,winner:savedTestDraw.entries[0],createdAt:'2026-12-20T12:00:05Z'}};result=savedTestDraw;}
      if(body.action==='clearLocalTestEntries'){localTestEntries=undefined;result={ok:true};}
    }
    return {ok:true,json:async()=>result};
  }},
  '@/lib/x-giveaway': load('lib/x-giveaway.ts'),
  './trash-cash-wheel': {CashWheelFace},
}, {Date, setTimeout:fn=>{spinTimers.push(fn);return 1;},clearTimeout,crypto:require('node:crypto').webcrypto,requestAnimationFrame:fn=>fn()}).default;
function render() { cursor = 0; const tree = UI(); first = false; return tree; }
function nodes(tree, output = []) { if (!tree || typeof tree !== 'object') return output; output.push(tree); for (const child of [].concat(tree.props?.children || []).flat(Infinity)) nodes(child, output); return output; }
function text(tree) { if (typeof tree === 'string' || typeof tree === 'number') return String(tree); if (!tree || typeof tree !== 'object') return ''; return [].concat(tree.props?.children || []).flat(Infinity).map(text).join(' '); }
function button(tree, label) { const found = nodes(tree).find(n => n.type === 'button' && text(n).trim() === label); assert(found, 'Missing button: ' + label); return found; }
(async () => {
  render(); effects.forEach(fn => fn()); await new Promise(setImmediate);
  let tree = render();
  assert(text(tree).includes('@ old_winner') || text(tree).includes('@old_winner'));
  assert(!text(tree).includes('Complete participant list'));
  assert(!nodes(tree).some(n => n.type === 'input'));
  button(tree, 'New giveaway').props.onClick(); tree = render();
  assert(!text(tree).includes('Complete participant list'));
  assert(!text(tree).includes('Recent Twitter winners'));
  assert.equal(nodes(tree).find(n => n.type === 'input' && n.props.placeholder?.startsWith('https://')).props.value, '');
  const textarea = nodes(tree).find(n => n.type === 'textarea');
  textarea.props.onChange({target: {value: '@fresh_user'}}); tree = render();
  button(tree, 'Add usernames').props.onClick(); tree = render();
  assert(nodes(tree).some(n => n.type === CashWheelFace && n.props.labels[0] === '@fresh_user' && n.props.theme === 'twitter'));
  button(tree, 'Finish').props.onClick(); tree = render();
  assert(!text(tree).includes('Complete participant list'));
  assert(!nodes(tree).some(n => n.type === CashWheelFace));
  assert(text(tree).includes('old_winner'));
  button(tree, 'New giveaway').props.onClick(); tree = render();
  assert(!text(tree).includes('Complete participant list'));
  assert(!text(tree).includes('Recent Twitter winners'));
  const face = load('components/trash-cash-wheel.tsx', {react}).CashWheelFace;
  const cash = nodes(face({labels: [1, 2, 3], rotation: 0, spinning: false}));
  const twitter = nodes(face({labels: ['@a', '@b', '@c'], rotation: 0, spinning: false, usernames: true, theme: 'twitter'}));
  assert.deepEqual(cash.filter(n => n.type === 'path').map(n => n.props.fill), ['#7e22ce', '#db2777', '#2563eb']);
  assert.deepEqual(twitter.filter(n => n.type === 'path').map(n => n.props.fill), ['#7e22ce', '#111111', '#ffffff']);
  assert.equal(twitter.filter(n => n.type === 'text')[2].props.fill, '#111111');
  state.length=0;effects.length=0;first=true;
  localTestEntries=[...Array.from({length:11},(_,i)=>({username:'test_entrant'+String(i+1).padStart(2,'0')})),{username:'TEST_ENTRANT01'},{username:'trashguy__'}];
  render();effects.forEach(fn=>fn());await new Promise(setImmediate);tree=render();
  assert(nodes(tree).some(n=>n.type===CashWheelFace&&n.props.labels.length===11));
  assert.equal(button(tree,'Spin').props.disabled,false);
  assert(text(tree).includes('LOCAL TEST'));
  await button(tree,'Spin').props.onClick();tree=render();
  assert(nodes(tree).some(n=>n.props?.role==='dialog'));
  assert(!text(tree).includes('Recent Twitter winners'));
  spinTimers.pop()();tree=render();
  const winnerDialog=nodes(tree).find(n=>n.props?.role==='dialog');
  assert(text(winnerDialog).includes('test_entrant01'));
  assert.equal(button(winnerDialog,'Finish').props.disabled,false);
  button(winnerDialog,'Finish').props.onClick();await new Promise(setImmediate);tree=render();
  assert(text(tree).includes('Recent Twitter winners'));
  assert(text(tree).includes('test_entrant01'));
  assert(!nodes(tree).some(n=>n.type==='input'||n.props?.role==='dialog'));
  assert(actions.some(a=>a.action==='clearLocalTestEntries'));
  assert(!nodes(tree).some(n=>n.type===CashWheelFace));
  console.log('PASS local 13-row sample auto-populates 11 eligible accounts, Spin is enabled, test data is labelled and Done clears the local draft.');
  console.log('PASS clean Twitter start/done/restart, no restored queue, history retained, manual entries on wheel, purple/black/white contrast, unchanged cash palette.');
})().catch(error => {console.error(error); process.exitCode = 1;});
