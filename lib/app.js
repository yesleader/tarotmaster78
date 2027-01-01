// 휴대폰 홈 화면에 설치할 때 쓰는 앱 정보와 아이콘. 그림 파일 없이 여기서 그린다.
const zlib = require('zlib');
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ c >>> 8; const l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE((c ^ 0xffffffff) >>> 0); return Buffer.concat([l, b, e]); };
// 로고의 78. 곡선을 짧은 선으로 나누고, 겹친 안쪽은 비운다. 모든 도형을 한 번에 칠한다
const NUM = 'M156.82 27.83H161.55C161.89 20.14 162.37 16.41 166.91 11.02V8.14H153.43V12.08H161.89C158.19 17.21 157.19 21.36 156.82 27.83ZM174.95 28.2C179.07 28.2 181.82 25.9 181.82 22.86C181.82 20.17 180.39 18.53 178.52 17.55V17.42C179.86 16.49 181 14.93 181 13.06C181 9.86 178.65 7.8 175.11 7.8C171.49 7.8 168.87 9.83 168.87 13.11C168.87 15.2 169.9 16.71 171.43 17.84V17.97C169.61 18.92 168.21 20.48 168.21 22.94C168.21 26.06 171.09 28.2 174.95 28.2ZM176.14 16.28C174.21 15.52 172.99 14.67 172.99 13.11C172.99 11.71 173.92 11.05 175 11.05C176.38 11.05 177.19 11.95 177.19 13.38C177.19 14.38 176.88 15.38 176.14 16.28ZM175.05 24.92C173.52 24.92 172.23 24 172.23 22.39C172.23 21.14 172.76 19.96 173.55 19.19C175.95 20.22 177.46 20.96 177.46 22.68C177.46 24.24 176.43 24.92 175.05 24.92Z';
const PATHS = (() => { const all = []; let P, x = 0, y = 0; for (const [, c, a] of NUM.matchAll(/([MLHVCZ])([^A-Z]*)/g)) { const n = (a.match(/-?\d*\.?\d+/g) || []).map(Number); if (c === 'M') { all.push(P = []); [x, y] = n; P.push([x, y]); } if (c === 'H') for (const v of n) P.push([x = v, y]); if (c === 'V') for (const v of n) P.push([x, y = v]); if (c === 'L' || c === 'M') for (let i = c === 'M' ? 2 : 0; i < n.length; i += 2) P.push([x = n[i], y = n[i + 1]]);
  if (c === 'C') for (let i = 0; i < n.length; i += 6) { const [a1, b1, a2, b2, a3, b3] = n.slice(i, i + 6); for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; P.push([u ** 3 * x + 3 * u * u * t * a1 + 3 * u * t * t * a2 + t ** 3 * a3, u ** 3 * y + 3 * u * u * t * b1 + 3 * u * t * t * b2 + t ** 3 * b3]); } x = a3; y = b3; } } return all; })();
function png(n) {
  const px = Buffer.alloc(n * (n * 3 + 1)), S = 4, k = n * .6 / 28.39, ox = n / 2 - 167.63 * k, oy = n / 2 - 18 * k;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px.set([0x62, 0x33, 0xe4], y * (n * 3 + 1) + 1 + x * 3);
  const fill = (L, c) => { const E = L.flatMap(P => { const Q = P.map(([x, y]) => [x * k + ox, y * k + oy]); return Q.map((a, i) => [a, Q[(i + 1) % Q.length]]); });
    for (let y = 0; y < n; y++) { const cov = new Float32Array(n); let any = 0;
      for (let s = 0; s < S; s++) { const Y = y + (s + .5) / S, X = []; E.forEach(([a, b]) => { if ((a[1] <= Y) !== (b[1] <= Y)) X.push(a[0] + (Y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }); X.sort((a, b) => a - b);
        for (let i = 0; i + 1 < X.length; i += 2) { any = 1; for (let x = Math.max(0, Math.floor(X[i])); x < Math.min(n, X[i + 1]); x++) cov[x] += Math.max(0, Math.min(x + 1, X[i + 1]) - Math.max(x, X[i])) / S; } }
      if (any) for (let x = 0; x < n; x++) if (cov[x]) { const o = y * (n * 3 + 1) + 1 + x * 3, v = Math.min(1, cov[x]); for (let j = 0; j < 3; j++) px[o + j] = Math.round(px[o + j] * (1 - v) + c[j] * v); } } };
  fill(PATHS, [255, 255, 255]);
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
}
const once = f => { let v; return () => v ||= f(); }, icon = n => once(() => ({ t: 'image/png', b: png(n) }));
const info = { id: '/', name: '타로마스터78', short_name: '타로마스터78', description: '타로 리딩을 실전처럼 연습하고 배우는 곳', lang: 'ko', start_url: '/', scope: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#6233e4', icons: [192, 512].flatMap(n => ['any', 'maskable'].map(purpose => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose }))) };
module.exports = { __proto__: null, '/app.webmanifest': once(() => ({ t: 'application/manifest+json; charset=utf-8', b: Buffer.from(JSON.stringify(info)) })), '/icon-180.png': icon(180), '/icon-192.png': icon(192), '/icon-512.png': icon(512) };
