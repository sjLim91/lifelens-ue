import {readFileSync as read,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {digest,pins,same} from './verify.mjs';
export const branch='refs/heads/validation/a12-1534-production-membership-react';
export const build=Object.freeze({head:'c2198f01847c1b0c96170336a3733b333ef3e354',
  root:'3f86ce4fb0368901422c349107dffaeab919dab1',productHead:'c2198f01847c1b0c96170336a3733b333ef3e354',productRoot:'3f86ce4fb0368901422c349107dffaeab919dab1',coreTree:'291383dab42ae5cdaec9cb1cdecc7ef137ebe9d9',run:51582029899,artifact:17765523642,
  officialArchiveSha256:'26995b8904b8ef1e0e87afee0bfbf32f9ee5354b69d30337bb9205e8a0b89a50',
  wasmSha256:'526443214d7c3cc3084b50ff24d74fcb56d0ad82937ea5f6557f64eea6a41a0f',jsSha256:pins.js});
export async function actualLatest(folder){
 same(readdirSync(folder).sort(),['lifelens_core.js','lifelens_core.wasm'],'official artifact exact extracted members');
 same(await digest(read(join(folder,'lifelens_core.js'))),build.jsSha256,'c2198f01 official JS hash');
 same(await digest(read(join(folder,'lifelens_core.wasm'))),build.wasmSha256,'c2198f01 official WASM hash');
 return build;
}

