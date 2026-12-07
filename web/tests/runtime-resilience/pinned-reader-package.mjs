import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {existsSync,mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const script=resolve(import.meta.dirname,'../../../Tools/package_web_runtime_compat.mjs');
const root=mkdtempSync(join(tmpdir(),'lifelens-reader-package-'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const commit='a'.repeat(40);
const js=Buffer.from('export const fixture = true;');
const wasm=Buffer.from([0,97,115,109,1,0,0,0]);
const args=[commit,hash(js),hash(wasm)];
const run=(...param)=>spawnSync(process.execPath,[script,...param],{encoding:'utf8'});
try{
 const input=join(root,'verified-runtime'),pack=join(root,'pinned.json'),out=join(root,'public');
 mkdirSync(input);
 writeFileSync(join(input,'RUNTIME_COMMIT.txt'),commit+'\n');
 writeFileSync(join(input,'lifelens_core.js'),js);
 writeFileSync(join(input,'lifelens_core.wasm'),wasm);
 assert.equal(run('pack',input,pack,...args).status,0);
 assert.equal(run('stage',pack,out,...args).status,0);
 assert.deepEqual(readFileSync(join(out,'runtime-compat',commit,'lifelens_core.js')),js);
 assert.deepEqual(readFileSync(join(out,'runtime-compat',commit,'lifelens_core.wasm')),wasm);
 assert.notEqual(run('stage',pack,out,...args).status,0,'existing pinned path must not be overwritten');
 assert.notEqual(run('stage',pack,join(root,'wrong-commit'),'b'.repeat(40),...args.slice(1)).status,0);
 assert.equal(existsSync(join(root,'wrong-commit')),false);
 const archive=JSON.parse(readFileSync(pack,'utf8'));
 for(const name of ['js','wasm']){
  const tampered=join(root,'tampered-'+name+'.json'),target=join(root,'reject-'+name);
  writeFileSync(tampered,JSON.stringify({...archive,[name]:Buffer.from('changed').toString('base64')}));
  assert.notEqual(run('stage',tampered,target,...args).status,0);
  assert.equal(existsSync(target),false,'must not stage any unverified file');
 }
 console.log('PASS pinned save-reader package: exact pair, overwrite protection, manifest mismatch and both tamper cases');
}finally{
 rmSync(root,{recursive:true,force:true});
}
