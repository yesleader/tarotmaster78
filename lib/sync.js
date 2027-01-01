// 화면에 보낼 자료를 사람마다 다르게 만들고(view), 화면에서 바뀐 내용을 하나씩 확인해 반영한다(apply).
const { DB, hist } = require('./store'), P = require('./plan'), A = require('./account');
const { str, contact } = A, BO = ['read', 'ask', 'tip', 'talk'], KEYS = ['tarossam-quiz', 'tarossam-quiz-free', 'tarossam-learn', 'tarossam-spread', 'tarossam-exam'];
const isO = o => !!o && typeof o === 'object' && !Array.isArray(o), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const pub = u => { const { pw, ck, ls, am, sc, ms, ...o } = u; return o; };
const slim = sc => Object.fromEntries(Object.entries(sc || {}).map(([k, r]) => [k, { ...r, qs: {}, tx: '' }]));
const mon = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1); };
const monday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function view(u) {
  const me = u?.id, ad = !!u?.adm, paid = !!u && P.pay(u), mark = l => ad ? l : l.map(x => x === me ? me : ''), own = l => ad ? l : l.includes(me) ? [me] : [];
  const row = c => ({ ...c, l: mark(c.l), r: own(c.r) }), see = x => ad || !x.hd || x.u === me;
  const cut = p => paid || ad ? { ...p, l: mark(p.l), s: own(p.s), r: own(p.r), c: p.c.filter(see).map(row) } : { ...p, x: p.x.length > 61 ? p.x.slice(0, 61) : p.x, l: mark(p.l), s: [], r: [], c: p.c.filter(c => !c.hd).map(() => ({ x: '', l: [], r: [] })) };
  const race = DB.users.filter(x => x !== u && x.on && !x.hx && !x.hb && P.pay(x) && x.sc);
  const users = ad ? DB.users.map(pub) : [...(u ? [pub(u)] : []), ...race.map(x => ({ id: x.id, name: x.name, plan: x.plan, on: true, join: x.join }))];
  const sc = Object.fromEntries((ad ? DB.users.filter(x => x.sc) : race).map(x => [x.id, slim(x.sc)])), ms = Object.fromEntries(DB.users.filter(x => x.ms?.cert).map(x => [x.id, { cert: ad ? x.ms.cert : { no: '' } }]));
  if (u) { sc[me] = u.sc || {}; if (u.ms) ms[me] = u.ms; else delete ms[me]; }
  const S = DB.set;
  return { rv: 2, pv: 1, uid: me || null, users, tx: ad ? DB.tx.slice(-4000) : u ? DB.tx.filter(x => x.u === me).slice(-200) : [], off: S.off || [], ed: S.ed || {}, add: S.add || [], cfg: S.cfg || null, biz: S.biz || {}, ph: S.ph, pm: ad ? DB.pm : undefined, aw: ad ? DB.am : undefined,
    cy: { v: 2, p: DB.cy.p.filter(see).slice(-600).map(cut), w: Object.fromEntries(Object.entries(DB.cy.w).map(([k, r]) => [k, { r: r.filter(see).map(c => paid || ad ? row(c) : { i: c.i, u: '', n: '', x: '', d: c.d, l: [], r: [] }) }])) },
    qa: ad ? DB.qa : u ? DB.qa.filter(x => x.u === me) : [], sc, ms };
}
const text = (v, a, b, n) => { v = str(v, b + 500).trim(); if ([...v].length < a) throw `${n} ${a}글자 이상 적어 주세요.`; if (v.length > b) throw `${n} ${b}자까지 적을 수 있습니다.`; if (contact(v)) throw '전화번호나 이메일은 올릴 수 없습니다.'; return v; };
const cards = a => { if (!isO(a) || !Array.isArray(a.c) || !a.c.length || a.c.length > 10) return null; const c = a.c.filter(x => Array.isArray(x) && int(x[0], 0, 77)).map(x => [x[0], x[1] ? 1 : 0]); return c.length ? { c, ...(typeof a.sp === 'string' ? { sp: a.sp.slice(0, 20) } : {}), ...(a.q ? { q: str(a.q, 200) } : {}) } : null; };
const ID = /^[a-z0-9]{6,40}$/, rate = new Map(), slow = (u, n) => { const now = Date.now(), l = (rate.get(u.id) || []).filter(t => now - t < 6e5); if (l.length >= n) throw '짧은 시간에 너무 많이 올렸습니다. 조금 뒤에 다시 해 주세요.'; l.push(now); rate.set(u.id, l); };
const post = i => { const p = DB.cy.p.find(p => p.i === i); if (!p) throw '이미 지워진 글입니다.'; return p; };
const find = o => { if (o.w) { const l = DB.cy.w[o.w], x = l?.find(c => c.i === o.c); if (!x) throw '이미 지워진 글입니다.'; return { x, l }; } const p = post(o.i); if (!o.c) return { x: p, p }; const x = p.c.find(c => c.i === o.c); if (!x) throw '이미 지워진 댓글입니다.'; return { x, l: p.c, p }; };
const taken = i => DB.cy.p.some(p => p.i === i || p.c.some(c => c.i === i)) || Object.values(DB.cy.w).some(l => l.some(c => c.i === i));
const who = u => ({ u: u.id, n: u.name, nk: 1, pl: u.plan, d: Date.now(), l: [], r: [] });
function names(u, n) { const f = l => { for (const x of l) if (x.u === u.id) { x.n = n; if (n === '탈퇴한 회원') x.pl = ''; else x.nk = 1; } }; f(DB.tx); f(DB.cy.p); for (const p of DB.cy.p) f(p.c); for (const l of Object.values(DB.cy.w)) f(l); f(DB.qa); }
// 탈퇴: 문의와 거래 기록은 이름을 지우고 법정 기간만 남긴다(문의 3년, 거래 5년. 기간이 지나면 store.js가 지운다)
function erase(u) { names(u, '탈퇴한 회원'); A.drop(u.id); hist.del(u.id); DB.users.splice(DB.users.indexOf(u), 1); }
// 학습 기록은 모양과 크기만 확인한다
function scOk(v) { if (!isO(v)) throw '기록 모양이 맞지 않습니다.'; const o = {}; for (const [k, r] of Object.entries(v).slice(-4)) { if (!/^\d{4}-\d{1,2}$/.test(k) || !isO(r)) continue; const d = {}; for (const [n, x] of Object.entries(r.d || {})) if (int(+n, 1, 31) && isO(x)) d[n] = { s: Math.min(100, Math.max(0, +x.s || 0)), q: Math.min(50, Math.max(0, +x.q || 0)) }; const nd = Object.keys(d).length, qn = Math.min(nd * 50, +r.qn || 0), sp = {}; for (const [n, x] of Object.entries(r.sp || {}).slice(0, 12)) sp[n.slice(0, 12)] = Math.min(999, +x || 0); o[k] = { d, sp, n: Math.min(999, +r.n || 0), qn, ok: Math.min(qn, +r.ok || 0), re: Math.min(nd * 50, +r.re || 0), qs: isO(r.qs) ? r.qs : {}, tx: str(r.tx, 4000) }; } return o; }
const OPS = {
  me(u, o) { const s = o.set || {}, ch = []; if ('name' in s && s.name !== u.name) { const n = A.nick(s.name, u); names(u, n); u.name = n; u.nk = 1; ch.push('닉네임'); } if ('email' in s && s.email !== u.email) { if (u.adm) throw '운영자 이메일은 카페24 환경변수에서 바꿉니다.'; u.email = A.mail(s.email, u); ch.push('이메일'); }
    if ('mk' in s) u.mk = !!s.mk; if ('rn' in s) { const v = str(s.rn, 20).trim(); if (/[<>@\d]/.test(v)) throw '이름을 확인해 주세요.'; if (v) u.rn = v; else delete u.rn; ch.push('이름'); } if ('ph' in s) { const v = str(s.ph, 13); if (v && !/^01[016-9]-\d{3,4}-\d{4}$/.test(v)) throw '휴대전화 번호를 확인해 주세요.'; if (v) u.ph = v; else delete u.ph; ch.push('휴대전화'); }
    if ('hx' in s) u.hx = s.hx ? 1 : 0; if (Array.isArray(s.bd)) u.bd = [...new Set(s.bd.filter(n => int(n, 0, 9)))]; if (ch.length) P.log(u, '내 정보 고침: ' + ch.join(', ')); },
  trial(u, o) { if (P.pay(u) || u.fd.includes(o.fix) || u.fd.length >= 3 || typeof o.fix !== 'string') return; u.fd.push(o.fix.slice(0, 20)); u.left = Math.max(0, 3 - u.fd.length); P.tx(u, 'use', -1, 0, '쓰리 카드 체험'); },
  ls(u, o) { if (!KEYS.includes(o.k) || typeof o.v !== 'string' || o.v.length > 2e5) return; (u.ls ??= {})[o.k] = o.v; },
  prog(u, o) { if (o.sc) u.sc = scOk(o.sc); if (isO(o.ms)) { const m = o.ms, had = u.ms?.cert; if (JSON.stringify(m).length > 2e5) throw '기록이 너무 큽니다.'; if (m.cert && !had && !P.pay(u)) delete m.cert; if (m.cert) m.cert = had ? { ...had, nm: str(m.cert.nm, 20) } : { no: str(m.cert.no, 40), d: Date.now(), nm: str(m.cert.nm, 20) }; else if (had) m.cert = had; u.ms = m; } },
  post(u, o) { const p = o.p || {}; if (!u.adm && !P.pay(u)) throw '글쓰기는 기본 요금제부터 이용할 수 있습니다.'; slow(u, 20); if (!ID.test(p.i) || taken(p.i)) throw '다시 올려 주세요.'; const nt = u.adm && p.nt ? 1 : 0; DB.cy.p.push({ i: p.i, b: BO.includes(p.b) ? p.b : 'talk', t: text(p.t, 2, 60, '제목을'), x: text(p.x, nt ? 2 : 10, 3000, '내용을'), a: cards(p.a), s: [], c: [], ...(nt ? { u: 'admin', n: '운영자', pl: '', d: Date.now(), l: [], r: [], nt: 1 } : who(u)) }); },
  edit(u, o) { const p = post(o.i); if (p.u !== u.id) throw '내 글만 고칠 수 있습니다.'; const s = o.set || {}, b = BO.includes(s.b) ? s.b : p.b, t = text(s.t, 2, 60, '제목을'), x = text(s.x, 10, 3000, '내용을'); if (p.b !== b && b !== 'ask') { delete p.ok; } Object.assign(p, { b, t, x, a: cards(s.a), e: 1 }); },
  com(u, o) { if (!u.adm && !P.pay(u)) throw '댓글은 기본 요금제부터 이용할 수 있습니다.'; slow(u, 40); if (!ID.test(o.c?.i) || taken(o.c.i)) throw '다시 올려 주세요.'; const c = { i: o.c.i, ...who(u) }; if (o.w) { if (o.w !== monday()) throw '이번 주가 바뀌었습니다. 화면을 새로고침해 주세요.'; const l = DB.cy.w[o.w] ??= []; if (l.some(x => x.u === u.id)) throw '이번 주 리딩을 이미 남겼습니다.'; l.push({ ...c, x: text(o.c.x, 10, 1500, '리딩을') }); for (const k of Object.keys(DB.cy.w).sort((a, b) => new Date(a.replace(/-/g, '/')) - new Date(b.replace(/-/g, '/'))).slice(0, -16)) delete DB.cy.w[k]; } else post(o.i).c.push({ ...c, x: text(o.c.x, 2, 1500, '댓글을') }); },
  del(u, o) { const { x, l, p } = find(o); if (!u.adm && x.u !== u.id) throw '내 글만 지울 수 있습니다.'; if (l) { l.splice(l.indexOf(x), 1); if (p?.ok === x.i) delete p.ok; } else DB.cy.p.splice(DB.cy.p.indexOf(x), 1); },
  tog(u, o) { if (!u.adm && !P.pay(u)) throw '기본 요금제부터 이용할 수 있습니다.'; const { x } = find(o), l = o.k === 's' ? x.s : x.l; if (!l) return; const i = l.indexOf(u.id); if (o.on && i < 0) l.push(u.id); if (!o.on && i >= 0) l.splice(i, 1); },
  rep(u, o) { if (!u.adm && !P.pay(u)) return; const { x } = find(o); if (x.nt || x.u === u.id || x.r.includes(u.id)) return; x.r.push(u.id); if (x.r.length > 2) x.hd = 1; },
  pick(u, o) { const p = post(o.i); if (p.u !== u.id || p.b !== 'ask') throw '질문한 회원만 답을 고를 수 있습니다.'; const c = o.ok && p.c.find(c => c.i === o.ok); if (!c || c.u === u.id) { delete p.ok; delete p.okd; } else { p.ok = c.i; p.okd = Date.now(); } },
  ask(u, o) { slow(u, 10); const q = o.q || {}; DB.qa.unshift({ i: 'q' + P.id(), u: u.id, n: u.name, k: str(q.k, 20), t: str(q.t, 60).trim() || '제목 없음', b: str(q.b, 2000).trim(), d: Date.now(), a: '' }); },
  bye(u) { if (u.adm) throw '운영자 계정은 탈퇴할 수 없습니다.'; erase(u); }
};
const ADM = {
  mod(u, o) { const { x } = find(o), s = o.set || {}; if ('hd' in s) { if (s.hd) x.hd = 1; else delete x.hd; } if (s.clr) x.r = []; if ('nt' in s) x.nt = s.nt ? 1 : 0; },
  ans(u, o) { const q = DB.qa.find(q => q.i === o.i); if (q) q.a = str(o.a, 2000).trim(); },
  user(u, o) { const x = DB.users.find(x => x.id === o.id), s = o.set || {}; if (!x) throw '이미 탈퇴한 회원입니다.'; if ('on' in s && !x.adm) { x.on = !!s.on; if (!x.on) A.drop(x.id); } if ('hb' in s) x.hb = s.hb ? 1 : 0; if (P.NAME[s.plan] && s.plan !== x.plan && !x.adm) { x.plan = s.plan; if (P.pay(x)) x.until = Date.now() + 30 * P.DAY; else { delete x.until; x.fd = []; } } for (const k of ['left', 'extra']) if (int(s[k], 0, 9999)) x[k] = s[k]; if (s.log) P.log(x, str(s.log, 200)); },
  gift(u, o) { const x = DB.users.find(x => x.id === o.id); if (x && int(o.q, -9999, 9999)) P.tx(x, 'gift', o.q, 0, str(o.m, 100)); },
  udel(u, o) { const x = DB.users.find(x => x.id === o.id); if (x && !x.adm) erase(x); },
  set(u, o) { const v = o.v, pos = n => int(n, 1, 9999999), q = r => Array.isArray(r) && r.length <= 7 && r.every(t => typeof t === 'string' && t.length < 400); let ok = false;
    if (o.k === 'cfg') ok = v === null || isO(v) && ['price', 'month', 'pprice', 'pmonth'].every(k => pos(v[k])) && (v.bonus === undefined || int(v.bonus, 0, 100)) && Array.isArray(v.packs) && v.packs.length === 2 && v.packs.every(p => pos(p?.[0]) && pos(p?.[1]));
    if (o.k === 'ph') ok = isO(v) && pos(v.cap) && pos(v.day); if (o.k === 'off') ok = Array.isArray(v) && v.every(t => typeof t === 'string'); if (o.k === 'ed') ok = isO(v) && Object.values(v).every(q); if (o.k === 'add') ok = Array.isArray(v) && v.length < 2000 && v.every(q);
    if (o.k === 'biz') ok = isO(v) && Object.entries(v).every(([k, t]) => ['name', 'ceo', 'no', 'mail', 'addr', 'tel', 'email', 'cpo'].includes(k) && typeof t === 'string' && t.length <= 100);
    if (!ok) throw '저장할 수 없는 값입니다.'; DB.set[o.k] = v; }
};
function apply(u, ops) { const errs = []; if (!Array.isArray(ops) || ops.length > 300) return ['잘못된 요청입니다.']; for (const o of ops) { const f = Object.hasOwn(OPS, o?.t) ? OPS[o.t] : u.adm && Object.hasOwn(ADM, o?.t) ? ADM[o.t] : null; if (!f) { errs.push('허용하지 않는 작업입니다.'); continue; } try { f(u, o); } catch (e) { if (typeof e !== 'string' && !e?.m) console.error(e); errs.push(typeof e === 'string' ? e : e?.m || '반영하지 못한 내용이 있습니다.'); } } return errs; }
module.exports = { view, apply, monday, mon };
