/* 아인이네 책벌레 - 메인 (공통 UI, 오늘, 달력, 기록하기, 스캐너, 책 편집) */
'use strict';

const VIEWS = [
  { id: 'home', name: '오늘', icon: '🏠' },
  { id: 'calendar', name: '달력', icon: '📅' },
  { id: 'library', name: '책장', icon: '📚' },
  { id: 'stats', name: '통계', icon: '📊' },
  { id: 'level', name: '레벨', icon: '🎯' },
  { id: 'report', name: '포트폴리오', icon: '📄' },
  { id: 'settings', name: '설정', icon: '⚙️' },
];
const TABS = ['home', 'calendar', 'library', 'stats', 'more'];

const UI = {
  view: 'home', calMonth: todayStr().slice(0, 7), calSel: todayStr(),
  lib: { q: '', kind: 'all', own: 'all', read: 'all', level: 'all', cat: 'all', sort: 'recent', series: false, limit: 60 },
  stats: { period: 'month', child: '', from: '', to: '' },
  report: { month: todayStr().slice(0, 7) },
};
const ACT = {};   // click 핸들러
const CHG = {};   // change 핸들러
const INP = {};   // input 핸들러

/* ---------- 데이터 헬퍼 ---------- */
const children = () => Store.all('children').sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
function curChild() {
  const list = children();
  return list.find(c => c.id === Store.local.currentChild) || list[0] || null;
}
const childById = id => Store.get('children', id);
const bookById = id => id ? Store.get('books', id) : null;

let IDX = null;
function idx() {
  if (IDX && IDX.stamp === Store.db.logs.length + ':' + Store.db.books.length + ':' + Store._ver) return IDX;
  const byChildDate = {}, byBook = {};
  const logs = Store.all('logs');
  logs.forEach(l => {
    ((byChildDate[l.childId] ||= {})[l.date] ||= []).push(l);
    if (l.bookId) (byBook[l.bookId] ||= []).push(l);
  });
  IDX = { stamp: Store.db.logs.length + ':' + Store.db.books.length + ':' + Store._ver, byChildDate, byBook, logs };
  return IDX;
}

