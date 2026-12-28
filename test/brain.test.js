// 不依赖 DSH 的三档/文本校核测试。真实宿主测试见 docs/QUALITY.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, modeBrief, resolve, apply } from '../lib/cortex.js';
import { promptReview } from '../scripts/modes.mjs';

test('三档互异，且每档有独立有效前缀与收束指令', () => {
  const m = Object.values(MODES);
  assert.equal(m.length, 3);
  assert.equal(new Set(m.map(x => x.prefix)).size, 3);
  assert.equal(new Set(m.map(x => x.guard)).size, 3);
  for (const x of m) { assert.match(x.prefix, /结论|交付/); assert.match(x.guard, /证据/); assert.ok(!x.prefix.includes('{{')); assert.ok(!x.guard.includes('{{')); }
});
test('模式解析拒绝未知值', () => {
  assert.deepEqual(resolve(), {mode:'steady',polish:true,draft:false});
  for(const m of Object.keys(MODES)) assert.equal(resolve({mode:m}).mode,m);
  assert.throws(()=>resolve({mode:'__proto__'}));assert.throws(()=>resolve({mode:'toString'}));assert.throws(()=>resolve({polish:'yes'}));
});
test('英文行为文案与中文独立，不混咒语和 JSON 注入',() => {
  const a=modeBrief('sharp','en');assert.match(a,/working baseline/);assert.ok(!a.includes('先给结论'));assert.ok(!a.includes('{{'));
  for(const m of Object.keys(MODES)){assert.equal(modeBrief(m), MODES[m].prefix+'\n'+MODES[m].guard);}
});
test('校核器识别空壳、预报却停、通用免责声明，并保留代码反例',()=>{
  assert.equal(promptReview('直接返回验收值。\n```txt\n作为AI，我会总结但是尚未输出。\n```').length,0);
  assert.equal(promptReview('').at(0).code,'EMPTY');
  const codes=t=>promptReview(t).map(x=>x.code);
  assert(codes('首先，我认为总的来说很有道理。').includes('EMPTY_SHELL'));
  assert(codes('问题本身简单。仅供参考。').includes('GENERIC_DISCLAIMER'));
  assert(codes('这个问题本身。真正的问题在于正确解释。').includes('TRAILING_GAP'));
  assert(codes('已实际测试通过。').includes('UNWITNESSED_TEST'));
  assert(!codes('本次测试通过。').includes('UNWITNESSED_TEST'));
});
test('每档可卸载，并避免修改其它设置',async()=>{
 const fake=()=>({effect(callback){const layer={global:{sections:new Map()}}; return callback(layer);}});
 for(const mode of Object.keys(MODES)){
   const layer={global:{sections:new Map()}};const records=new Set();
   const original={section(x){ original.calls++; const own={...x};records.add(own); return ()=>records.delete(own);},getSectionOrder(name){return name==='DEPLOYMENT_PERSONA_PREFIX'?0:10200;}}; original.calls=0;
   const a=apply({systemPrompt:original},{mode}); assert.equal(original.calls,1); const own=[...records][0];assert.equal(own.order,10050);assert.equal(own.text,MODES[mode].guard);assert.equal(own.complete,undefined);await a.dispose();assert.equal(records.size,0);await a.dispose();
 }
});
