// 요금제와 크레딧. 화면에서 보낸 값은 믿지 않고 여기서만 바꾼다.
const { DB, save } = require('./store');
const id = () => Date.now().toString(36) + require('crypto').randomBytes(4).toString('hex');
const cfg = () => { const c = DB.set.cfg; return { price: c?.price || 4900, month: c?.month || 20, pprice: c?.pprice || 14900, pmonth: c?.pmonth || 70, packs: c?.packs || [[10, 3000], [30, 8400]], bonus: c?.bonus ?? 5 }; };
const NAME = { free: '무료 회원', basic: '기본 요금제', pro: '프로 요금제' }, pay = u => u.plan === 'basic' || u.plan === 'pro', DAY = 864e5;
const tx = (u, k, q, w, t, c = 0) => { DB.tx.push({ i: id(), d: Date.now(), u: u.id, n: u.name, k, q, w, c, t }); };
const log = (u, t) => { u.log = [{ d: Date.now(), t }, ...(u.log || [])].slice(0, 30); };
// 이용 기간이 끝나면 무료 회원으로 바꾼다. 충전한 크레딧은 남겨 두고 다시 시작하면 쓸 수 있다
function fresh(u) {
  if (u.adm) { const m = new Date().getFullYear() + '-' + new Date().getMonth(); if (u.am !== m) { u.am = m; u.plan = 'pro'; u.left = cfg().pmonth; save(); } return u; }
  if (pay(u) && u.until && Date.now() > u.until) { u.plan = 'free'; u.left = Math.max(0, 3 - u.fd.length); delete u.until; log(u, '이용 기간이 끝나 무료 회원으로 바뀜'); save(); }
  return u;
}
const cost = n => n >= 10 ? 4 : n >= 5 ? 3 : n >= 2 ? 2 : 1, won = n => n >= 10 ? 361 : n >= 7 ? 276 : n >= 5 ? 254 : n >= 2 ? 187 : 102;
module.exports = { id, cfg, NAME, pay, tx, log, fresh, cost, won, DAY };