const dayLogs = (childId, date) => (idx().byChildDate[childId] || {})[date] || [];
function logsRange(childId, from, to) {
  const m = idx().byChildDate[childId] || {};
  const out = [];
  Object.keys(m).forEach(d => { if ((!from || d >= from) && (!to || d <= to)) out.push(...m[d]); });
  return out;
}
function logPages(l) {
  if (!READ_AREAS.includes(l.area)) return 0;
  if (l.pages != null && l.pages !== '') return +l.pages || 0;
  const b = bookById(l.bookId);
  return (b && b.pages ? +b.pages : 0) * (l.count || 1);
}
function sumByArea(logs) {
  const o = {}; AREAS.forEach(a => o[a.id] = 0);
  logs.forEach(l => { o[l.area] = (o[l.area] || 0) + (+l.minutes || 0); });
  return o;
}
function dayStatus(child, date) {
  const logs = dayLogs(child.id, date);
  if (!logs.length) return 'none';
  const g = child.goals || defaultGoals();
  const t = sumByArea(logs);
  const goalAreas = AREAS.filter(a => (g[a.id] || 0) > 0);
  const met = goalAreas.length && goalAreas.every(a => t[a.id] >= g[a.id]);
  const late = logs.every(l => l.src !== '잠수네' && l.createdAt && daysBetween(date, ymd(new Date(l.createdAt))) > 1);
  if (met) return late ? 'goal-late' : 'goal';
  return late ? 'late' : 'done';
}
function streak(child) {
  let d = todayStr();
  if (!dayLogs(child.id, d).length) d = addDays(d, -1);
  let n = 0;
  while (dayLogs(child.id, d).length) { n++; d = addDays(d, -1); }
  return n;
}
/* 책별 누적 기록: {childId: {focus, enread, koread, listen, total, first, last, year:{}}} */
function bookStats(bookId) {
  const out = {};
  (idx().byBook[bookId] || []).forEach(l => {
    const s = out[l.childId] ||= { focus: 0, enread: 0, koread: 0, listen: 0, other: 0, total: 0, first: l.date, last: l.date, years: {}, minutes: 0 };
    const c = +l.count || 1;
    s[l.area] = (s[l.area] || 0) + c;
    if (READ_AREAS.includes(l.area)) s.total += c;
    s.minutes += +l.minutes || 0;
    if (l.date < s.first) s.first = l.date;
    if (l.date > s.last) s.last = l.date;
    const y = l.date.slice(0, 4); s.years[y] = (s.years[y] || 0) + c;
  });
  return out;
}
function bookLabel(b) { return b ? b.title : ''; }
function levelChip(b) {
  if (!b) return '';
  const lv = b.kind === 'video' ? b.jd : b.j;
  return lv ? `<span class="lv lv-${b.kind === 'video' ? 'jd' : String(lv).startsWith('JK') ? 'jk' : 'j'}">${esc(lv)}</span>` : '';
}
function coverHtml(b, cls = '') {
  if (b && b.cover) return `<img class="cover ${cls}" src="${esc(b.cover)}" loading="lazy" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'cover ph ${cls}',textContent:'${esc((b.title || '?').slice(0, 1)).replace(/'/g, '')}'}))">`;
  const hue = b ? [...(b.title || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360 : 0;
  const ico = b ? (b.kind === 'video' ? '📺' : esc((b.title || '?').slice(0, 2))) : '✏️';
  return `<span class="cover ph ${cls}" style="background:hsl(${hue} 45% 88%);color:hsl(${hue} 40% 30%)">${ico}</span>`;
}
const childDot = c => `<span class="cdot" style="background:${c.color}">${esc(c.emoji || c.name.slice(0, 1))}</span>`;
const ratingIcon = v => (RATINGS.find(r => r.v === +v) || {}).icon || '';

/* ---------- 공통 UI ---------- */
function toast(msg, ms = 2400) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
const Modal = {
  stack: [],
  open(html, opts = {}) {
    const back = document.createElement('div');
    back.className = 'modal-back' + (opts.full ? ' full' : '');
    back.innerHTML = `<div class="modal ${opts.cls || ''}" role="dialog">${html}</div>`;
    back.addEventListener('mousedown', e => { back._down = e.target === back; });
    back.addEventListener('click', e => { if (e.target === back && back._down && !opts.sticky) Modal.close(); });
    document.getElementById('modals').appendChild(back);
    this.stack.push({ el: back, opts });
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => back.classList.add('in'));
    return back;
  },
  set(html) { const m = this.stack[this.stack.length - 1]; if (m) m.el.querySelector('.modal').innerHTML = html; },
  close() {
    const m = this.stack.pop(); if (!m) return;
    if (m.opts.onClose) m.opts.onClose();
    m.el.remove();
    if (!this.stack.length) document.body.classList.remove('modal-open');
  },
  closeAll() { while (this.stack.length) this.close(); },
};
function modalHead(title, extra = '') {
  return `<div class="m-head"><h3>${title}</h3>${extra}<button class="icon-btn" data-act="closeModal" aria-label="닫기">✕</button></div>`;
}
function confirmBox(msg, okText = '확인', danger = false) {
  return new Promise(res => {
    Modal.open(`<div class="m-body"><p class="confirm-msg">${msg}</p></div>
      <div class="m-foot"><button class="btn ghost" data-act="cfNo">취소</button><button class="btn ${danger ? 'danger' : 'primary'}" data-act="cfYes">${okText}</button></div>`, { cls: 'small', onClose: () => res(ConfirmState.v) });
    ConfirmState.v = false;
  });
}
const ConfirmState = { v: false };
ACT.cfYes = () => { ConfirmState.v = true; Modal.close(); };
ACT.cfNo = () => { ConfirmState.v = false; Modal.close(); };
ACT.closeModal = () => Modal.close();

/* ---------- 레이아웃 ---------- */
function renderNav() {
  const side = VIEWS.map(v => `<a href="#${v.id}" class="${UI.view === v.id ? 'on' : ''}" data-act="go" data-v="${v.id}"><span>${v.icon}</span>${v.name}</a>`).join('');
  document.getElementById('sidenav').innerHTML = side +
    `<div class="side-actions"><button class="btn primary block" data-act="openAdd">＋ 기록하기</button>
     <button class="btn ghost block" data-act="openScanner" data-mode="check">🏪 서점모드(보유확인)</button></div>`;
  const tabs = TABS.map(id => {
    if (id === 'more') {
      const on = ['level', 'report', 'settings'].includes(UI.view);
      return `<a class="${on ? 'on' : ''}" data-act="openMore"><span>☰</span>더보기</a>`;
    }
    const v = VIEWS.find(x => x.id === id);
    return `<a class="${UI.view === id ? 'on' : ''}" data-act="go" data-v="${id}"><span>${v.icon}</span>${v.name}</a>`;
  });
  document.getElementById('tabbar').innerHTML = tabs.join('');
}
function renderTop() {
  const c = curChild();
  const kids = children();
  const v = VIEWS.find(x => x.id === UI.view);
  const chips = kids.map(k => `<button class="kid ${c && k.id === c.id ? 'on' : ''}" style="--kc:${k.color}" data-act="pickChild" data-id="${k.id}">${esc(k.emoji || '')} ${esc(k.name)}</button>`).join('');
  document.getElementById('topbar').innerHTML = `
    <div class="tb-title"><h1>${v ? v.icon + ' ' + v.name : ''}</h1><small>${fmtDate(todayStr(), { year: true })}</small></div>
    <div class="kids">${chips}${kids.length ? '' : ''}</div>
    <div class="tb-sync" data-act="syncNow" title="동기화">${syncBadge()}</div>`;
  document.getElementById('side-sync').innerHTML = syncBadge(true);
}
function syncBadge(long) {
  if (!Sync.enabled()) return long ? `<button class="linklike" data-act="go" data-v="settings" data-sec="sync">☁️ 동기화 꺼짐 · 설정</button>` : '<span class="sync off" title="동기화 꺼짐">☁️</span>';
  const st = Sync.status;
  const t = Store.local.lastSync ? new Date(Store.local.lastSync).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '';
  const map = { syncing: ['⏳', '동기화 중…'], ok: ['☁️', `동기화됨 ${t}`], error: ['⚠️', '동기화 오류'], offline: ['📴', '오프라인'], idle: ['☁️', t ? `마지막 동기화 ${t}` : '동기화 대기'] };
  const [i, txt] = map[st] || map.idle;
  return long ? `<button class="linklike" data-act="syncNow">${i} ${txt}</button>` : `<span class="sync ${st}" title="${txt}">${i}</span>`;
}

function render() {
  renderNav(); renderTop();
  const main = document.getElementById('main');
  if (!children().length && UI.view !== 'settings') { main.innerHTML = viewWelcome(); return; }
  const fn = { home: viewHome, calendar: viewCalendar, library: viewLibrary, stats: viewStats, level: viewLevel, report: viewReport, settings: viewSettings }[UI.view] || viewHome;
  main.innerHTML = fn();
  document.getElementById('fab').style.display = ['settings', 'report'].includes(UI.view) ? 'none' : '';
}
function go(v, sec) {
  UI.view = v; location.hash = v;
  render();
  window.scrollTo(0, 0);
  if (sec) setTimeout(() => document.getElementById('sec-' + sec)?.scrollIntoView({ behavior: 'smooth' }), 50);
}
ACT.go = el => { Modal.closeAll(); go(el.dataset.v, el.dataset.sec); };
ACT.pickChild = el => { Store.local.currentChild = el.dataset.id; Store.saveLocal(); render(); };
ACT.syncNow = () => Sync.run(true);
ACT.openMore = () => {
  Modal.open(`${modalHead('더보기')}<div class="m-body more-grid">
    <button data-act="go" data-v="level"><span>🎯</span>레벨·테스트</button>
    <button data-act="go" data-v="report"><span>📄</span>포트폴리오·상장</button>
    <button data-act="openScanner" data-mode="check"><span>🏪</span>서점모드<br><small>보유·읽음 확인</small></button>
    <button data-act="openScanner" data-mode="shelf"><span>📷</span>책장 연속등록</button>
    <button data-act="go" data-v="settings"><span>⚙️</span>설정·백업·동기화</button>
    <button data-act="go" data-v="settings" data-sec="install"><span>📱</span>아이폰 설치법</button>
  </div>`, { cls: 'sheet' });
};

/* ---------- 첫 화면 ---------- */
function viewWelcome() {
  return `<section class="welcome card">
    <div class="w-hero">🐛📚</div>
    <h2>아인이네 책벌레 포트폴리오</h2>
    <p>흘려듣기 · 집중듣기 · 영어책 · 한글책을 바코드로 쉽게 기록하고<br>달력·책장·통계·레벨로 아이의 성장을 한눈에 보는 우리집 전용 기록장이에요.</p>
    <ul class="w-points">
      <li>📷 책 뒤 바코드를 찍으면 제목·쪽수가 자동으로</li>
      <li>🏠 우리집 책장 + 아이별 회독 수 → 중복구매 방지</li>
      <li>📅 달력에 매일의 기록, 목표 달성일은 금색 동그라미</li>
      <li>📊 J단계 분포·누적 영어시간·1000권 읽기 진행률</li>
      <li>☁️ 엄마 아이폰 ↔ 아빠 노트북 자동 동기화 (선택)</li>
    </ul>
    <div class="w-actions">
      <button class="btn primary big" data-act="editChild">👶 아이 등록하고 시작하기</button>
      <button class="btn ghost" data-act="loadSample">샘플 데이터로 먼저 둘러보기</button>
    </div>
    <p class="muted small">기록은 이 기기 안에 저장돼요. 다른 기기와 함께 쓰려면 설정 › 동기화를 켜 주세요.</p>
  </section>`;
}

/* ---------- 오늘 ---------- */
function viewHome() {
  const c = curChild(); const t = todayStr();
  const logs = dayLogs(c.id, t);
  const sums = sumByArea(logs);
  const g = c.goals || defaultGoals();
  const total = Object.values(sums).reduce((a, b) => a + b, 0);
  const en = EN_AREAS.reduce((s, a) => s + sums[a], 0);
  const rings = AREAS.filter(a => g[a.id] > 0 || sums[a.id] > 0).map(a => {
    const pct = g[a.id] ? sums[a.id] / g[a.id] : (sums[a.id] ? 1 : 0);
    return `<button class="ring-box" data-act="openAdd" data-area="${a.id}">
      ${Charts.ring(pct, a.color, 68, pct >= 1 ? '✓' : Math.round(pct * 100) + '%')}
      <b>${a.icon} ${a.name}</b><small>${fmtMin(sums[a.id])}${g[a.id] ? ' / ' + fmtMin(g[a.id]) : ''}</small></button>`;
  }).join('');
  const month = t.slice(0, 7);
  const mLogs = logsRange(c.id, month + '-01', month + '-31');
  const mDays = new Set(mLogs.map(l => l.date)).size;
  const mEn = mLogs.filter(l => EN_AREAS.includes(l.area)).reduce((s, l) => s + (+l.minutes || 0), 0);
  const allEn = logsRange(c.id).filter(l => EN_AREAS.includes(l.area)).reduce((s, l) => s + (+l.minutes || 0), 0);
  const st = streak(c);
  const journal = Store.all('journals').find(j => j.childId === c.id && j.date === t);

  // 최근 자주 읽은 책 (반복 읽기 원탭 기록)
  const since = addDays(t, -30);
  const freq = {};
  logsRange(c.id, since, t).forEach(l => { if (l.bookId) freq[l.bookId] = (freq[l.bookId] || 0) + 1; });
  const recent = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([id]) => bookById(id)).filter(Boolean);

  return `
  <section class="card today-card">
    <div class="today-head">
      <div><h2>${esc(c.emoji || '')} ${esc(c.name)}의 오늘</h2><p class="muted">${fmtDate(t)} · 총 ${fmtMin(total)} (영어 ${fmtMin(en)})</p></div>
      <div class="streak ${st >= 7 ? 'hot' : ''}"><b>${st}</b><small>일 연속</small></div>
    </div>
    <div class="rings">${rings}</div>
  </section>

  <section class="quick">
    <button class="q q1" data-act="openScanner" data-mode="add"><span>📷</span>바코드로 기록</button>
    <button class="q q2" data-act="openAdd"><span>📝</span>직접 기록</button>
    <button class="q q3" data-act="openAdd" data-area="listen"><span>📺</span>영상(흘려듣기)</button>
    <button class="q q4" data-act="openScanner" data-mode="check"><span>🏪</span>서점모드</button>
  </section>

  ${recent.length ? `<section class="card">
    <div class="card-h"><h3>🔁 최근 자주 본 책 · 영상 <small class="muted">누르면 바로 담겨요</small></h3></div>
    <div class="chips-scroll">${recent.map(b => `<button class="book-chip" data-act="quickAdd" data-id="${b.id}">${coverHtml(b, 'xs')}<span>${esc(b.title)}</span>${levelChip(b)}</button>`).join('')}</div>
  </section>` : ''}

  <section class="card">
    <div class="card-h"><h3>📋 오늘 기록 <small class="muted">${logs.length}건</small></h3>
      <button class="btn sm" data-act="copyYesterday">어제 기록 불러오기</button></div>
    ${dayListHtml(c, t)}
  </section>

  <section class="card">
    <div class="card-h"><h3>✍️ 오늘의 한마디 <small class="muted">진행 메모 · 아이 반응 · 칭찬</small></h3></div>
    <textarea class="journal" rows="3" placeholder="예) 매직트리하우스 집듣 하면서 깔깔 웃음. 처음으로 혼자 한 권 끝까지 읽었다!" data-chg="journal" data-date="${t}">${esc(journal ? journal.text : '')}</textarea>
  </section>

  <section class="mini-stats">
    <div><b>${mDays}</b><small>이번 달 기록일</small></div>
    <div><b>${fmtHour(mEn)}</b><small>이번 달 영어</small></div>
    <div><b>${fmtHour(allEn)}</b><small>누적 영어 노출</small></div>
    <div><b>${num(countBooks(c.id, 'enread'))}</b><small>누적 영어책(권)</small></div>
  </section>
  ${alertsHtml(c)}`;
}
function countBooks(childId, area, from, to) {
  return logsRange(childId, from, to).filter(l => l.area === area).reduce((s, l) => s + (+l.count || 1), 0);
}
function alertsHtml(c) {
  const out = [];
  const warn = Store.db.shared.repeatWarn || 15;
  const y = todayStr().slice(0, 4);
  const cnt = {};
  logsRange(c.id, y + '-01-01', y + '-12-31').forEach(l => { if (l.bookId && READ_AREAS.includes(l.area)) cnt[l.bookId] = (cnt[l.bookId] || 0) + (+l.count || 1); });
  const over = Object.entries(cnt).filter(([, n]) => n >= warn).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (over.length) out.push(`<li>🔁 올해 ${warn}회 이상 읽은 책 ${over.length}권: ${over.map(([id, n]) => `<a data-act="openBook" data-id="${id}">${esc(bookLabel(bookById(id)))}</a>(${n}회)`).join(', ')} · 잠시 책장에서 쉬게 하고 새 책으로 바꿔 주면 좋아요.</li>`);
  const last = {};
  AREAS.forEach(a => { const g = (c.goals || {})[a.id]; if (!g) return; for (let i = 0; i < 4; i++) { if (dayLogs(c.id, addDays(todayStr(), -i)).some(l => l.area === a.id)) return; } last[a.id] = true; });
  Object.keys(last).forEach(a => out.push(`<li>⏰ ${AREA[a].name} 기록이 4일째 없어요.</li>`));
  const lv = latestLevel(c.id);
  if (!lv) out.push(`<li>🎯 아직 레벨 기록이 없어요. <a data-act="go" data-v="level">레벨 탭</a>에서 현재 단계를 정해두면 J단계 추천 비율을 볼 수 있어요.</li>`);
  return out.length ? `<section class="card alerts"><h3>💡 알림</h3><ul>${out.join('')}</ul></section>` : '';
}
function dayListHtml(c, date, opts = {}) {
  const logs = dayLogs(c.id, date).slice().sort((a, b) => AREAS.findIndex(x => x.id === a.area) - AREAS.findIndex(x => x.id === b.area) || (a.createdAt - b.createdAt));
  if (!logs.length) return `<div class="empty">아직 기록이 없어요<br><button class="btn primary sm" data-act="openAdd" data-date="${date}">＋ 기록 추가</button></div>`;
  const groups = AREAS.map(a => {
    const ls = logs.filter(l => l.area === a.id);
    if (!ls.length) return '';
    const mins = ls.reduce((s, l) => s + (+l.minutes || 0), 0);
    const cnt = ls.reduce((s, l) => s + (l.bookId ? (+l.count || 1) : 0), 0);
    return `<div class="dl-group"><div class="dl-h" style="--ac:${a.color}"><b>${a.icon} ${a.name}</b><span>${cnt && READ_AREAS.includes(a.id) ? cnt + '권 · ' : ''}${fmtMin(mins)}</span></div>
      ${ls.map(l => { const b = bookById(l.bookId); return `<button class="dl-row" data-act="editLog" data-id="${l.id}">
        ${coverHtml(b, 'xs')}<span class="dl-t">${esc(b ? b.title : (l.title || a.name))}${b ? levelChip(b) : ''}</span>
        <span class="dl-m">${l.count > 1 ? `×${l.count} ` : ''}${l.minutes ? fmtMin(l.minutes) : ''} ${ratingIcon(l.rating)}</span></button>`; }).join('')}</div>`;
  }).join('');
  return `<div class="daylist">${groups}</div>${opts.addBtn ? `<button class="btn sm block" data-act="openAdd" data-date="${date}">＋ 이 날짜에 기록 추가</button>` : ''}`;
}
CHG.journal = el => {
  const c = curChild(); const date = el.dataset.date;
  const j = Store.all('journals').find(x => x.childId === (el.dataset.child || c.id) && x.date === date);
  Store.upsert('journals', { ...(j || {}), childId: el.dataset.child || c.id, date, text: el.value });
  toast('한마디 저장됨');
};
ACT.copyYesterday = () => {
  const c = curChild(); const t = todayStr();
  let d = addDays(t, -1), logs = [];
  for (let i = 0; i < 7 && !logs.length; i++) { logs = dayLogs(c.id, d); if (!logs.length) d = addDays(d, -1); }
  if (!logs.length) return toast('최근 7일 안에 불러올 기록이 없어요');
  openAdd({ date: t, area: logs[0].area, items: logs.filter(l => l.area === logs[0].area).map(l => itemFromLog(l)), note: `${fmtDate(d)} 기록(${AREA[logs[0].area].name})을 불러왔어요. 다른 영역은 위 탭을 바꿔서 불러올 수 있어요.`, copyFrom: d });
};
function itemFromLog(l) {
  const b = bookById(l.bookId);
  return { bookId: l.bookId || null, title: b ? b.title : l.title, minutes: l.minutes || '', count: l.count || 1, rating: '', pages: null };
}
ACT.quickAdd = el => {
  const b = bookById(el.dataset.id); const c = curChild();
  const last = (idx().byBook[b.id] || []).filter(l => l.childId === c.id).sort((x, y) => (y.date > x.date ? 1 : -1))[0];
  const area = last ? last.area : (b.kind === 'video' ? 'listen' : b.kind === 'ko' ? 'koread' : 'enread');
  openAdd({ area, items: [{ bookId: b.id, title: b.title, minutes: last && last.minutes ? last.minutes : '', count: 1, rating: '' }] });
};

