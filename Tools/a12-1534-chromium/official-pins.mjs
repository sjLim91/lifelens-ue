import {readFileSync as read,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {digest,pins,same} from './verify.mjs';
export const branch='refs/heads/validation/a12-1534-production-membership-browser';
export const build=Object.freeze({head:'c53d157b6a1c53155f106939295756244c3d794f',
  root:'5c35af2fad0fe4083b809d2eb9eee4ec7dbf312a',run:50589750841,artifact:17350649002,
  officialArchiveSha256:'a8934664caff34b65ff5112f32c9ac6f871618618517903bdfc2edab08a51ff1',
  wasmSha256:'15a4f730dcfd9d3c5cefd34d82b7ce76dba6491df23fef08247d43547cd6a48b',jsSha256:pins.js});
export async function actualLatest(folder){
 same(readdirSync(folder).sort(),['lifelens_core.js','lifelens_core.wasm'],'official artifact exact extracted members');
 same(await digest(read(join(folder,'lifelens_core.js'))),build.jsSha256,'c53 official JS hash');
 same(await digest(read(join(folder,'lifelens_core.wasm'))),build.wasmSha256,'c53 official WASM hash');
 return build;
}
