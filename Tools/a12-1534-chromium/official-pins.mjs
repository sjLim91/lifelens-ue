import {readFileSync as read,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {digest,pins,same} from './verify.mjs';
export const branch='refs/heads/validation/a12-1534-production-membership-browser';
export const build=Object.freeze({head:'fa68b5cf9cd6f3654dab699a0ccd618ba03d111a',
  root:'e009c88c1fce4be0c2c43ed1ac71f7dc526369e8',run:51318398527,artifact:17656623337,
  officialArchiveSha256:'dca8d2db93824925bf13c22edddd99636763cdda21e96f05fcc53171c4a1ae16',
  wasmSha256:'408123a7edd2284dc6ef6aaeaa11ba52e3db66ae96accf658374fc8363a35008',jsSha256:pins.js});
export async function actualLatest(folder){
 same(readdirSync(folder).sort(),['lifelens_core.js','lifelens_core.wasm'],'official artifact exact extracted members');
 same(await digest(read(join(folder,'lifelens_core.js'))),build.jsSha256,'fa68 official JS hash');
 same(await digest(read(join(folder,'lifelens_core.wasm'))),build.wasmSha256,'fa68 official WASM hash');
 return build;
}