/* ---------- 달력 ---------- */
function viewCalendar() {
  const c = curChild();
  const [y, m] = UI.calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1), last = new Date(y, m, 0);
  const t = todayStr();
  const from = UI.calMonth + '-01', to = UI.calMonth + '-' + pad2(last.getDate());
  const mLogs = logsRange(c.id, from, to);
  const sums = sumByArea(mLogs);
  const days = new Set(mLogs.map(l => l.date));
  let goalDays = 0;
  for (let d = 1; d <= last.getDate(); d++) { const s = dayStatus(c, `${UI.calMonth}-${pad2(d)}`); if (s.startsWith('goal')) goalDays++; }
  const elapsed = UI.calMonth === t.slice(0, 7) ? new Date().getDate() : (UI.calMonth < t.slice(0, 7) ? last.getDate() : 0);
  const books = mLogs.filter(l => ['enread', 'focus'].includes(l.area)).reduce((s, l) => s + (+l.count || 1), 0);
  const kbooks = mLogs.filter(l => l.area === 'koread').reduce((s, l) => s + (+l.count || 1), 0);
  const pages = mLogs.reduce((s, l) => s + logPages(l), 0);
  const fullMonth = elapsed && days.size >= elapsed && UI.calMonth < t.slice(0, 7);

  let cells = '';
  for (let i = 0; i < first.getDay(); i++) cells += '<div class="cal-c empty"></div>';
  for (let d = 1; d <= last.getDate(); d++) {
    const ds = `${UI.calMonth}-${pad2(d)}`;
    const logs = dayLogs(c.id, ds);
    const st = dayStatus(c, ds);
    const s = sumByArea(logs);
    const tot = Object.values(s).reduce((a, b) => a + b, 0);
    const maxBar = 180;
    const bars = AREAS.filter(a => s[a.id]).map(a => `<i style="background:${a.color};width:${Math.min(100, s[a.id] / maxBar * 100)}%"></i>`).join('');
    cells += `<button class="cal-c ${ds === UI.calSel ? 'sel' : ''} ${ds === t ? 'today' : ''} ${ds > t ? 'future' : ''}" data-act="calSel" data-d="${ds}">
      <span class="cal-d st-${st}">${d}</span>
      ${tot ? `<span class="cal-bars">${bars}</span><span class="cal-t">${tot >= 60 ? (Math.round(tot / 6) / 10) + 'h' : tot + 'm'}</span>` : ''}
    </button>`;
  }
  const selJ = Store.all('journals').find(j => j.childId === c.id && j.date === UI.calSel);
  return `
  <section class="card">
    <div class="cal-nav">
      <button class="icon-btn" data-act="calMove" data-n="-1">‹</button>
      <h2>${y}년 ${m}월 ${fullMonth ? '<span class="badge gold">🏅 개근</span>' : ''}</h2>
      <button class="icon-btn" data-act="calMove" data-n="1">›</button>
      <button class="btn sm ghost" data-act="calToday">오늘</button>
    </div>
    <div class="msum">
      <div><b>${days.size}</b>/${elapsed || last.getDate()}<small>기록일</small></div>
      <div><b>${goalDays}</b><small>목표달성일</small></div>
      ${AREAS.filter(a => sums[a.id]).map(a => `<div style="--ac:${a.color}" class="ac"><b>${fmtHour(sums[a.id])}</b><small>${a.icon} ${a.short}</small></div>`).join('')}
      <div><b>${books}</b><small>영어책(권)</small></div>
      <div><b>${kbooks}</b><small>한글책(권)</small></div>
      <div><b>${num(pages)}</b><small>쪽수</small></div>
    </div>
    <div class="cal-grid">${WEEK.map((w, i) => `<div class="cal-w ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('')}${cells}</div>
    <div class="cal-legend"><span><i class="st-goal"></i>목표 달성</span><span><i class="st-done"></i>기록함</span><span><i class="st-late"></i>나중에 몰아서 입력</span>${AREAS.map(a => `<span><i class="sq" style="background:${a.color}"></i>${a.short}</span>`).join('')}</div>
  </section>
  <section class="card" id="cal-day">
    <div class="card-h"><h3>${fmtDate(UI.calSel)} 기록</h3><button class="btn sm primary" data-act="openAdd" data-date="${UI.calSel}">＋ 추가</button></div>
    ${dayListHtml(c, UI.calSel)}
    <textarea class="journal" rows="2" placeholder="이 날의 한마디" data-chg="journal" data-date="${UI.calSel}">${esc(selJ ? selJ.text : '')}</textarea>
  </section>`;
}
ACT.calSel = el => { UI.calSel = el.dataset.d; render(); if (innerWidth < 900) document.getElementById('cal-day')?.scrollIntoView({ behavior: 'smooth' }); };
ACT.calMove = el => { const [y, m] = UI.calMonth.split('-').map(Number); const d = new Date(y, m - 1 + (+el.dataset.n), 1); UI.calMonth = ymd(d).slice(0, 7); render(); };
ACT.calToday = () => { UI.calMonth = todayStr().slice(0, 7); UI.calSel = todayStr(); render(); };

/* ---------- 기록하기 (장바구니 방식) ---------- */
let R = null;
function openAdd(opts = {}) {
  const c = curChild();
  if (!c) return toast('먼저 아이를 등록해 주세요');
  R = {
    date: opts.date || (UI.view === 'calendar' ? UI.calSel : todayStr()),
    childIds: opts.childIds || [c.id],
    area: opts.area || 'enread',
    items: opts.items || [],
    totalMin: '', timeOnlyTitle: '', timeOnlyMin: '', memo: '',
    note: opts.note || '', copyFrom: opts.copyFrom || null,
  };
  if (Modal.stack.length && Modal.stack[Modal.stack.length - 1].opts.isAdd) Modal.set(addHtml());
  else Modal.open(addHtml(), { cls: 'add-modal', isAdd: true, sticky: true });
}
ACT.openAdd = el => openAdd({ area: el.dataset.area, date: el.dataset.date });
function addHtml() {
  const kids = children();
  const a = AREA[R.area];
  const isVideo = R.area === 'listen', isOther = R.area === 'other';
  const recentPool = recentBooksFor(R.area);
  const itemRows = R.items.map((it, i) => {
    const b = bookById(it.bookId);
    const st = b ? bookStats(b.id) : {};
    const reads = R.childIds.map(cid => { const s = st[cid]; const ch = childById(cid); return s ? `${ch.emoji || ''}${s.total || s.listen || 0}회` : ''; }).filter(Boolean).join(' ');
    return `<div class="it-row">
      ${coverHtml(b, 'sm')}
      <div class="it-main">
        <div class="it-t">${esc(b ? b.title : it.title)} ${levelChip(b)} ${reads ? `<small class="muted">지난 기록 ${reads}</small>` : '<small class="new">NEW</small>'}</div>
        ${b && b.kind === 'en' && !b.j ? `<div class="it-lv"><select data-chg="itLevel" data-id="${b.id}"><option value="">J단계 지정(선택)</option>${J_LEVELS.map(j => `<option value="${j}">${j} · ${J_DESC[j]}</option>`).join('')}</select></div>` : ''}
        ${b && b.kind === 'video' && !b.jd ? `<div class="it-lv"><select data-chg="itLevel" data-id="${b.id}" data-v="1"><option value="">JD단계 지정(선택)</option>${JD_LEVELS.map(j => `<option>${j}</option>`).join('')}</select></div>` : ''}
        <div class="it-ctl">
          ${!isVideo ? `<label class="stepper">횟수<button data-act="itCount" data-i="${i}" data-n="-1">−</button><b>${it.count}</b><button data-act="itCount" data-i="${i}" data-n="1">＋</button></label>` : ''}
          <label class="minin"><input type="number" inputmode="numeric" min="0" placeholder="분" value="${esc(it.minutes)}" data-inp="itMin" data-i="${i}">분</label>
          <span class="rate">${RATINGS.slice(0, 4).map(r => `<button class="${+it.rating === r.v ? 'on' : ''}" data-act="itRate" data-i="${i}" data-v="${r.v}" title="${r.name}">${r.icon}</button>`).join('')}</span>
        </div>
      </div>
      <button class="icon-btn" data-act="itDel" data-i="${i}" aria-label="삭제">✕</button>
    </div>`;
  }).join('');
  const canCopy = R.copyFrom;
  return `${modalHead('📝 기록하기')}
  <div class="m-body">
    ${R.note ? `<p class="note">${esc(R.note)}</p>` : ''}
    <div class="row2">
      <label class="field"><span>날짜</span><div class="date-row"><button class="icon-btn" data-act="addDate" data-n="-1">‹</button><input type="date" value="${R.date}" max="${todayStr()}" data-chg="addDate"><button class="icon-btn" data-act="addDate" data-n="1">›</button></div></label>
      ${kids.length > 1 ? `<div class="field"><span>누구 기록? <small class="muted">(형제가 함께 봤다면 여러 명 선택)</small></span><div class="kidsel">${kids.map(k => `<button class="kid ${R.childIds.includes(k.id) ? 'on' : ''}" style="--kc:${k.color}" data-act="addKid" data-id="${k.id}">${esc(k.emoji || '')} ${esc(k.name)}</button>`).join('')}</div></div>` : ''}
    </div>
    <div class="seg area-seg">${AREAS.map(x => `<button class="${x.id === R.area ? 'on' : ''}" style="--ac:${x.color}" data-act="addArea" data-a="${x.id}">${x.icon}<span>${x.name}</span></button>`).join('')}</div>
    <p class="muted small area-desc">${a.desc}${canCopy ? ` · <a data-act="copyArea">${fmtDate(R.copyFrom)}의 ${a.name} 불러오기</a>` : ''}</p>

    ${isOther ? '' : `<div class="add-src">
      <button class="btn" data-act="openScanner" data-mode="add">📷 바코드 스캔</button>
      <button class="btn" data-act="pickBook">🔍 ${isVideo ? '영상 찾기/추가' : '책 검색·직접입력'}</button>
    </div>
    ${recentPool.length ? `<div class="chips-scroll small">${recentPool.map(b => `<button class="book-chip ${R.items.some(i => i.bookId === b.id) ? 'on' : ''}" data-act="addRecent" data-id="${b.id}">${coverHtml(b, 'xs')}<span>${esc(b.title)}</span>${levelChip(b)}</button>`).join('')}</div>` : ''}`}

    ${R.items.length ? `<div class="items">${itemRows}</div>
      <div class="total-min"><label>⏱ ${a.name} 총 시간 <input type="number" inputmode="numeric" min="0" placeholder="분" value="${esc(R.totalMin)}" data-inp="totalMin"> 분</label>
      <small class="muted">개별 시간을 비워두면 총 시간을 책 수만큼 나눠 넣어요</small></div>`
      : `<div class="timeonly">
          <p class="muted small">${isOther ? '무엇을 했는지와 시간을 적어주세요.' : isVideo ? '영상을 고르거나, 제목 없이 시간만 기록해도 돼요.' : '책을 담거나, 책 없이 시간만 기록할 수 있어요.'}</p>
          <div class="row2"><input placeholder="${isOther ? '예) 영어일기 쓰기, 연산 2장' : isVideo ? '내용 (선택) 예) 넷플릭스 페파피그' : '내용 (선택) 예) 도서관에서 그림책 여러 권'}" value="${esc(R.timeOnlyTitle)}" data-inp="toTitle">
          <label class="minin"><input type="number" inputmode="numeric" min="0" placeholder="분" value="${esc(R.timeOnlyMin)}" data-inp="toMin">분</label></div>
          <div class="presets">${[10, 20, 30, 40, 60, 90, 120].map(m => `<button class="chip" data-act="toPreset" data-m="${m}">${fmtMin(m)}</button>`).join('')}</div>
        </div>`}
    <label class="field"><span>메모 (선택)</span><input placeholder="아이 반응, 특이사항" value="${esc(R.memo)}" data-inp="addMemo"></label>
  </div>
  <div class="m-foot"><button class="btn ghost" data-act="closeModal">취소</button><button class="btn primary" data-act="saveAdd">저장 ${R.items.length ? `(${R.items.length}건)` : ''}</button></div>`;
}
function recentBooksFor(area) {
  const kind = area === 'listen' ? 'video' : area === 'koread' ? 'ko' : 'en';
  const freq = {};
  const since = addDays(todayStr(), -45);
  R.childIds.forEach(cid => logsRange(cid, since).forEach(l => { if (l.bookId && l.area === area) freq[l.bookId] = (freq[l.bookId] || 0) + 1; }));
  let list = Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([id]) => bookById(id)).filter(b => b && b.kind === kind);
  if (list.length < 6) {
    const extra = Store.all('books').filter(b => b.kind === kind && !list.includes(b)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8 - list.length);
    list = list.concat(extra);
  }
  return list.slice(0, 16);
}
const rerenderAdd = () => Modal.set(addHtml());
function findAddModal() { return Modal.stack.find(m => m.opts.isAdd); }
function rerenderAddAnywhere() { const m = findAddModal(); if (m) m.el.querySelector('.modal').innerHTML = addHtml(); }
ACT.addDate = el => { const d = addDays(R.date, +el.dataset.n); if (d > todayStr()) return; R.date = d; rerenderAdd(); };
CHG.addDate = el => { if (el.value) { R.date = el.value; rerenderAdd(); } };
ACT.addKid = el => { const id = el.dataset.id; R.childIds = R.childIds.includes(id) ? R.childIds.filter(x => x !== id) : [...R.childIds, id]; if (!R.childIds.length) R.childIds = [id]; rerenderAdd(); };
ACT.addArea = el => {
  const prev = R.area; R.area = el.dataset.a;
  const kindOf = a => a === 'listen' ? 'video' : a === 'koread' ? 'ko' : a === 'other' ? 'other' : 'en';
  if (kindOf(prev) !== kindOf(R.area)) R.items = R.items.filter(i => { const b = bookById(i.bookId); return b && b.kind === kindOf(R.area); });
  rerenderAdd();
};
ACT.copyArea = () => { R.items = dayLogs(R.childIds[0], R.copyFrom).filter(l => l.area === R.area).map(itemFromLog); rerenderAdd(); };
ACT.addRecent = el => { const b = bookById(el.dataset.id); if (R.items.some(i => i.bookId === b.id)) R.items = R.items.filter(i => i.bookId !== b.id); else addItem(b); rerenderAdd(); };
function addItem(b, extra = {}) {
  const ex = R.items.find(i => i.bookId === b.id);
  if (ex) { ex.count++; return ex; }
  const it = { bookId: b.id, title: b.title, minutes: '', count: 1, rating: '', ...extra };
  R.items.push(it); return it;
}
ACT.itCount = el => { const it = R.items[+el.dataset.i]; it.count = Math.max(1, (it.count || 1) + (+el.dataset.n)); rerenderAdd(); };
ACT.itRate = el => { const it = R.items[+el.dataset.i]; it.rating = +it.rating === +el.dataset.v ? '' : +el.dataset.v; rerenderAdd(); };
ACT.itDel = el => { R.items.splice(+el.dataset.i, 1); rerenderAdd(); };
CHG.itLevel = el => { const b = bookById(el.dataset.id); if (!b || !el.value) return; Store.upsert('books', { ...b, [el.dataset.v ? 'jd' : 'j']: el.value }); rerenderAdd(); toast(b.title + ' → ' + el.value); };
INP.itMin = el => { R.items[+el.dataset.i].minutes = el.value; };
INP.totalMin = el => { R.totalMin = el.value; };
INP.toTitle = el => { R.timeOnlyTitle = el.value; };
INP.toMin = el => { R.timeOnlyMin = el.value; };
INP.addMemo = el => { R.memo = el.value; };
ACT.toPreset = el => { R.timeOnlyMin = String((+R.timeOnlyMin || 0) + (+el.dataset.m)); rerenderAdd(); };
ACT.saveAdd = () => {
  const recs = [];
  if (R.items.length) {
    const empty = R.items.filter(i => !(+i.minutes));
    const fixed = R.items.reduce((s, i) => s + (+i.minutes || 0), 0);
    const remain = Math.max(0, (+R.totalMin || 0) - fixed);
    if (remain && empty.length) {
      const per = Math.floor(remain / empty.length);
      empty.forEach((i, k) => { i.minutes = per + (k < remain - per * empty.length ? 1 : 0); });
    }
    R.items.forEach(i => recs.push({ area: R.area, bookId: i.bookId, minutes: +i.minutes || 0, count: +i.count || 1, rating: i.rating || '', memo: R.memo }));
  } else {
    if (!(+R.timeOnlyMin)) return toast('책을 담거나 시간을 입력해 주세요');
    recs.push({ area: R.area, bookId: null, title: R.timeOnlyTitle.trim() || AREA[R.area].name, minutes: +R.timeOnlyMin, count: 1, memo: R.memo });
  }
  R.childIds.forEach(cid => recs.forEach(r => Store.upsert('logs', { ...r, childId: cid, date: R.date })));
  // 반복 경고
  const warn = Store.db.shared.repeatWarn || 15, y = R.date.slice(0, 4);
  const msgs = [];
  R.items.forEach(i => R.childIds.forEach(cid => {
    const s = bookStats(i.bookId)[cid];
    if (s && READ_AREAS.includes(R.area) && (s.years[y] || 0) >= warn) msgs.push(`${bookLabel(bookById(i.bookId))} 올해 ${s.years[y]}회째`);
  }));
  Modal.closeAll();
  render();
  toast(msgs.length ? `저장 완료! 🔁 ${msgs[0]} — 잠시 쉬게 해도 좋아요` : `저장 완료! ${R.childIds.length > 1 ? R.childIds.length + '명 · ' : ''}${recs.length}건 ✅`, msgs.length ? 4000 : 2400);
};

/* ---------- 기록 수정 ---------- */
ACT.editLog = el => {
  const l = Store.get('logs', el.dataset.id); if (!l) return;
  const b = bookById(l.bookId);
  Modal.open(`${modalHead('기록 수정')}
  <div class="m-body edit-log">
    <div class="it-row">${coverHtml(b, 'sm')}<div class="it-main"><div class="it-t">${esc(b ? b.title : l.title)} ${levelChip(b)}</div>
      <small class="muted">${childById(l.childId)?.name || ''} · ${AREA[l.area].name}${b ? ` · <a data-act="openBook" data-id="${b.id}">책 정보 보기</a>` : ''}</small></div></div>
    <div class="grid2">
      <label class="field"><span>날짜</span><input type="date" id="el-date" value="${l.date}"></label>
      <label class="field"><span>영역</span><select id="el-area">${AREAS.map(a => `<option value="${a.id}" ${a.id === l.area ? 'selected' : ''}>${a.icon} ${a.name}</option>`).join('')}</select></label>
      ${b ? '' : `<label class="field"><span>내용</span><input id="el-title" value="${esc(l.title || '')}"></label>`}
      <label class="field"><span>시간(분)</span><input type="number" inputmode="numeric" id="el-min" value="${l.minutes || ''}"></label>
      <label class="field"><span>횟수</span><input type="number" inputmode="numeric" id="el-count" min="1" value="${l.count || 1}"></label>
      <label class="field"><span>쪽수 (비우면 책 쪽수×횟수)</span><input type="number" inputmode="numeric" id="el-pages" value="${l.pages ?? ''}" placeholder="${b && b.pages ? b.pages * (l.count || 1) : ''}"></label>
      <label class="field"><span>반응</span><select id="el-rate"><option value="">-</option>${RATINGS.map(r => `<option value="${r.v}" ${+l.rating === r.v ? 'selected' : ''}>${r.icon} ${r.name}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>메모</span><input id="el-memo" value="${esc(l.memo || '')}"></label>
  </div>
  <div class="m-foot"><button class="btn danger ghost" data-act="delLog" data-id="${l.id}">삭제</button><span class="sp"></span><button class="btn ghost" data-act="closeModal">취소</button><button class="btn primary" data-act="saveLog" data-id="${l.id}">저장</button></div>`);
};
ACT.saveLog = el => {
  const l = Store.get('logs', el.dataset.id);
  const v = id => document.getElementById(id)?.value;
  Store.upsert('logs', { ...l, date: v('el-date') || l.date, area: v('el-area'), title: v('el-title') ?? l.title, minutes: +v('el-min') || 0, count: Math.max(1, +v('el-count') || 1), pages: v('el-pages') === '' ? null : +v('el-pages'), rating: v('el-rate'), memo: v('el-memo') });
  Modal.close(); render(); toast('수정했어요');
};
ACT.delLog = async el => {
  Store.remove('logs', el.dataset.id);
  Modal.close(); render(); toast('삭제했어요');
};

