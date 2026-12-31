// 模型数据的可逆预处理：逐分量差分 + 按字节分面，让 gzip 压得更小。打包时编码，浏览器里解码。
const blocks = (man) => { const L = []; for (const e of Object.values(man.parts)) { L.push([e.pos, e.nv, 4, 2, 4], [e.nor, e.nv, 4, 1, 4], [e.a0, e.nv, 4, 1, 4], [e.a1, e.nv, 4, 1, 4]); if (e.a2 !== undefined) L.push([e.a2, e.nv, 4, 1, 4]); L.push([e.idx, e.ni, 1, e.i32 ? 4 : 2, 3]); } return L; };
const view = (buf, off, n, b) => (b === 1 ? new Uint8Array(buf, off, n) : b === 2 ? new Uint16Array(buf, off, n) : new Uint32Array(buf, off, n));
/** 块：[偏移, 数量, 分量数, 字节数, 差分步长] */
export function encode(buf, man) {
  const out = buf.slice(0);
  for (const [off, cnt, c, b, st] of blocks(man)) { const n = cnt * c, src = view(buf, off, n, b), d = new Uint8Array(out, off, n * b), sh = b * 8; let q = 0; const mask = b === 4 ? 0xffffffff : 2 ** sh - 1; const D = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let v = (src[i] - (i >= st ? src[i - st] : 0)) | 0; v = (v << (32 - sh)) >> (32 - sh); D[i] = ((v << 1) ^ (v >> 31)) & mask; }
    for (let k = 0; k < c; k++) for (let y = 0; y < b; y++) for (let i = k; i < n; i += c) d[q++] = (D[i] >>> (8 * y)) & 255; }
  return out;
}
export function decode(buf, man) {
  for (const [off, cnt, c, b, st] of blocks(man)) { const n = cnt * c, e = new Uint8Array(buf.slice(off, off + n * b)), dst = view(buf, off, n, b), D = new Uint32Array(n); let q = 0;
    for (let k = 0; k < c; k++) for (let y = 0; y < b; y++) for (let i = k; i < n; i += c) D[i] |= e[q++] << (8 * y);
    for (let i = 0; i < n; i++) { const z = D[i]; dst[i] = ((z >>> 1) ^ -(z & 1)) + (i >= st ? dst[i - st] : 0); } }
  return buf;
}
