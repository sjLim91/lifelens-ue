// Only accept the expected, first-party reader pair and never execute pack contents.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
const [mode,src,dst,commit,jsHash,wasmHash]=process.argv.slice(2);
assert(/^[a-f0-9]{40}$/.test(commit));
assert(/^[a-f0-9]{64}$/.test(jsHash));assert(/^[a-f0-9]{64}$/.test(wasmHash));
const names=['lifelens_core.js','lifelens_core.wasm'];
const digest=b=>createHash('sha256').update(b).digest('hex');
const read=async folder=>{
 assert.equal((await fs.readFile(path.join(folder,'RUNTIME_COMMIT.txt'),'utf8')).trim(),commit);
 return Promise.all(names.map(file=>fs.readFile(path.join(folder,file))));
};
const validate=([js,wasm])=>{
 assert.equal(digest(js),jsHash,'compat JS does not match the archived release');
 assert.equal(digest(wasm),wasmHash,'compat WASM does not match the archived release');
};
if(mode==='pack'){
 const bytes=await read(src);validate(bytes);
 await fs.writeFile(dst,JSON.stringify({commit,js:bytes[0].toString('base64'),wasm:bytes[1].toString('base64')}),{flag:'wx'});
}else if(mode==='stage'){
 const file=JSON.parse(await fs.readFile(src,'utf8'));
 assert.equal(file.commit,commit);
 const bytes=[Buffer.from(file.js,'base64'),Buffer.from(file.wasm,'base64')];validate(bytes);
 // Do not let release metadata select a filesystem path.
 const folder=path.join(dst,'runtime-compat',commit);
 await fs.mkdir(path.dirname(folder),{recursive:true});
 await fs.mkdir(folder);
 for(let i=0;i<names.length;i++)await fs.writeFile(path.join(folder,names[i]),bytes[i],{flag:'wx'});
 await fs.writeFile(path.join(folder,'RUNTIME_COMMIT.txt'),commit+'\n',{flag:'wx'});
 await fs.writeFile(path.join(folder,'SHA256SUMS.txt'),[jsHash,wasmHash].map((x,i)=>x+'  '+names[i]+'\n').join(''),{flag:'wx'});
}else{
 throw Error('Use pack or stage');
}
