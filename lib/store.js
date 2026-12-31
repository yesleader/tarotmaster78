// 저장소: 다시 배포해도 남는 폴더(/app/user_data)에 파일로 저장한다. 쓰는 도중에 꺼져도 깨지지 않게 새 파일에 쓴 뒤 바꾼다.
const fs = require('fs'), path = require('path');
const DIR = process.env.DATA_DIR || (fs.existsSync('/app') ? '/app/user_data' : path.join(__dirname, '..', 'user_data'));
fs.mkdirSync(path.join(DIR, 'hist'), { recursive: true }); fs.mkdirSync(path.join(DIR, 'backup'), { recursive: true });
const F = path.join(DIR, 'db.json'), put = (f, t) => { const n = f + '.new', h = fs.openSync(n, 'w', 0o600); try { fs.writeSync(h, t); fs.fsyncSync(h); } finally { fs.closeSync(h); } fs.renameSync(n, f); };
const base = { users: [], tx: [], ses: {}, cy: null, qa: [], set: {}, orders: {}, pm: { k: '', n: 0, w: 0 }, am: { k: '', w: 0 } };
let DB;
if (fs.existsSync(F)) DB = { ...base, ...JSON.parse(fs.readFileSync(F, 'utf8')) }; // 읽지 못하면 빈 자료로 덮어쓰지 않고 멈춘다
else DB = base;
if (!DB.cy) { const now = Date.now(); DB.cy = { v: 2, w: {}, p: JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8')).map(p => ({ ...p, d: now - p.ago, ago: undefined })) }; }
let tm = null, last = '';
// 보관 기간이 지난 기록을 하루 한 번 지운다: 문의 3년, 거래와 주문 5년
const Y = 365.25 * 864e5, old = () => { const n = Date.now(), k = DB.qa.length + DB.tx.length + Object.keys(DB.orders).length; DB.qa = DB.qa.filter(x => !(n - x.d > 3 * Y)); DB.tx = DB.tx.filter(x => !(n - x.d > 5 * Y)); for (const i in DB.orders) if (n - DB.orders[i].d > 5 * Y) delete DB.orders[i]; if (k !== DB.qa.length + DB.tx.length + Object.keys(DB.orders).length) save(); };
setInterval(old, 864e5).unref();
const flush = () => { clearTimeout(tm); tm = null; put(F, JSON.stringify(DB)); const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; if (k !== last) { last = k; old(); const b = path.join(DIR, 'backup'); try { fs.copyFileSync(F, path.join(b, `db-${k}.json`)); for (const o of fs.readdirSync(b).sort().slice(0, -7)) fs.unlinkSync(path.join(b, o)); } catch (e) { console.error('백업 실패', e.message); } } };
const save = () => { tm ||= setTimeout(() => { try { flush(); } catch (e) { console.error('저장 실패', e); save(); } }, 400); };
const hf = id => path.join(DIR, 'hist', id.replace(/[^a-z0-9]/gi, '') + '.json');
const hist = { read: id => { try { return JSON.parse(fs.readFileSync(hf(id), 'utf8')); } catch { return null; } }, write: (id, o) => put(hf(id), JSON.stringify(o)), del: id => { try { fs.unlinkSync(hf(id)); } catch {} } };
module.exports = { DB, save, flush, hist };