/* ---------- 책/영상 찾기 ---------- */
let PB = { q: '', online: [], loading: false };
ACT.pickBook = () => {
  PB = { q: '', online: [], loading: false };
  Modal.open(pickHtml(), { cls: 'pick-modal' });
  setTimeout(() => document.getElementById('pb-q')?.focus(), 80);
};
function pickKind() { return R ? (R.area === 'listen' ? 'video' : R.area === 'koread' ? 'ko' : 'en') : 'en'; }
function pickHtml() {
  const kind = pickKind();
  const q = PB.q.trim().toLowerCase();
  const local = Store.all('books').filter(b => (kind === 'video' ? b.kind === 'video' : b.kind !== 'video'))
    .filter(b => !q || (b.title || '').toLowerCase().includes(q) || (b.series || '').toLowerCase().includes(q) || (b.author || '').toLowerCase().includes(q) || (b.isbn || '').includes(q))
    .sort((a, b) => (b.kind === kind) - (a.kind === kind) || b.updatedAt - a.updatedAt).slice(0, 40);
  return `${modalHead(kind === 'video' ? '📺 영상 찾기' : '🔍 책 찾기')}
  <div class="m-body">
    <div class="search-row"><input id="pb-q" placeholder="${kind === 'video' ? '영상 제목 (예: Peppa Pig)' : '제목·시리즈·저자·ISBN'}" value="${esc(PB.q)}" data-inp="pbQ" enterkeyhint="search">
      ${kind !== 'video' ? `<button class="btn" data-act="pbOnline">온라인 검색</button>` : ''}</div>
    <h4>우리집 ${kind === 'video' ? '영상 목록' : '책장'} <small class="muted">${local.length}</small></h4>
    <div class="pick-list" id="pb-local">${local.map(b => `<button class="pick-row" data-act="pbPick" data-id="${b.id}">${coverHtml(b, 'sm')}<span><b>${esc(b.title)}</b><small>${esc([b.series, b.author, b.kind === 'video' ? b.platform : ''].filter(Boolean).join(' · '))}</small></span>${levelChip(b)}</button>`).join('') || '<p class="muted">찾는 항목이 없어요</p>'}</div>
    ${PB.loading ? '<p class="muted">온라인에서 찾는 중…</p>' : ''}
    ${PB.online.length ? `<h4>온라인 검색 결과</h4><div class="pick-list">${PB.online.map((b, i) => `<button class="pick-row" data-act="pbPickOnline" data-i="${i}">${b.cover ? `<img class="cover sm" src="${esc(b.cover)}">` : coverHtml(null, 'sm')}<span><b>${esc(b.title)}</b><small>${esc([b.author, b.publisher, b.year, b.pages ? b.pages + '쪽' : ''].filter(Boolean).join(' · '))}</small></span><small class="muted">${b.source}</small></button>`).join('')}</div>` : ''}
    <button class="btn block" data-act="pbNew">＋ ${kind === 'video' ? '새 영상' : '새 책'} 직접 입력${PB.q ? ` "${esc(PB.q)}"` : ''}</button>
  </div>`;
}
INP.pbQ = el => {
  PB.q = el.value;
  clearTimeout(INP._pb);
  INP._pb = setTimeout(() => {
    const pos = el.selectionStart;
    Modal.set(pickHtml());
    const n = document.getElementById('pb-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {}
  }, 200);
};
ACT.pbOnline = async () => {
  if (!PB.q.trim()) return toast('검색어를 입력해 주세요');
  PB.loading = true; Modal.set(pickHtml());
  try { PB.online = await Lookup.byTitle(PB.q.trim()); } catch (e) { PB.online = []; }
  PB.loading = false; Modal.set(pickHtml());
  if (!PB.online.length) toast(Sync.enabled() ? '검색 결과가 없어요. 제목을 짧게 바꿔 보거나 직접 입력해 주세요' : '온라인 검색은 동기화 연결 후 잘 돼요. 설정 › 동기화를 확인해 주세요', 3500);
};
ACT.pbPick = el => { const b = bookById(el.dataset.id); Modal.close(); if (R) { addItem(b); rerenderAddAnywhere(); } };
ACT.pbPickOnline = async el => {
  const o = { ...PB.online[+el.dataset.i] };
  if (o.itemId && (!o.isbn || !o.pages)) {
    toast('책 정보 불러오는 중…');
    const d = await Lookup.aladinDetail(o.itemId);
    if (d) { if (d.isbn && !o.isbn) o.isbn = d.isbn; if (d.pages && !o.pages) o.pages = d.pages; }
  }
  const ex = o.isbn && Store.all('books').find(b => b.isbn === o.isbn);
  if (ex) { Modal.close(); addItem(ex); rerenderAddAnywhere(); return; }
  editBook({ ...o, kind: o.isbn ? (ISBN.isKorean(o.isbn) ? 'ko' : 'en') : pickKind(), own: 'own' }, b => { Modal.close(); if (R) { addItem(b); rerenderAddAnywhere(); } });
};
ACT.pbNew = () => {
  const kind = pickKind();
  editBook({ kind, title: PB.q.trim(), own: kind === 'video' ? 'none' : 'own' }, b => { Modal.close(); if (R) { addItem(b); rerenderAddAnywhere(); } });
};

/* ---------- 책 편집 ---------- */
let EB = null;
function editBook(b, onSave, onCancel) {
  const st = { b: { kind: 'en', own: 'own', ...b }, onSave, onCancel, saved: false };
  EB = st;
  Modal.open(bookFormHtml(), { cls: 'book-form', onClose: () => { if (!st.saved && st.onCancel) st.onCancel(); } });
}
function bookFormHtml() {
  const b = EB.b; const isV = b.kind === 'video';
  const cats = b.kind === 'ko' ? KO_CATS : EN_CATS;
  return `${modalHead(b.id ? '정보 수정' : (isV ? '새 영상' : '새 책 등록'))}
  <div class="m-body">
    <div class="seg">${[['en', '📗 영어책'], ['ko', '📘 한글책'], ['video', '📺 영상']].map(([k, n]) => `<button class="${b.kind === k ? 'on' : ''}" data-act="ebKind" data-k="${k}">${n}</button>`).join('')}</div>
    <div class="bf-top">${coverHtml(b, 'md')}<div class="grow">
      <label class="field"><span>제목 *</span><input id="bf-title" value="${esc(b.title || '')}"></label>
      ${isV ? '' : `<div class="isbn-row"><label class="field grow"><span>ISBN</span><input id="bf-isbn" inputmode="numeric" value="${esc(b.isbn || '')}"></label><button class="btn sm" data-act="ebLookup">정보 채우기</button></div>`}
    </div></div>
    <div class="grid2">
      ${isV ? `
        <label class="field"><span>영상 단계 (JD)</span><select id="bf-jd"><option value="">미정</option>${JD_LEVELS.map(j => `<option ${b.jd === j ? 'selected' : ''}>${j}</option>`).join('')}</select></label>
        <label class="field"><span>플랫폼</span><select id="bf-platform"><option value="">-</option>${VIDEO_PLATFORMS.map(p => `<option ${b.platform === p ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
        <label class="field"><span>시리즈/시즌</span><input id="bf-series" value="${esc(b.series || '')}"></label>
      ` : `
        <label class="field"><span>저자</span><input id="bf-author" value="${esc(b.author || '')}"></label>
        <label class="field"><span>출판사</span><input id="bf-publisher" value="${esc(b.publisher || '')}"></label>
        <label class="field"><span>쪽수</span><input type="number" inputmode="numeric" id="bf-pages" value="${esc(b.pages || '')}"></label>
        ${b.kind === 'en' ? `
        <label class="field"><span>J단계</span><select id="bf-j"><option value="">미정</option>${J_LEVELS.map(j => `<option value="${j}" ${b.j === j ? 'selected' : ''}>${j} · ${J_DESC[j]}</option>`).join('')}</select></label>
        <label class="field"><span>AR 지수 <small class="muted">입력하면 J단계 추정</small></span><input id="bf-ar" inputmode="decimal" value="${esc(b.ar || '')}" data-inp="ebAr"></label>
        <label class="field"><span>Lexile</span><input id="bf-lexile" value="${esc(b.lexile || '')}" placeholder="예) 520L"></label>
        <label class="field"><span>음원</span><select id="bf-audio"><option value="">-</option><option value="1" ${b.audio ? 'selected' : ''}>있음 (집중듣기 가능)</option></select></label>
        ` : `<label class="field"><span>한글책 단계 (JK)</span><select id="bf-j"><option value="">미정</option>${JK_LEVELS.map(j => `<option ${b.j === j ? 'selected' : ''}>${j}</option>`).join('')}</select></label>
        <label class="field"><span>권장 학년</span><input id="bf-grade" value="${esc(b.grade || '')}" placeholder="예) 초1~2"></label>`}
        <label class="field"><span>분류</span><select id="bf-cat"><option value="">-</option>${cats.map(c => `<option ${b.cat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="field"><span>시리즈</span><input id="bf-series" value="${esc(b.series || '')}" placeholder="예) Magic Tree House" list="series-list"></label>
        <label class="field"><span>시리즈 번호</span><input type="number" id="bf-seriesNo" value="${esc(b.seriesNo || '')}"></label>
      `}
      <label class="field"><span>보유 상태</span><select id="bf-own">${OWN_STATUS.map(o => `<option value="${o.id}" ${b.own === o.id ? 'selected' : ''}>${o.icon} ${o.name}</option>`).join('')}</select></label>
      <label class="field"><span>보관 위치/메모</span><input id="bf-loc" value="${esc(b.loc || '')}" placeholder="예) 거실 2칸"></label>
      <label class="field wide"><span>표지 이미지 주소</span><input id="bf-cover" value="${esc(b.cover || '')}"></label>
    </div>
    <datalist id="series-list">${[...new Set(Store.all('books').map(x => x.series).filter(Boolean))].map(s => `<option value="${esc(s)}">`).join('')}</datalist>
  </div>
  <div class="m-foot">${b.id ? `<button class="btn danger ghost" data-act="ebDelete">삭제</button><span class="sp"></span>` : ''}<button class="btn ghost" data-act="closeModal">취소</button><button class="btn primary" data-act="ebSave">저장</button></div>`;
}
function ebCollect() {
  const v = id => { const e = document.getElementById(id); return e ? e.value.trim() : undefined; };
  const b = EB.b;
  ['title', 'isbn', 'author', 'publisher', 'pages', 'j', 'jd', 'ar', 'lexile', 'cat', 'series', 'seriesNo', 'own', 'loc', 'cover', 'platform', 'grade'].forEach(k => { const x = v('bf-' + k); if (x !== undefined) b[k] = x; });
  const au = v('bf-audio'); if (au !== undefined) b.audio = au === '1';
  if (b.pages) b.pages = +b.pages || null;
  if (b.isbn) b.isbn = ISBN.to13(b.isbn);
}
ACT.ebKind = el => { ebCollect(); EB.b.kind = el.dataset.k; Modal.set(bookFormHtml()); };
INP.ebAr = el => { const j = arToJ(el.value); const s = document.getElementById('bf-j'); if (j && s && !s.dataset.touched) s.value = j; };
ACT.ebLookup = async () => {
  ebCollect();
  if (!EB.b.isbn) return toast('ISBN을 입력해 주세요');
  toast('찾는 중…');
  const info = await Lookup.byIsbn(EB.b.isbn).catch(() => null);
  if (!info) return toast('온라인에서 정보를 못 찾았어요. 직접 입력해 주세요');
  Object.keys(info).forEach(k => { if (info[k] && !EB.b[k]) EB.b[k] = info[k]; });
  Modal.set(bookFormHtml()); toast('정보를 채웠어요 (' + info.source + ')');
};
ACT.ebSave = () => {
  ebCollect();
  if (!EB.b.title) return toast('제목을 입력해 주세요');
  if (EB.b.isbn) {
    const dup = Store.all('books').find(x => x.isbn === EB.b.isbn && x.id !== EB.b.id);
    if (dup) { EB.saved = true; const cb0 = EB.onSave; toast('이미 책장에 있는 책이에요: ' + dup.title); Modal.close(); cb0 && cb0(dup); return; }
  }
  const saved = Store.upsert('books', EB.b);
  EB.saved = true;
  const cb = EB.onSave;
  Modal.close();
  if (cb) cb(saved); else render();
  toast('저장했어요');
};
ACT.ebDelete = async () => {
  const id = EB.b.id;
  const n = (idx().byBook[id] || []).length;
  Modal.close();
  if (!(await confirmBox(`"${esc(EB.b.title)}"을(를) 삭제할까요?${n ? `<br><small>이 책의 기록 ${n}건은 '제목만' 남고 유지돼요.</small>` : ''}`, '삭제', true))) return;
  (idx().byBook[id] || []).forEach(l => Store.upsert('logs', { ...l, bookId: null, title: EB.b.title }));
  Store.remove('books', id);
  Modal.closeAll(); render(); toast('삭제했어요');
};

/* ---------- 스캐너 ---------- */
let SC = null;
ACT.openScanner = el => openScanner(el.dataset.mode || 'add');
function openScanner(mode) {
  if (mode === 'add' && !findAddModal()) openAdd({ area: R && R.area || 'enread' });
  if (mode === 'add' && R && R.area === 'listen') { R.area = 'enread'; rerenderAddAnywhere(); }
  SC = { mode, session: [], busy: false, result: null, torch: false };
  Modal.open(scanHtml(), { cls: 'scan-modal', full: true, onClose: () => { Scanner.stop(); if (SC.mode === 'add') rerenderAddAnywhere(); else render(); } });
  startCam();
}
const SCAN_TITLE = { add: '📷 바코드로 기록 담기', shelf: '📷 우리집 책장 연속 등록', check: '🏪 서점모드 · 보유/읽음 확인' };
function scanHtml() {
  return `${modalHead(SCAN_TITLE[SC.mode])}
  <div class="scan-body">
    <div class="scan-view"><video id="sc-video" playsinline muted></video><div class="scan-frame"></div>
      <div class="scan-msg" id="sc-msg">책 뒤표지 바코드를 네모 안에 비춰주세요${/Windows|Macintosh/.test(navigator.userAgent) && !('ontouchstart' in window) ? '<br><small>노트북 카메라는 초점이 잘 안 맞아요. 바코드를 15~20cm 거리에서 밝게 비추거나, 아래에 ISBN 13자리를 입력하세요</small>' : ''}</div></div>
    <div class="scan-tools">
      <div class="isbn-row"><input id="sc-isbn" inputmode="numeric" placeholder="ISBN 직접 입력 (13자리)" enterkeyhint="go" data-key="scIsbn"><button class="btn" data-act="scManual">확인</button></div>
      <div class="row-btns"><label class="btn sm">🖼️ 사진으로 인식<input type="file" accept="image/*" capture="environment" hidden data-chg="scFile"></label>
      <button class="btn sm" data-act="scTorch">🔦 플래시</button>
      ${SC.mode === 'add' ? '<button class="btn sm" data-act="scSearch">🔍 제목으로 찾기</button>' : ''}</div>
    </div>
    <div id="sc-result">${scResultHtml()}</div>
    <div class="scan-session">${SC.session.length ? `<h4>이번에 ${SC.mode === 'check' ? '확인한' : '담은'} 책 ${SC.session.length}권</h4>` + SC.session.slice().reverse().map(s => `<div class="ss-row">${coverHtml(s.b, 'xs')}<span>${esc(s.b.title)}</span><small>${esc(s.note || '')}</small></div>`).join('') : ''}</div>
  </div>
  <div class="m-foot"><span class="muted small">${SC.mode === 'add' ? '여러 권을 연속으로 찍은 뒤 완료를 누르세요' : SC.mode === 'shelf' ? '찍는 대로 책장에 등록돼요' : '찍으면 바로 결과가 보여요'}</span><button class="btn primary" data-act="closeModal">완료</button></div>`;
}
function scResultHtml() {
  const r = SC.result;
  if (!r) return '';
  if (r.loading) return `<div class="sc-card loading">🔎 ${esc(r.isbn)} 찾는 중…</div>`;
  if (SC.mode !== 'check') return '';
  const b = r.book;
  if (!b) {
    const o = r.online;
    return `<div class="sc-card none"><div class="sc-big">🆕 우리집에 없는 책</div>
      ${o ? `<div class="it-row">${o.cover ? `<img class="cover sm" src="${esc(o.cover)}">` : coverHtml(null, 'sm')}<div><b>${esc(o.title)}</b><br><small>${esc([o.author, o.publisher, o.pages ? o.pages + '쪽' : ''].filter(Boolean).join(' · '))}</small></div></div>` : `<p class="muted">ISBN ${esc(r.isbn)} · 온라인 정보 없음</p>`}
      <div class="row-btns"><button class="btn sm primary" data-act="scSaveAs" data-own="own">🏠 샀어요 → 책장 추가</button><button class="btn sm" data-act="scSaveAs" data-own="wish">⭐ 위시리스트</button><button class="btn sm" data-act="scSaveAs" data-own="library">🏛️ 도서관 대출</button></div></div>`;
  }
  const st = bookStats(b.id);
  const kids = children();
  return `<div class="sc-card ${b.own === 'own' ? 'have' : ''}"><div class="sc-big">${b.own === 'own' ? '🏠 이미 우리집에 있어요!' : `${OWN[b.own]?.icon || ''} 등록된 책 (${OWN[b.own]?.name || ''})`}</div>
    <div class="it-row">${coverHtml(b, 'sm')}<div><b>${esc(b.title)}</b> ${levelChip(b)}<br><small class="muted">${esc([b.series, b.loc].filter(Boolean).join(' · '))}</small></div></div>
    <div class="sc-kids">${kids.map(k => { const s = st[k.id]; return `<div>${childDot(k)} <b>${esc(k.name)}</b> ${s ? `읽기 ${s.enread + s.koread}회 · 집듣 ${s.focus}회 <small class="muted">(최근 ${fmtDate(s.last, { week: false })})</small>` : '<span class="muted">아직 안 읽음</span>'}</div>`; }).join('')}</div>
    <button class="btn sm" data-act="openBook" data-id="${b.id}">자세히</button></div>`;
}
async function startCam() {
  const v = document.getElementById('sc-video');
  const msg = document.getElementById('sc-msg');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = '이 브라우저는 카메라를 쓸 수 없어요. 사진 인식 또는 ISBN 입력을 이용하세요 (https 주소 필요)'; return; }
  try { await Scanner.start(v, code => onScan(code)); }
  catch (e) { msg.textContent = '카메라를 열 수 없어요: ' + (e.name === 'NotAllowedError' ? '카메라 권한을 허용해 주세요' : e.message) + ' · 아래 사진 인식/ISBN 입력을 이용하세요'; }
}
const normTitle = t => String(t || '').toLowerCase().replace(/^\[[^\]]*\]\s*/, '').replace(/[^0-9a-z가-힣]/g, '');
/* 잠수네에서 옮겨온 책은 ISBN이 없어서, 바코드 조회 결과 제목으로 기존 책을 찾아 ISBN을 붙여줌 */
function matchByTitle(info, kind) {
  if (!info || !info.title) return null;
  const n = normTitle(info.title), n2 = normTitle(String(info.title).split(':')[0]);
  if (n.length < 3) return null;
  const pool = Store.all('books').filter(b => !b.isbn && (b.kind === kind || (kind !== 'video' && b.kind !== 'video')));
  return pool.find(b => normTitle(b.title) === n) || pool.find(b => n2.length >= 4 && normTitle(b.title) === n2) || null;
}
function scSet() {
  const m = Modal.stack.find(x => x.opts.cls === 'scan-modal'); if (!m) return;
  m.el.querySelector('#sc-result').innerHTML = scResultHtml();
  m.el.querySelector('.scan-session').innerHTML = SC.session.length ? `<h4>이번에 ${SC.mode === 'check' ? '확인한' : '담은'} 책 ${SC.session.length}권</h4>` + SC.session.slice().reverse().map(s => `<div class="ss-row">${coverHtml(s.b, 'xs')}<span>${esc(s.b.title)}</span><small>${esc(s.note || '')}</small></div>`).join('') : '';
}
async function onScan(code) {
  if (SC.busy) return;
  const isbn = ISBN.to13(code);
  const msg = document.getElementById('sc-msg');
  if (!/^\d{13}$/.test(isbn) && !/^\d{8}$/.test(code)) { if (msg) msg.textContent = '책 바코드가 아니에요: ' + code; return; }
  SC.busy = true;
  try {
    let b = Store.all('books').find(x => x.isbn === isbn);
    if (SC.mode === 'check') {
      SC.result = { isbn, loading: !b }; scSet();
      let online = null;
      if (!b) {
        online = await Lookup.byIsbn(isbn).catch(() => null);
        const m = matchByTitle(online, ISBN.isKorean(isbn) ? 'ko' : 'en');
        if (m) b = Store.upsert('books', { ...m, isbn, cover: m.cover || (online && online.cover) || '' });
      }
      SC.result = { isbn, book: b, online };
      SC.session.push({ b: b || { title: online ? online.title : isbn }, note: b ? (b.own === 'own' ? '보유' : OWN[b.own]?.name) : '없음' });
      scSet();
      return;
    }
    if (!b) {
      SC.result = { isbn, loading: true }; scSet();
      const info = await Lookup.byIsbn(isbn).catch(() => null);
      SC.result = null; scSet();
      const m = matchByTitle(info, ISBN.isKorean(isbn) ? 'ko' : 'en');
      if (m) {
        b = Store.upsert('books', { ...m, isbn, cover: m.cover || info.cover || '', pages: m.pages || info.pages || null });
      } else if (info && info.title) {
        b = Store.upsert('books', { ...info, kind: ISBN.isKorean(isbn) ? 'ko' : 'en', own: 'own', j: '', cat: '' });
      } else {
        // 정보가 없으면 직접 입력
        Scanner.stop();
        toast('온라인에 정보가 없어요. 제목을 직접 입력해 주세요');
        b = await new Promise(res => editBook({ isbn, kind: ISBN.isKorean(isbn) ? 'ko' : 'en', own: 'own' }, saved => res(saved), () => res(null)));
        if (Modal.stack.some(x => x.opts.cls === 'scan-modal')) startCam();
        if (!b) return;
      }
    } else if (SC.mode === 'shelf' && b.own !== 'own') {
      b = Store.upsert('books', { ...b, own: 'own' });
    }
    if (SC.mode === 'add') {
      if (R.area === 'koread' && b.kind === 'en') R.area = 'enread';
      if (['enread', 'focus'].includes(R.area) && b.kind === 'ko') R.area = 'koread';
      const it = addItem(b);
      const st = bookStats(b.id)[R.childIds[0]];
      SC.session.push({ b, note: (it.count > 1 ? `×${it.count} ` : '') + (st ? `지난 기록 ${st.total}회` : '첫 기록') + (b.j ? ' · ' + b.j : '') });
    } else {
      SC.session.push({ b, note: b.j || b.cat || '등록됨' });
    }
    if (msg) msg.textContent = '✓ ' + b.title;
    scSet();
  } finally { SC.busy = false; }
}
ACT.scManual = () => { const v = document.getElementById('sc-isbn').value; if (v) { onScan(ISBN.clean(v)); document.getElementById('sc-isbn').value = ''; } };
CHG.scFile = async el => {
  const f = el.files[0]; if (!f) return;
  toast('사진에서 바코드 찾는 중…');
  const code = await Scanner.fromFile(f).catch(() => null);
  el.value = '';
  if (code) onScan(code); else toast('바코드를 못 찾았어요. 바코드가 크고 선명하게 나오도록 찍어주세요');
};
ACT.scTorch = () => { SC.torch = !SC.torch; Scanner.torch(SC.torch); };
ACT.scSearch = () => { Modal.close(); ACT.pickBook(); };
ACT.scSaveAs = el => {
  const r = SC.result; const o = r.online || {};
  const b = Store.upsert('books', { ...o, isbn: r.isbn, title: o.title || ('ISBN ' + r.isbn), kind: ISBN.isKorean(r.isbn) ? 'ko' : 'en', own: el.dataset.own });
  SC.result = { isbn: r.isbn, book: b }; scSet(); toast('저장했어요 · ' + OWN[el.dataset.own].name);
};

/* ---------- 이벤트 위임 ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el, e); });
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el, e); if (e.target.id === 'bf-j') e.target.dataset.touched = '1'; });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.dataset.key === 'scIsbn') ACT.scManual();
  if (e.key === 'Enter' && e.target.id === 'pb-q') ACT.pbOnline();
  if (e.key === 'Escape' && Modal.stack.length) Modal.close();
});
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.some(x => x.id === v) && v !== UI.view) { UI.view = v; render(); } });
window.addEventListener('sync-status', e => { renderTop(); if (e.detail && e.detail.changed && !Modal.stack.length) render(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Sync.enabled() && Store.local.autoSync) Sync.run(); });
window.addEventListener('online', () => Sync.enabled() && Sync.run());

/* ---------- 시작 ---------- */
async function boot() {
  await Store.load();
  const v = location.hash.slice(1);
  if (VIEWS.some(x => x.id === v)) UI.view = v;
  UI.stats.child = '';
  if (window.PENDING_SYNC) {
    const o = window.PENDING_SYNC; window.PENDING_SYNC = null;
    Store.local.syncUrl = o.u; Store.local.syncToken = o.t || ''; Store.local.autoSync = true; Store.local.srvSince = 0; Store.local.lastPush = 0;
    await Store.saveLocal();
    history.replaceState(null, '', location.pathname + '#home'); UI.view = 'home';
    render();
    toast('동기화 연결 완료! 데이터를 가져오는 중…', 3000);
    await Sync.run(true);
    render();
  } else {
    render();
    if (Sync.enabled() && Store.local.autoSync) Sync.run();
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));
