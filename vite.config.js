import { defineConfig } from 'vite';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { encode, decode } from './src/codec.js';

// 打包后把模型数据压成 .binz（模型先做差分编码，见 src/codec.js）
const packBins = () => ({
  name: 'pack-bins', apply: 'build',
  closeBundle() {
    const d = path.resolve('dist/assets');
    for (const f of fs.readdirSync(d)) if (f.endsWith('.bin')) {
      const p = path.join(d, f), raw = fs.readFileSync(p); let b = raw;
      if (f === 'pig.bin') { const man = JSON.parse(fs.readFileSync(path.join(d, 'pig.json'), 'utf8')), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length); b = Buffer.from(encode(ab, man)); if (!Buffer.from(decode(encode(ab, man), man)).equals(raw)) throw new Error('模型编码往返不一致'); }
      fs.writeFileSync(p + 'z', gzipSync(b, { level: 9 })); fs.rmSync(p);
    }
  },
});
// 模型文件名不带哈希，用版本参数避免更新后新旧缓存混用
const ver = createHash('sha1'); for (const f of ['public/assets/pig.bin', 'public/assets/pig.json', 'public/assets/vol.bin', 'src/codec.js']) ver.update(fs.readFileSync(f));
export default defineConfig({ base: './', define: { __ASSET_V__: JSON.stringify(ver.digest('hex').slice(0, 8)) }, plugins: [packBins()], server: { port: 5518, strictPort: true }, build: { target: 'esnext', chunkSizeWarningLimit: 2000 } });
