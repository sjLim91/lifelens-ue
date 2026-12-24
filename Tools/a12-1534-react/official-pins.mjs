import {readFileSync as read,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {digest,pins,same} from './verify.mjs';
export const branch='refs/heads/validation/a12-1534-production-membership-react';
export const build=Object.freeze({head:'cfe33b25dec19744551a67c83cb8a04a750bd625',
  root:'09a49d2d2a3a273be6f63e9c226643da57a88cdb',productHead:'cfe33b25dec19744551a67c83cb8a04a750bd625',productRoot:'09a49d2d2a3a273be6f63e9c226643da57a88cdb',coreTree:'071b70a69196908a3931abfc8d5fea8b822e5164',run:51578984619,artifact:17765765531,
  officialArchiveSha256:'29af70a8ae688fa1b906c7a0ebc90ae620114e556ad922f1834a4969d2bab8a1',
  wasmSha256:'64de7c652fcf610bdaba7efeff11a9fc9b829a4902c19323a9fe1e4778d90a80',jsSha256:pins.js});
export async function actualLatest(folder){
 same(readdirSync(folder).sort(),['lifelens_core.js','lifelens_core.wasm'],'official artifact exact extracted members');
 same(await digest(read(join(folder,'lifelens_core.js'))),build.jsSha256,'cfe33b25 official JS hash');
 same(await digest(read(join(folder,'lifelens_core.wasm'))),build.wasmSha256,'cfe33b25 official WASM hash');
 return build;
}

