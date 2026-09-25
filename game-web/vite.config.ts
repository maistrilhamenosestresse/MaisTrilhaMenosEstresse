import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({root:fileURLToPath(new URL('.',import.meta.url)),publicDir:false,build:{outDir:'../dist-game',emptyOutDir:true},server:{port:3200,fs:{allow:['..']}}});
