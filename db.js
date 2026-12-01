/* 우리집 책벌레 - 데이터 저장/병합/동기화 */
'use strict';

const AREAS = [
  { id: 'listen', name: '흘려듣기', short: '흘려', icon: '📺', color: '#8b5cf6', desc: '영어 영상(DVD·OTT·유튜브)', unit: 'video' },
  { id: 'focus',  name: '집중듣기', short: '집듣', icon: '🎧', color: '#f59e0b', desc: '음원 들으며 영어책 눈으로 따라가기', unit: 'en' },
  { id: 'enread', name: '영어책 읽기', short: '영책', icon: '📗', color: '#10b981', desc: '스스로 소리내어/묵독으로 읽은 영어책', unit: 'en' },
  { id: 'koread', name: '한글책 읽기', short: '한책', icon: '📘', color: '#3b82f6', desc: '한글책 읽기', unit: 'ko' },
  { id: 'other',  name: '기타 학습', short: '기타', icon: '✏️', color: '#ec4899', desc: '쓰기·연산·수학·말하기 등', unit: 'other' },
];
const AREA = Object.fromEntries(AREAS.map(a => [a.id, a]));
const READ_AREAS = ['focus', 'enread', 'koread'];
const EN_AREAS = ['listen', 'focus', 'enread'];

const J_LEVELS = ['J0', 'J1','J2','J3','J4','J5','J6','J7','J8','J9','J10'];
const JD_LEVELS = ['JD1','JD2','JD3','JD4','JD5','JD6','JD7','JD8','JD9'];
const JK_LEVELS = ['JK1','JK2','JK3','JK4','JK5','JK6','JK7','JK8','JK9','JK10'];
const J_DESC = {
  J0: '글 없는 그림책·첫 단계', J1: '쉬운 단어·한 줄 문장 (그림책/리더스북)', J2: '쉬운 1~3줄 문장', J3: '미국 초1 수준 · 얼리챕터북 시작',
  J4: '미국 초2 · 챕터북', J5: '미국 초3 · 챕터북 중심', J6: '미국 초4 · 소설·뉴베리 시작',
  J7: '미국 초5', J8: '미국 초6', J9: '미국 중1~3', J10: '미국 고1~3',
};
// 잠수네 영어 단계 (영어교실 테스트 레벨) → 편하게 읽는 J단계
const JS_LEVELS = [
  { id: '적응1', j: 0, desc: '영어책을 아직 못 읽음 · 흘려듣기 습관, J1 집중듣기' },
  { id: '적응2', j: 1, desc: 'J1 책을 편하게 읽음' },
  { id: '발전1', j: 2, desc: 'J2 책을 편하게 읽음 (쉬운책 1000권 읽기 시기)' },
  { id: '발전2', j: 3, desc: 'J3(미국 초1) 책을 편하게 읽음' },
  { id: '심화1', j: 4, desc: 'J4(미국 초2) 책을 편하게 읽음' },
  { id: '심화2', j: 5, desc: 'J5(미국 초3) 책을 편하게 읽음' },
  { id: '심화3', j: 6, desc: 'J6(미국 초4) 책을 편하게 읽음' },
  { id: '고수1', j: 7, desc: 'J7(미국 초5) 책을 편하게 읽음' },
  { id: '고수2', j: 8, desc: 'J8(미국 초6) 책을 편하게 읽음' },
  { id: '고수3', j: 9, desc: 'J9 이상(미국 중고등) 책을 편하게 읽음' },
];
const EN_CATS = ['그림책', '그림책같은리더스북', '리더스북', '챕터북', '소설', '지식책', '그래픽노블·만화', '창작/명작', '과학', '사회/역사', '수학', '예술', '기타'];
const KO_CATS = ['그림책', '창작동화', '창작/전래/명작', '지식·정보', '과학', '사회/역사/철학', '수학', '예술/스포츠', '국어/한자', '위인전', '문학·고전', '만화', '기타'];
const VIDEO_PLATFORMS = ['넷플릭스', '디즈니+', '유튜브', 'DVD', '쿠팡플레이', '티빙', '왓챠', '기타'];
const OWN_STATUS = [
  { id: 'own', name: '우리집', icon: '🏠' },
  { id: 'library', name: '도서관', icon: '🏛️' },
  { id: 'rent', name: '대여', icon: '📦' },
  { id: 'ebook', name: '전자책·오디오', icon: '📱' },
  { id: 'wish', name: '위시리스트', icon: '⭐' },
  { id: 'none', name: '빌려 읽음·기타', icon: '📖' },
];
const OWN = Object.fromEntries(OWN_STATUS.map(o => [o.id, o]));
const RATINGS = [
  { v: 5, icon: '😍', name: '최고' }, { v: 4, icon: '😊', name: '재밌어요' },
  { v: 3, icon: '🙂', name: '보통' }, { v: 2, icon: '😐', name: '그냥' }, { v: 1, icon: '😣', name: '싫어요' },
];
const CHILD_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
const CHILD_EMOJI = ['👸', '🐛', '🦊', '🐻', '🐰', '🐼', '🦁', '🐯', '🐨', '🐳', '🦄'];
const COLLECTIONS = ['children', 'books', 'logs', 'journals', 'tests'];

