import { defineConfig } from 'vite';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

// 打包后把模型数据压成 .binz，首次加载从约 27 MB 降到约 17 MB
const packBins = () => ({
  name: 'pack-bins', apply: 'build',
  closeBundle() {
    const d = path.resolve('dist/assets');
    for (const f of fs.readdirSync(d)) if (f.endsWith('.bin')) { const p = path.join(d, f); fs.writeFileSync(p + 'z', gzipSync(fs.readFileSync(p), { level: 9 })); fs.rmSync(p); }
  },
});
export default defineConfig({ base: './', plugins: [packBins()], server: { port: 5518, strictPort: true }, build: { target: 'esnext', chunkSizeWarningLimit: 2000 } });
