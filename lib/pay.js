// 토스페이먼츠 결제. 금액은 서버에 적어 둔 주문으로만 확인하고, 승인을 받은 뒤에 요금제와 크레딧을 준다.
const { DB, save, flush } = require('./store'), P = require('./plan'), crypto = require('crypto');
const CK = () => process.env.TOSS_CLIENT_KEY || '', SK = () => process.env.TOSS_SECRET_KEY || '', BASE = () => process.env.TOSS_BASE_URL || 'https://api.tosspayments.com';
const on = () => /^(test|live)_ck_/.test(CK()) && /^(test|live)_sk_/.test(SK());
function price(u, item) {
  const c = P.cfg(); if (u.adm) throw { m: '운영자 계정은 결제할 수 없습니다.' };
  if (item === 'basic' || item === 'pro') { if (P.pay(u)) throw { m: '이미 유료 요금제를 이용하고 있습니다.' }; return { w: item === 'pro' ? c.pprice : c.price, n: P.NAME[item] + ' 30일' }; }
  if (item === 'up') { const w = c.pprice - c.price; if (u.plan !== 'basic' || w <= 0 || c.pmonth <= c.month) throw { m: '지금은 바꿀 수 없습니다.' }; return { w, n: '프로 요금제로 바꾸기', q: c.pmonth - c.month }; }
  if (item === 'c0' || item === 'c1') { if (!P.pay(u)) throw { m: '충전은 유료 회원이 이용할 수 있습니다.' }; const [q, w] = c.packs[+item[1]]; return { w, n: `${q}크레딧 충전`, q }; }
  throw { m: '없는 상품입니다.' };
}
// 앱 설치 이벤트: 설치한 앱에서 처음 결제한 회원에게 한 번만 크레딧을 더 준다
const first = u => !u.fb && !DB.tx.some(x => x.u === u.id && x.w > 0);
function order(u, item, app) {
  if (!on()) throw { http: 503, m: '결제는 준비하고 있습니다.', code: 'off' };
  const p = price(u, item), id = 'tm-' + Date.now().toString(36) + '-' + crypto.randomBytes(8).toString('hex'); for (const k in DB.orders) if (DB.orders[k].s === 'new' && Date.now() - DB.orders[k].d > P.DAY) delete DB.orders[k];
  DB.orders[id] = { u: u.id, item, w: p.w, n: p.n, q: p.q, d: Date.now(), s: 'new', mq: item === 'pro' ? P.cfg().pmonth : P.cfg().month, b: app === true && (item === 'basic' || item === 'pro') && first(u) ? P.cfg().bonus : 0 }; u.ck ||= crypto.randomUUID(); flush(); return { ck: CK(), id, amount: p.w, name: p.n, who: u.ck };
}
function give(o) {
  const u = DB.users.find(u => u.id === o.u); if (!u) { console.error('결제한 회원을 찾을 수 없음', o); return; }
  const b = o.b > 0 && first(u) ? o.b : 0; u.fb = 1;
  if (o.item === 'basic' || o.item === 'pro') { const same = u.plan === o.item && u.until > Date.now(); u.plan = o.item; u.left = o.mq + (same ? u.left : 0); u.until = Math.max(Date.now(), same ? u.until : 0) + 30 * P.DAY; P.tx(u, 'sub', o.mq, o.w, o.n); }
  else if (o.item === 'up') { if (u.plan !== 'basic') u.until = Date.now() + 30 * P.DAY; u.plan = 'pro'; u.left += o.q; P.tx(u, 'sub', o.q, o.w, '프로 요금제로 바꿈 (차액)'); }
  else { u.extra += o.q; P.tx(u, 'charge', o.q, o.w, o.n); }
  if (b) { u.extra += b; P.tx(u, 'gift', b, 0, '앱 설치 후 첫 결제 혜택'); }
  P.log(u, o.n + ' 결제');
}
const wait = new Set();
async function confirm(q) {
  const id = q.get('orderId') || '', key = q.get('paymentKey') || '', o = Object.hasOwn(DB.orders, id) ? DB.orders[id] : null; if (!o || !key || key.length > 220) return false; if (o.s === 'done') return true;
  if (Number(q.get('amount')) !== o.w || wait.has(id) || !on()) return false; wait.add(id);
  try {
    const r = await fetch(BASE() + '/v1/payments/confirm', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(SK() + ':').toString('base64'), 'Content-Type': 'application/json', 'Idempotency-Key': id }, body: JSON.stringify({ paymentKey: key, orderId: id, amount: o.w }) }), d = await r.json().catch(() => ({}));
    if (!r.ok || d.status !== 'DONE' || d.totalAmount !== o.w || d.orderId !== id) { console.error('결제 승인 실패', id, r.status, d.code || d.status); o.s = 'fail'; o.e = String(d.code || d.status || r.status); save(); return false; }
    o.s = 'done'; o.key = key; o.at = Date.now(); give(o); flush(); return true;
  } catch (e) { console.error('결제 승인 오류', id, e.message); o.e = 'network'; o.key = key; save(); return false; } finally { wait.delete(id); }
}
function fail(q) { const o = DB.orders[q.get('orderId')]; if (o?.s === 'new') { o.e = String(q.get('code') || '').slice(0, 60); save(); } }
module.exports = { on, order, confirm, fail };
