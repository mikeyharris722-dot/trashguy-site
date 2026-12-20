const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const slots=[],effects=[],cleanups=new Map(),frames=new Map();let cursor=0,stateUpdates=0,id=0,observer,reduce=false,change;
const react={useRef(v){const i=cursor++;return slots[i]??={current:v}},useState(v){const i=cursor++;if(!(i in slots))slots[i]=v;return[slots[i],v=>{stateUpdates++;slots[i]=v}]},useEffect(fn,deps){const i=cursor++;if(!slots[i]||deps.some((v,n)=>v!==slots[i][n])){slots[i]=deps;effects.push(()=>{cleanups.get(i)?.();cleanups.set(i,fn())})}}};
const media={get matches(){return reduce},addEventListener(_,fn){change=fn},removeEventListener(){change=undefined}};
const moduleObject={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/home-giveaway-total.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{module:moduleObject,exports:moduleObject.exports,require:n=>n==='react'?react:require(n),Intl,matchMedia:()=>media,window:{IntersectionObserver:true},IntersectionObserver:class{constructor(fn){observer=fn}observe(){}disconnect(){}},requestAnimationFrame:fn=>{frames.set(++id,fn);return id},cancelAnimationFrame:i=>frames.delete(i)});
const Component=moduleObject.exports.default;const numberNode={textContent:'—'};
function render(props){cursor=0;const tree=Component(props);tree.props.ref.current={};for(const node of tree.props.children){if(node.props?.className==='home-giveaway-amount')node.props.children.props.ref.current=numberNode;}while(effects.length)effects.shift()();return tree}
function tick(time){const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(time))}
render({total:0,winners:0,loading:true});observer([{isIntersecting:true}]);render({total:16258,winners:514,loading:false});const updatesBefore=stateUpdates;
for(let time=0;time<=1000;time+=16)tick(time);tick(1100);
assert.equal(numberNode.textContent,'$16,258');assert.equal(stateUpdates,updatesBefore,'Animation must not trigger React renders');assert.equal(frames.size,0);
render({total:16300,winners:515,loading:false});tick(1200);tick(1350);assert.notEqual(numberNode.textContent,'$0');reduce=true;change();assert.equal(numberNode.textContent,'$16,300');assert.equal(frames.size,0);
render({total:17000,winners:516,loading:false});assert.equal(numberNode.textContent,'$17,000');reduce=false;
render({total:18000,winners:517,loading:false});assert(frames.size>0);for(const clean of cleanups.values())clean?.();assert.equal(frames.size,0);
console.log('PASS count-up reaches exact total with zero per-frame React updates; live changes continue from current value; reduced motion completes immediately; unmount cancels animation.');
