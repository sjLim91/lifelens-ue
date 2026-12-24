import {defineConfig,mergeConfig} from 'vite';
import base from './vite.config';
export default mergeConfig(base,defineConfig({ build:{outDir:'../c04-dist',rollupOptions:{input:'probe.html'}}}));