/* ---------- 유틸 ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayStr = () => ymd(new Date());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMin = m => {
  m = Math.round(m || 0);
  if (m < 60) return `${m}분`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}시간 ${r}분` : `${h}시간`;
};
const fmtHour = m => (m / 60 >= 100 ? Math.round(m / 60).toLocaleString() : (Math.round(m / 6) / 10).toLocaleString()) + '시간';
const num = n => (Math.round(n || 0)).toLocaleString();
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const fmtDate = (s, opt = {}) => {
  const d = parseYmd(s);
  const base = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return (opt.year ? `${d.getFullYear()}년 ` : '') + base + (opt.week === false ? '' : ` (${WEEK[d.getDay()]})`);
};
const jNum = j => j ? parseInt(String(j).replace(/\D/g, ''), 10) || 0 : 0;
function arToJ(ar) {
  ar = parseFloat(ar);
  if (isNaN(ar)) return '';
  if (ar < 0.5) return 'J1'; if (ar < 1.2) return 'J2'; if (ar < 2) return 'J3';
  if (ar < 3) return 'J4'; if (ar < 4) return 'J5'; if (ar < 5) return 'J6';
  if (ar < 6) return 'J7'; if (ar < 7) return 'J8'; if (ar < 9) return 'J9'; return 'J10';
}

/* ---------- 기본 DB ---------- */
function emptyDB() {
  return {
    version: 1,
    children: [], books: [], logs: [], journals: [], tests: [],
    shared: { updatedAt: 0, repeatWarn: 15, pointGoal: 10000, testMonths: [3, 6, 9, 12], kakaoKey: '', googleKey: '' },
  };
}
function defaultGoals() { return { listen: 60, focus: 30, enread: 30, koread: 30, other: 0 }; }

/* ---------- IndexedDB 래퍼 ---------- */
const IDB = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('uri-bookworm', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { this._db = r.result; res(r.result); };
      r.onerror = () => rej(r.error);
    });
  },
  async get(k) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv').objectStore('kv').get(k);
      t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error);
    });
  },
  async set(k, v) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  },
  async del(k) {
    const db = await this.open();
    return new Promise((res) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(); });
  },
  async keys() {
    const db = await this.open();
    return new Promise((res) => { const t = db.transaction('kv').objectStore('kv').getAllKeys(); t.onsuccess = () => res(t.result || []); });
  },
};

/* ---------- 저장소 ---------- */
const Store = {
  db: emptyDB(),
  local: { syncUrl: '', syncToken: '', lastSync: 0, autoSync: true, currentChild: '', installHintShown: false, srvSince: 0, lastPush: 0 },
  _maps: {}, _mapVer: -1, _ver: 0,
  _saveTimer: null,
  listeners: [],

  async load() {
    try {
      const d = await IDB.get('db');
      if (d) this.db = normalizeDB(d);
      const l = await IDB.get('local');
      if (l) Object.assign(this.local, l);
    } catch (e) {
      // IndexedDB 불가 시 localStorage 백업 사용
      const raw = localStorage.getItem('uri-bookworm-db');
      if (raw) this.db = normalizeDB(JSON.parse(raw));
    }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) {}
    await this.dailyBackup();
  },
  save(opts = {}) {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(async () => {
      try { await IDB.set('db', this.db); }
      catch (e) { try { localStorage.setItem('uri-bookworm-db', JSON.stringify(this.db)); } catch (_) {} }
      if (!opts.noSync) Sync.schedule();
    }, 150);
  },
  async saveLocal() { try { await IDB.set('local', this.local); } catch (_) {} },
  async dailyBackup() {
    // 하루 1회 자동 백업 (최근 7개 유지) - 잘못된 가져오기/삭제 대비
    try {
      const key = 'backup-' + todayStr();
      const keys = (await IDB.keys()).filter(k => String(k).startsWith('backup-')).sort();
      if (!keys.includes(key) && (this.db.logs.length || this.db.books.length)) {
        await IDB.set(key, JSON.parse(JSON.stringify(this.db)));
        keys.push(key);
      }
      while (keys.length > 7) await IDB.del(keys.shift());
    } catch (_) {}
  },
  async listBackups() { return (await IDB.keys()).filter(k => String(k).startsWith('backup-')).sort().reverse(); },

  /* CRUD (모든 레코드는 id, updatedAt, deleted 보유 → 기기간 병합 가능) */
  all(col) { return this.db[col].filter(r => !r.deleted); },
  touch() { this._ver++; },
  _map(col) {
    if (this._mapVer !== this._ver) { this._maps = {}; this._mapVer = this._ver; }
    if (!this._maps[col]) { const m = new Map(); this.db[col].forEach((r, i) => m.set(r.id, i)); this._maps[col] = m; }
    return this._maps[col];
  },
  get(col, id) { const i = this._map(col).get(id); const r = i == null ? null : this.db[col][i]; return r && !r.deleted ? r : null; },
  upsert(col, rec) {
    rec.updatedAt = now();
    if (!rec.id) { rec.id = uid(); rec.createdAt = rec.createdAt || now(); }
    const i = this._map(col).get(rec.id);
    if (i != null) { this.db[col][i] = { ...this.db[col][i], ...rec }; rec = this.db[col][i]; }
    else { this.db[col].push(rec); this._map(col).set(rec.id, this.db[col].length - 1); }
    this._ver++; this._mapVer = this._ver;  // 맵은 그대로 유효
    this.save();
    return rec;
  },
  remove(col, id) {
    const i = this._map(col).get(id);
    if (i != null) this.db[col][i] = { id, deleted: true, updatedAt: now() };
    this._ver++; this._mapVer = this._ver;
    this.save();
  },
  setShared(patch) { Object.assign(this.db.shared, patch, { updatedAt: now() }); this.save(); },
};

