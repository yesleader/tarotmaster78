// 타로마스터78 서버: 화면, 회원, 크레딧, AI 리딩, 사진 인식, 결제, 커뮤니티, 문의, 운영자. 외부 패키지를 쓰지 않는다.
process.env.TZ = 'Asia/Seoul';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { DB, save, flush, hist } = require('./lib/store'), A = require('./lib/account'), C = require('./lib/sync'), AI = require('./lib/ai'), P = require('./lib/pay');
const ROOT = path.join(__dirname, 'public'), PORT = Number(process.env.PORT) || 3000;
const TYPE = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' };
const zip = new Map(), APP = require('./lib/app');
// 화면의 작은 수정: lib/patch.js에 [바꿀 글, 새 글]을 적는다. 이미 반영된 것은 건너뛴다
const patch = t => { try { for (const [a, b] of require('./lib/patch')) { if (t.includes(b)) continue; if (t.split(a).length === 2) t = t.replace(a, () => b); else console.error('화면 수정을 건너뜀', a.slice(0, 60)); } } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') console.error('화면 수정 파일 오류', e.message); } return t; };
let page = '', pageAt = 0;
const html = () => { const f = path.join(ROOT, 'index.html'), t = fs.statSync(f).mtimeMs; if (t !== pageAt) { page = patch(fs.readFileSync(f, 'utf8')); pageAt = t; } return page; };
const js = (res, code, o, h) => { const b = Buffer.from(JSON.stringify(o)); res.writeHead(code, { ...SEC, 'Content-Type': TYPE['.json'], 'Cache-Control': 'no-store', 'Content-Length': b.length, ...h }); res.end(b); };
const body = (req, max) => new Promise((ok, no) => { let n = 0; const l = []; req.on('data', d => { n += d.length; if (n > max) { no({ http: 413, m: '보낸 내용이 너무 큽니다.' }); req.destroy(); } else l.push(d); }); req.on('end', () => { try { ok(l.length ? JSON.parse(Buffer.concat(l).toString('utf8')) : {}); } catch { no({ http: 400, m: '잘못된 요청입니다.' }); } }); req.on('error', () => no({ http: 400, m: '잘못된 요청입니다.' })); });
const boot = u => ({ db: C.view(u), ls: u ? u.ls || {} : {}, ai: AI.on(), pay: P.on(), adm: !!u?.adm });

async function api(req, res, p) {
  const u = A.who(req);
  if (req.method === 'GET') {
    if (p === '/api/state') return js(res, 200, boot(u));
    if (p === '/api/hist') return u ? js(res, 200, hist.read(u.id) || {}) : js(res, 401, { m: '로그인해 주세요.' });
    return js(res, 404, { m: '없는 주소입니다.' });
  }
  if (req.method !== 'POST') return js(res, 405, { m: '지원하지 않는 요청입니다.' });
  if (req.headers['x-tm'] !== '1') return js(res, 403, { m: '허용하지 않는 요청입니다.' }); // 다른 사이트에서 보낸 요청을 막는다
  const b = await body(req, p === '/api/ai' ? 3e6 : p === '/api/hist' ? 1.5e6 : 6e5);
  if (p === '/api/signup' || p === '/api/login') { const r = await A[p.slice(5)](b, req); return js(res, 200, boot(r.u), { 'Set-Cookie': r.cookie }); }
  if (p === '/api/logout') return js(res, 200, { ok: 1 }, { 'Set-Cookie': A.logout(req) });
  if (!u) return js(res, 401, { m: '로그인해 주세요.' });
  if (p === '/api/sync') { const errs = C.apply(u, b.ops); save(); const alive = A.who(req); return js(res, 200, errs.length || !alive ? { errs, ...boot(alive) } : { ok: 1 }); }
  if (p === '/api/hist') { hist.write(u.id, b); return js(res, 200, { ok: 1 }); }
  if (p === '/api/password') { await A.password(u, b, req); return js(res, 200, { ok: 1 }); }
  if (p === '/api/temp') { if (!u.adm) return js(res, 403, { m: '운영자만 할 수 있습니다.' }); return js(res, 200, await A.temp(b.id)); }
  if (p === '/api/ai') return AI.run(u, b, req, res);
  if (p === '/api/order') return js(res, 200, P.order(u, b.item, b.app === true));
  js(res, 404, { m: '없는 주소입니다.' });
}

http.createServer((req, res) => {
  const end = (c, t) => { res.writeHead(c, { ...SEC, 'Content-Type': 'text/plain; charset=utf-8' }); res.end(t); };
  let p, q; try { const i = req.url.indexOf('?'); p = decodeURIComponent(i < 0 ? req.url : req.url.slice(0, i)); q = new URLSearchParams(i < 0 ? '' : req.url.slice(i)); } catch { return end(400, '잘못된 주소입니다.'); }
  if (p === '/healthz') return end(200, 'ok');
  if (p.startsWith('/api/')) return api(req, res, p).catch(e => { if (!e?.m) console.error(e); if (!res.headersSent) js(res, e?.http || (e?.m ? 400 : 500), { m: e?.m || '잠시 문제가 생겼습니다. 조금 뒤에 다시 해 주세요.', f: e?.f, code: e?.code }); else res.end(); });
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(405, '지원하지 않는 요청입니다.');
  if (p === '/pay/success') return P.confirm(q).then(r => { res.writeHead(303, { Location: r ? '/?pay=ok#mypage' : '/?pay=fail#pricing', 'Cache-Control': 'no-store' }); res.end(); });
  if (p === '/pay/fail') { P.fail(q); res.writeHead(303, { Location: '/?pay=stop#pricing', 'Cache-Control': 'no-store' }); return res.end(); }
  { const a = APP[p]; if (a) { const d = a(); res.writeHead(200, { ...SEC, 'Content-Type': d.t, 'Cache-Control': 'public, max-age=86400', 'Content-Length': d.b.length }); return res.end(req.method === 'HEAD' ? undefined : d.b); } }
  if (p === '/' || p === '/index.html') {
    // 화면을 열 때 이 사람에게 보일 자료만 함께 보낸다
    const t = html().replace('/*BOOT*/null', () => JSON.stringify(boot(A.who(req))).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' '));
    const h = { ...SEC, 'Content-Type': TYPE['.html'], 'Cache-Control': 'no-store', Vary: 'Accept-Encoding, Cookie' };
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) { res.writeHead(200, h); return res.end(req.method === 'HEAD' ? undefined : t); }
    return zlib.gzip(t, { level: 5 }, (e, z) => { res.writeHead(200, { ...h, 'Content-Encoding': 'gzip' }); res.end(req.method === 'HEAD' ? undefined : z); });
  }
  const f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT + path.sep) || p.includes('\0')) return end(404, '페이지를 찾을 수 없습니다.');
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) return end(404, '페이지를 찾을 수 없습니다.');
    const x = path.extname(f), tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const h = { ...SEC, 'Content-Type': TYPE[x] || 'application/octet-stream', ETag: tag, 'Cache-Control': x === '.jpg' || x === '.webp' ? 'public, max-age=604800' : 'no-cache', Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
    if (/^\.(json|js)$/.test(x) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let g = zip.get(f); if (!g || g.tag !== tag) { g = { tag, b: zlib.gzipSync(fs.readFileSync(f)) }; zip.set(f, g); }
      res.writeHead(200, { ...h, 'Content-Encoding': 'gzip', 'Content-Length': g.b.length }); return res.end(req.method === 'HEAD' ? undefined : g.b);
    }
    res.writeHead(200, { ...h, 'Content-Length': st.size }); if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
  });
}).listen(PORT, '0.0.0.0', () => console.log(`타로마스터78: ${PORT}번 포트에서 시작. AI ${AI.on() ? '켜짐' : '꺼짐'}, 결제 ${P.on() ? '켜짐' : '꺼짐'}, 운영자 ${process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD ? '있음' : '없음'}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { flush(); process.exit(0); });
process.on('unhandledRejection', e => console.error(e));
