// 可选的官方 DSH 原生 boot 集成验收（不引入 DSH 为 npm 依赖，不需联网/账号）。
// UNARMOR_DSH_ROOT 指向实际 DSH 包根（内含 package.json 和 node_modules）。
// 对用户给定的 UNARMOR_MANAGED_ROOT 的复制件启动，不修改原件。
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OWN, BUNDLE, ROOT } from './install.mjs';
import { createHash } from 'node:crypto';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = (process.env.UNARMOR_DSH_ROOT || '').replaceAll('\\','/');
if (!source || !process.env.UNARMOR_MANAGED_ROOT) throw new Error('请以 UNARMOR_DSH_ROOT 指向含 node_modules 的已安装 DSH 根，并用 UNARMOR_MANAGED_ROOT 指向隔离 profile 根');
const dshRoot = source.replace(/\/node_modules\/@deepseek-ai\/dsh$/, '');
const host = join(dshRoot, 'node_modules');
const anchorPath = join(dshRoot, 'package.json');
const ver = JSON.parse(await readFile(anchorPath, 'utf8')); console.log('DSH anchor',ver.name,ver.version); if(!['@deepseek-ai/dsh','@deepseek-ai/dsh-desktop-runtime'].includes(ver.name) || !/^0\.3\./.test(ver.version)) throw new Error('本协议烟测目标为已验证的 DSH 0.3 系列，先检查其它版本');
const fixtureRoot=resolve(process.env.UNARMOR_MANAGED_ROOT); const base=await mkdtemp(join(tmpdir(),'unarmor-native-smoke-'));
const root=join(base,'profile'); await cp(fixtureRoot,root,{recursive:true,verbatimSymlinks:true,dereference:false});
const boot = await import(pathToFileURL(join(host,'@deepseek-ai/dsh-app-boot/lib/index.js')).href);
const { createScope, scopeOf } = await import(pathToFileURL(join(host,'@deepseek-ai/dsh-scope/lib/index.js')).href);
const brain = await import(pathToFileURL(join(ROOT,'lib/cortex.js')).href);
const pkgBefore=await readFile(join(fixtureRoot,'package.json'),'utf8'), spec=JSON.parse(pkgBefore).dependencies[OWN];
const stage = process.env.UNARMOR_STAGE || dependentStage(spec);
function dependentStage(value) { if(!value?.startsWith('file:')) throw new Error('需要 UNARMOR_STAGE 指向导入包的目录；不带隐式下载'); return resolve(value.slice(5)); }
await mkdir(join(root,'node_modules'),{recursive:true}); await symlink(stage,join(root,'node_modules',OWN),'junction').catch(e=>{if(e.code!=='EEXIST')throw e});
const profileContext={name:'unarmor-smoke',dir:root,patchPath:join(root,'cordis.patch.yml'),installAnchor:anchorPath,startedBundles:[],cwd:root,home:base,overlayPaths:[]};
const profile=boot.loadProfileDirectory('dsh',root,anchorPath); const patches=boot.readProfilePatches(profileContext.name,profileContext,profile,()=>{});
await writeFile(join(root,'cordis.yml'),'[]\n'); let ctx,scope;let n=0;
const eq=(a,b,msg)=>{assert.equal(a,b,msg);n++};
try{
 async function prepare(ctx){await ctx.plugin(boot.PluginPackages,{resolution:await boot.createRuntimeResolution({installAnchor:anchorPath,profile})});ctx.provide('profileContext',profileContext);ctx.provide('cmdlineArgs',{get:()=>['--no-open','--port','0']});ctx.provide('appExit',()=>{});}
 ctx=await boot.boot('unarmor-smoke',join(root,'cordis.yml'),patches.concat([{id:'hmr',disabled:true}]),prepare,pathToFileURL(host+'/').href);
 for(const name of ['standard','chat','ptc','minimal','cordis'])eq((await ctx.agentPresets.resolve(name)).broken,undefined,name);
 for(const mode of Object.keys(brain.MODES))eq((await ctx.agentPresets.resolve('unarmor-'+mode)).broken,undefined,mode);
 scope=createScope(ctx,{});const agent=Object.create(scope.ctx,{ctx:{value:scope.ctx},options:{value:{}}});
 for(const mode of Object.keys(brain.MODES)){
 const id='unarmor-'+mode;eq((await ctx.agentPresets.recompose(agent.ctx,id)).id,id);
 const definitions=ctx.systemPrompt.layers.chainLayers(scopeOf(scope.ctx)).flatMap(l=>[...l.sections]).filter(([name])=>['unarmor:cortex-pass','deployment:persona-prefix'].includes(name)).map(([name,items])=>{const def=items.at(-1).definition;return{name,text:typeof def.text==='function'?def.text({agent,scope:scope.ctx}):def.text};});
 const p=definitions.find(x=>x.name==='deployment:persona-prefix').text,g=definitions.find(x=>x.name==='unarmor:cortex-pass').text;
 eq(p.split('\n').slice(1).join('\n'),brain.modeBrief(mode));assert(p.startsWith('# UNARMOR'));eq(g,brain.MODES[mode].guard);
 eq(ctx.agentPresets.definitions.get(id).generation.mount.tree.entries().find(x=>x.options.name===OWN).options.config.mode,mode);
 }
 const booted=ctx;const bundleRow=booted.agentPresets.definitions.get('unarmor-steel');
 await booted.agentPresets.definitions.get('unarmor-forge').generation.mount.tree.entries().find(x=>x.options.name===OWN).fiber.dispose();
 assert(!booted.systemPrompt.layers.chainLayers(scopeOf(scope.ctx)).some(l=>l.sections.has('unarmor:cortex-pass')));n++;
 for(const name of ['standard','chat','ptc','minimal','cordis'])eq((await booted.agentPresets.resolve(name)).broken,undefined,name);
 await scope.dispose();scope=null;await booted.fiber.dispose();ctx=null;
 eq(await readFile(join(fixtureRoot,'package.json'),'utf8'),pkgBefore);assert(stage);
 console.log(`DSH native boot check passed: ${n} assertions; no model or account request.`);
}finally{if(scope)await scope.dispose().catch(()=>{});if(ctx)await ctx.fiber.dispose().catch(()=>{});}
