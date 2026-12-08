import path from 'node:path';
import original from './vite.config.ts';
export default {...original,build:{...original.build,rollupOptions:{...original.build.rollupOptions,input:{app:path.resolve('index.html'),proof:path.resolve('g07-proof.html')}}}};
