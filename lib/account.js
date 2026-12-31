// 가입, 로그인. 비밀번호는 scrypt로 바꾼 값만 저장하고, 로그인 표시는 해시로 저장한다.
const crypto = require('crypto'), { DB, save, flush } = require('./store'), P = require('./plan');
const h = t => crypto.createHash('sha256').update(t).digest('hex'), KEEP = 30 * P.DAY;
const scrypt = (p, s) => new Promise((ok, no) => crypto.scrypt(p, s, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
const hash = async p => { const s = crypto.randomBytes(16); return s.toString('hex') + ':' + (await scrypt(p, s)).toString('hex'); };
const same = async (p, v) => { const [s, k] = (v || crypto.randomBytes(16).toString('hex') + ':' + '0'.repeat(64)).split(':'); return crypto.timingSafeEqual(await scrypt(p, Buffer.from(s, 'hex')), Buffer.from(k, 'hex')) && !!v; };
const ip = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const hits = new Map(), lim = (k, n, ms) => { const now = Date.now(), l = (hits.get(k) || []).filter(t => now - t < ms); if (l.length >= n) throw { http: 429, m: '너무 여러 번 시도했습니다. 조금 뒤에 다시 해 주세요.' }; l.push(now); hits.set(k, l); };
setInterval(() => { const now = Date.now(); for (const [k, l] of hits) if (now - l.at(-1) > 36e5) hits.delete(k); for (const k in DB.ses) if (DB.ses[k].e < now) delete DB.ses[k]; }, 6e5).unref();
const AE = () => (process.env.ADMIN_EMAIL || '').trim().toLowerCase(), AP = () => process.env.ADMIN_PASSWORD || '';
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, contact = t => /01[016-9][-. ]?\d{3,4}[-. ]?\d{4}/.test(t) || /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(t);
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const nick = (v, me) => { v = str(v, 60).trim().replace(/\s+/g, ' '); const n = [...v].length; const m = n < 2 || n > 12 ? '닉네임을 2~12자로 적어 주세요.' : /운영자|관리자|탈퇴한 ?회원|admin/i.test(v) ? '쓸 수 없는 닉네임입니다.' : contact(v) ? '전화번호나 이메일은 닉네임으로 쓸 수 없습니다.' : DB.users.some(u => u !== me && u.name.toLowerCase() === v.toLowerCase()) ? '이미 쓰고 있는 닉네임입니다.' : ''; if (m) throw { m, f: 'name' }; return v; };
const mail = (v, me) => { v = str(v, 200).trim().toLowerCase(); if (!MAIL.test(v)) throw { m: '이메일 주소를 확인해 주세요.', f: 'email' }; if (DB.users.some(u => u !== me && u.email === v) || !me?.adm && v === AE()) throw { m: me ? '다른 회원이 쓰고 있는 이메일입니다.' : '이미 가입한 이메일입니다. 로그인해 주세요.', f: 'email' }; return v; };
const strong = p => { if (typeof p !== 'string' || p.length < 8 || p.length > 200 || !/[a-z]/i.test(p) || !/\d/.test(p)) throw { m: '영문과 숫자를 섞어 8자 이상으로 적어 주세요.', f: 'pw' }; return p; };
const jar = (req, v, age) => `tm=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1' ? '; Secure' : ''}`;
const token = req => /(?:^|;\s*)tm=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
const open = (u, req) => { const t = crypto.randomBytes(32).toString('hex'); DB.ses[h(t)] = { u: u.id, e: Date.now() + KEEP }; save(); return { u, cookie: jar(req, t, KEEP / 1000) }; };
function who(req) { const t = token(req), s = t && DB.ses[h(t)]; if (!s || s.e < Date.now()) return null; const u = DB.users.find(u => u.id === s.u); return u?.on ? P.fresh(u) : null; }
async function signup(b, req) {
  lim('up' + ip(req), 10, 36e5); if (!b.ok) throw { m: '필수 항목에 모두 동의해 주세요.', f: 'agree' };
  const name = nick(b.name), email = mail(b.email), pw = await hash(strong(b.pw)); nick(name); mail(email);
  const u = { id: 'u' + P.id(), name, nk: 1, email, pw, plan: 'free', left: 3, extra: 0, fd: [], join: Date.now(), on: true, mk: !!b.mk, log: [], ck: crypto.randomUUID() };
  P.log(u, '가입'); DB.users.unshift(u); P.tx(u, 'gift', 3, 0, '가입 무료 체험'); const r = open(u, req); flush(); return r;
}
async function login(b, req) {
  const email = str(b.email, 200).trim().toLowerCase(), pw = str(b.pw, 200); lim('in' + ip(req), 40, 9e5); lim('in' + email, 10, 9e5);
  let u = DB.users.find(u => u.email === email);
  // 운영자 계정은 서버 환경변수의 이메일과 비밀번호로만 들어간다
  if (AE() && email === AE()) {
    const a = crypto.createHash('sha256').update(pw).digest(), z = crypto.createHash('sha256').update(AP()).digest();
    if (AP().length < 10 || !crypto.timingSafeEqual(a, z)) throw { m: '이메일이나 비밀번호가 맞지 않습니다.', f: 'pw' };
    if (!u) { u = { id: 'u' + P.id(), name: '운영자', nk: 1, email, plan: 'pro', left: 0, extra: 0, fd: [], join: Date.now(), on: true, hb: 1, log: [], ck: crypto.randomUUID() }; DB.users.unshift(u); }
    u.adm = 1; u.on = true; hits.delete('in' + email); return open(P.fresh(u), req);
  }
  if (!await same(pw, u && !u.adm ? u.pw : '')) throw { m: '이메일이나 비밀번호가 맞지 않습니다.', f: 'pw' };
  if (!u.on) throw { m: '이용이 정지된 계정입니다. 운영자에게 문의해 주세요.', f: 'email' };
  hits.delete('in' + email); return open(P.fresh(u), req);
}
function logout(req) { const t = token(req); if (t) { delete DB.ses[h(t)]; save(); } return jar(req, '', 0); }
const drop = (id, but) => { for (const k in DB.ses) if (DB.ses[k].u === id && k !== but) delete DB.ses[k]; };
async function password(u, b, req) { if (u.adm) throw { m: '운영자 비밀번호는 카페24 환경변수에서 바꿉니다.', f: 'old' }; lim('pw' + u.id, 10, 9e5); if (!await same(str(b.old, 200), u.pw)) throw { m: '지금 비밀번호가 맞지 않습니다.', f: 'old' }; u.pw = await hash(strong(b.pw)); drop(u.id, h(token(req))); P.log(u, '비밀번호 바꿈'); flush(); }
async function temp(id) { const u = DB.users.find(u => u.id === id); if (!u || u.adm) throw { m: '바꿀 수 없는 회원입니다.' }; const t = 'tm' + String(crypto.randomInt(1e8)).padStart(8, '0'); u.pw = await hash(t); drop(id); P.log(u, '운영자: 임시 비밀번호 만듦'); flush(); return { pw: t }; }
module.exports = { who, signup, login, logout, password, temp, nick, mail, contact, str, drop, AE };
