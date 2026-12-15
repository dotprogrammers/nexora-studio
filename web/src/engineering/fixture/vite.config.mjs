import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({cacheDir:'.vite-fixture',server:{fs:{allow:[fileURLToPath(new URL('../../..',import.meta.url))]},watch:{ignored:['**/evidence/**']}}});
