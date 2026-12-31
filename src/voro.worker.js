// 可平铺 3D 泰森纹：128^3，16 格；R=F1 G=F2-F1 B=格随机
const C = 16, N = 128, M = C * C * C; let s = 5; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const P = new Float32Array(M * 4); for (let i = 0; i < M * 4; i++) P[i] = rnd();
const o = new Uint8Array(N * N * N * 4), k = C / N;
for (let z = 0, q = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, q += 4) {
  const X = (x + .5) * k, Y = (y + .5) * k, Z = (z + .5) * k, cx = X | 0, cy = Y | 0, cz = Z | 0; let a = 99, b = 99, id = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const j = ((((cz + dz) & 15) * C + ((cy + dy) & 15)) * C + ((cx + dx) & 15)) * 4; const u = cx + dx + P[j] - X, v = cy + dy + P[j + 1] - Y, w = cz + dz + P[j + 2] - Z, d = u * u + v * v + w * w;
    if (d < a) { b = a; a = d; id = P[j + 3]; } else if (d < b) b = d;
  }
  a = Math.sqrt(a); b = Math.sqrt(b); o[q] = Math.min(255, a * 200 + .5); o[q + 1] = Math.min(255, (b - a) * 200 + .5); o[q + 2] = id * 255; o[q + 3] = 0;
}
postMessage(o.buffer, [o.buffer]);
