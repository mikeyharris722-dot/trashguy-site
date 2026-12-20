const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const moduleObject={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/home-giveaway-total.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{module:moduleObject,exports:moduleObject.exports,require,Intl,requestAnimationFrame:()=>{throw Error('Counter must not schedule number animation')}});
const Component=moduleObject.exports.default;
function amount(props){const tree=Component(props);return tree.props.children.find(n=>n.props.className==='home-giveaway-amount')}
const loading=amount({total:0,winners:0,loading:true});assert.equal(loading.props.children.props.children,'—');
const ready=amount({total:16258,winners:514,loading:false});assert.equal(ready.props.children.props.children,'$16,258');assert.equal(ready.props['aria-label'],'$16,258 given away');
assert.equal(ready.props.children.key,amount({total:16258,winners:514,loading:false}).props.children.key,'Unrelated rerenders must not restart the transition');
const updated=amount({total:16300,winners:515,loading:false});assert.equal(updated.props.children.props.children,'$16,300');assert.notEqual(updated.props.children.key,ready.props.children.key);
for(const value of [NaN,Infinity,-5])assert.equal(amount({total:value,winners:0,loading:false}).props.children.props.children,'$0');
assert(fs.readFileSync('app/globals.css','utf8').includes('@media(prefers-reduced-motion:no-preference){.home-total-ready'));
console.log('PASS loading never shows a false zero; final total appears immediately with no intermediate counts or frame loop; unrelated renders retain the transition key; live changes use the new total; reduced-motion preference respected.');