function normalizeDB(d) {
  const base = emptyDB();
  const out = { ...base, ...d };
  COLLECTIONS.forEach(c => { if (!Array.isArray(out[c])) out[c] = []; });
  out.shared = { ...base.shared, ...(d.shared || {}) };
  return out;
}

/* 두 DB 병합: 같은 id면 updatedAt 이 최신인 쪽 채택 (삭제 표시 포함) */
function mergeDB(a, b) {
  a = normalizeDB(a || {}); b = normalizeDB(b || {});
  const out = emptyDB();
  COLLECTIONS.forEach(c => {
    const m = new Map();
    a[c].forEach(r => m.set(r.id, r));
    b[c].forEach(r => { const o = m.get(r.id); if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) m.set(r.id, r); });
    out[c] = [...m.values()];
  });
  out.shared = (b.shared.updatedAt || 0) > (a.shared.updatedAt || 0) ? b.shared : a.shared;
  return out;
}

/* ---------- 구글 Apps Script 동기화 ---------- */
const Sync = {
  busy: false, timer: null, status: 'idle', error: '',
  enabled() { return !!Store.local.syncUrl; },
  schedule() {
    if (!this.enabled() || !Store.local.autoSync) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), 2500);
  },
  async run(manual) {
    if (!this.enabled()) { if (manual) toast('설정에서 동기화 주소를 먼저 입력해 주세요'); return false; }
    if (this.busy) return false;
    if (!navigator.onLine) { this.status = 'offline'; Sync.notify(); return false; }
    this.busy = true; this.status = 'syncing'; this.notify();
    try {
      const L = Store.local;
      const pushFrom = L.lastPush || 0, startAt = now();
      // 바뀐 것만 보냄 (처음엔 전체)
      const changes = {};
      COLLECTIONS.forEach(c => { changes[c] = Store.db[c].filter(r => (r.updatedAt || 0) > pushFrom); });
      const shared = (Store.db.shared.updatedAt || 0) > pushFrom ? Store.db.shared : null;
      const res = await fetch(L.syncUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ v: 2, token: L.syncToken || '', since: L.srvSince || 0, changes, shared }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || '서버 오류');
      let changed = false;
      if (data.changes) {
        COLLECTIONS.forEach(c => (data.changes[c] || []).forEach(r => {
          const cur = Store.db[c][Store._map(c).get(r.id)];
          if (!cur || (r.updatedAt || 0) > (cur.updatedAt || 0)) {
            const i = Store._map(c).get(r.id);
            if (i != null) Store.db[c][i] = r; else { Store.db[c].push(r); Store._map(c).set(r.id, Store.db[c].length - 1); }
            changed = true;
          }
        }));
      } else if (data.db) { Store.db = mergeDB(data.db, Store.db); changed = true; }
      if (data.shared && (data.shared.updatedAt || 0) > (Store.db.shared.updatedAt || 0)) { Store.db.shared = { ...Store.db.shared, ...data.shared }; changed = true; }
      if (changed) { Store._ver++; await IDB.set('db', Store.db); }
      L.srvSince = data.now || L.srvSince; L.lastPush = startAt; L.lastSync = now();
      await Store.saveLocal();
      this.status = 'ok'; this.error = '';
      this.notify(changed);
      if (manual) toast('동기화 완료 ☁️');
      return true;
    } catch (e) {
      this.status = 'error'; this.error = e.message || String(e);
      this.notify();
      if (manual) toast('동기화 실패: ' + this.error);
      return false;
    } finally { this.busy = false; }
  },
  notify(changed) { window.dispatchEvent(new CustomEvent('sync-status', { detail: { changed } })); },
};
