/* 아인이네 책벌레 - 책장, 통계, 레벨, 포트폴리오, 설정 */
'use strict';

/* =========================================================
   📚 책장
   ========================================================= */
function viewLibrary() {
  const c = curChild(); const L = UI.lib;
  const all = Store.all('books');
  const q = L.q.trim().toLowerCase();
  const statsCache = {};
  const st = b => statsCache[b.id] ||= bookStats(b.id);
  let list = all.filter(b =>
    (L.kind === 'all' || b.kind === L.kind) &&
    (L.own === 'all' || b.own === L.own) &&
    (L.level === 'all' || (L.level === 'none' ? !(b.j || b.jd) : (b.j === L.level || b.jd === L.level))) &&
    (L.cat === 'all' || b.cat === L.cat) &&
    (!q || [b.title, b.series, b.author, b.isbn, b.publisher, b.loc].some(x => (x || '').toLowerCase().includes(q))));
  if (L.read !== 'all') list = list.filter(b => { const s = st(b)[c.id]; const read = s && (s.total + s.listen) > 0; return L.read === 'read' ? read : !read; });
  const sorters = {
    recent: (a, b) => ((st(b)[c.id] || {}).last || '').localeCompare((st(a)[c.id] || {}).last || '') || b.updatedAt - a.updatedAt,
    added: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    most: (a, b) => (((st(b)[c.id] || {}).total || 0) + ((st(b)[c.id] || {}).listen || 0)) - (((st(a)[c.id] || {}).total || 0) + ((st(a)[c.id] || {}).listen || 0)),
    title: (a, b) => (a.title || '').localeCompare(b.title || '', 'ko'),
    level: (a, b) => jNum(a.j || a.jd) - jNum(b.j || b.jd) || (a.title || '').localeCompare(b.title || ''),
    series: (a, b) => (a.series || '~').localeCompare(b.series || '~') || (+a.seriesNo || 0) - (+b.seriesNo || 0),
  };
  list.sort(sorters[L.sort] || sorters.recent);
  const kids = children();
  const owned = all.filter(b => b.own === 'own' && b.kind !== 'video').length;
  const readSet = all.filter(b => { const s = st(b)[c.id]; return s && s.total > 0; }).length;
  const levels = [...J_LEVELS, ...JK_LEVELS, ...JD_LEVELS];
  const cats = [...new Set(all.map(b => b.cat).filter(Boolean))].sort();

  let body;
  if (L.series && !q) {
    const groups = {};
    list.forEach(b => (groups[b.series || '(시리즈 없음)'] ||= []).push(b));
    body = Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([s, bs]) => {
      const read = bs.filter(b => (st(b)[c.id] || {}).total > 0).length;
      return `<details class="series card"><summary><b>${esc(s)}</b> <span class="muted">${bs.length}권 · ${esc(c.name)} ${read}권 읽음</span><span class="pbar"><i style="width:${bs.length ? read / bs.length * 100 : 0}%"></i></span></summary>
        <div class="book-grid">${bs.map(b => bookCard(b, st(b), kids)).join('')}</div></details>`;
    }).join('');
  } else {
    body = `<div class="book-grid">${list.slice(0, L.limit).map(b => bookCard(b, st(b), kids)).join('')}</div>
      ${list.length > L.limit ? `<button class="btn block" data-act="libMore">더 보기 (${list.length - L.limit}권 남음)</button>` : ''}`;
  }
  const sel = (id, opts, val) => `<select data-chg="libF" data-k="${id}">${opts.map(([v, n]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  return `
  <section class="card lib-head">
    <div class="lib-kpi"><div><b>${owned}</b><small>우리집 책</small></div><div><b>${all.filter(b => b.kind === 'video').length}</b><small>영상</small></div><div><b>${readSet}</b><small>${esc(c.name)} 읽은 책</small></div><div><b>${all.filter(b => b.own === 'wish').length}</b><small>위시리스트</small></div></div>
    <div class="lib-actions">
      <button class="btn primary" data-act="openScanner" data-mode="shelf">📷 책장 연속 등록</button>
      <button class="btn" data-act="newBook">＋ 직접 추가</button>
      <button class="btn" data-act="openScanner" data-mode="check">🏪 서점모드</button>
    </div>
    <input class="lib-q" placeholder="🔍 제목·시리즈·저자·ISBN·위치 검색" value="${esc(L.q)}" data-inp="libQ">
    <div class="filters">
      ${sel('kind', [['all', '전체 종류'], ['en', '📗 영어책'], ['ko', '📘 한글책'], ['video', '📺 영상']], L.kind)}
      ${sel('own', [['all', '보유 전체'], ...OWN_STATUS.map(o => [o.id, o.icon + ' ' + o.name])], L.own)}
      ${sel('read', [['all', `${c.name} 전체`], ['read', '읽은 책'], ['unread', '안 읽은 책']], L.read)}
      ${sel('level', [['all', '단계 전체'], ['none', '단계 미정'], ...levels.map(l => [l, l])], L.level)}
      ${sel('cat', [['all', '분류 전체'], ...cats.map(x => [x, x])], L.cat)}
      ${sel('sort', [['recent', '최근 읽은 순'], ['most', '많이 읽은 순'], ['added', '등록 순'], ['title', '제목 순'], ['level', '단계 순'], ['series', '시리즈 순']], L.sort)}
      <label class="chk"><input type="checkbox" ${L.series ? 'checked' : ''} data-chg="libSeries"> 시리즈로 묶기</label>
    </div>
    <p class="muted small">${list.length}개 · 카드의 숫자는 아이별 읽은 횟수(집듣+읽기)예요. ${kids.map(k => childDot(k) + esc(k.name)).join(' ')}</p>
  </section>
  ${body || '<div class="empty card">책이 없어요. 바코드로 책장을 채워보세요!</div>'}`;
}
function bookCard(b, st, kids) {
  const reads = kids.map(k => { const s = st[k.id]; const n = s ? (b.kind === 'video' ? s.listen : s.total) : 0; return n ? `<span class="rc" style="background:${k.color}" title="${esc(k.name)} ${n}회">${n}</span>` : ''; }).join('');
  return `<button class="bcard" data-act="openBook" data-id="${b.id}">
    ${coverHtml(b, 'lg')}
    <span class="bc-badges">${b.kind === 'video' ? '' : `<span class="own" title="${OWN[b.own]?.name || ''}">${OWN[b.own]?.icon || ''}</span>`}${levelChip(b)}</span>
    ${reads ? `<span class="bc-reads">${reads}</span>` : ''}
    <span class="bc-t">${esc(b.title)}</span>
    <small class="bc-s">${esc(b.series ? b.series + (b.seriesNo ? ' #' + b.seriesNo : '') : (b.author || b.platform || ''))}</small>
  </button>`;
}
INP.libQ = el => { UI.lib.q = el.value; clearTimeout(INP._lq); INP._lq = setTimeout(() => { const p = el.selectionStart; render(); const n = document.querySelector('.lib-q'); n.focus(); try { n.setSelectionRange(p, p); } catch (_) {} }, 250); };
CHG.libF = el => { UI.lib[el.dataset.k] = el.value; UI.lib.limit = 60; render(); };
CHG.libSeries = el => { UI.lib.series = el.checked; render(); };
ACT.libMore = () => { UI.lib.limit += 120; render(); };
ACT.newBook = () => editBook({ kind: 'en', own: 'own' });

/* 책 상세 */
ACT.openBook = el => openBook(el.dataset.id);
function openBook(id) {
  const b = bookById(id); if (!b) return;
  const st = bookStats(b.id);
  const kids = children();
  const logs = (idx().byBook[b.id] || []).slice().sort((x, y) => y.date.localeCompare(x.date));
  const y = todayStr().slice(0, 4);
  const html = `${modalHead(b.kind === 'video' ? '📺 영상 정보' : '📖 책 정보')}
  <div class="m-body">
    <div class="bd-top">${coverHtml(b, 'xl')}<div>
      <h2>${esc(b.title)}</h2>
      <p class="muted">${esc([b.author, b.publisher, b.platform].filter(Boolean).join(' · '))}</p>
      <div class="tags">${levelChip(b)}${b.ar ? `<span class="tag">AR ${esc(b.ar)}</span>` : ''}${b.lexile ? `<span class="tag">${esc(b.lexile)}</span>` : ''}${b.cat ? `<span class="tag">${esc(b.cat)}</span>` : ''}${b.pages ? `<span class="tag">${b.pages}쪽</span>` : ''}${b.audio ? '<span class="tag">🎧 음원</span>' : ''}<span class="tag">${OWN[b.own]?.icon} ${OWN[b.own]?.name}</span>${b.loc ? `<span class="tag">📍${esc(b.loc)}</span>` : ''}</div>
      ${b.series ? `<p class="small">시리즈: <b>${esc(b.series)}</b>${b.seriesNo ? ' #' + b.seriesNo : ''}</p>` : ''}
      ${b.isbn ? `<p class="small muted">ISBN ${esc(b.isbn)}</p>` : ''}
      <div class="row-btns"><button class="btn sm primary" data-act="bookRecord" data-id="${b.id}">＋ 오늘 기록</button><button class="btn sm" data-act="bookEdit" data-id="${b.id}">✏️ 정보 수정</button></div>
    </div></div>
    <div class="bd-kids">${kids.map(k => { const s = st[k.id]; return `<div class="bd-kid" style="--kc:${k.color}">
      <h4>${esc(k.emoji || '')} ${esc(k.name)}</h4>
      ${s ? `<div class="bd-nums">${b.kind === 'video' ? `<span><b>${s.listen}</b>회 시청</span><span><b>${fmtMin(s.minutes)}</b></span>` : `<span><b>${s.focus}</b>집듣</span><span><b>${s.enread + s.koread}</b>읽기</span><span><b>${s.years[y] || 0}</b>올해</span>`}</div>
        <small class="muted">처음 ${fmtDate(s.first, { year: true, week: false })} · 최근 ${fmtDate(s.last, { year: true, week: false })}</small>
        ${(s.years[y] || 0) >= (Store.db.shared.repeatWarn || 15) ? '<p class="warn small">🔁 올해 충분히 반복했어요. 잠시 쉬게 해주세요</p>' : ''}`
        : '<p class="muted">아직 기록 없음</p>'}</div>`; }).join('')}</div>
    <h4>기록 타임라인 <small class="muted">${logs.length}건</small></h4>
    <div class="timeline">${logs.slice(0, 80).map(l => { const k = childById(l.childId); return `<button class="tl-row" data-act="editLog" data-id="${l.id}"><span class="tl-d">${l.date}</span>${k ? childDot(k) : ''}<span style="color:${AREA[l.area].color}">${AREA[l.area].icon} ${AREA[l.area].name}</span><span>${l.count > 1 ? '×' + l.count : ''} ${l.minutes ? fmtMin(l.minutes) : ''} ${ratingIcon(l.rating)}</span></button>`; }).join('') || '<p class="muted">기록이 없어요</p>'}</div>
  </div>`;
  Modal.open(html, { cls: 'book-detail' });
}
ACT.bookEdit = el => { const b = bookById(el.dataset.id); Modal.close(); editBook({ ...b }, () => { render(); openBook(b.id); }); };
ACT.bookRecord = el => {
  const b = bookById(el.dataset.id);
  Modal.closeAll();
  ACT.quickAdd({ dataset: { id: b.id } });
};

/* =========================================================
   📊 통계
   ========================================================= */
function periodRange(p) {
  const t = todayStr(), d = new Date();
  const y = d.getFullYear(), m = d.getMonth();
  switch (p) {
    case 'week': { const s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [ymd(s), t, '이번 주']; }
    case 'month': return [ymd(new Date(y, m, 1)), t, '이번 달'];
    case 'lastmonth': return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0)), '지난 달'];
    case '3m': return [addDays(t, -89), t, '최근 3개월'];
    case 'year': return [`${y}-01-01`, t, `${y}년`];
    case '12m': return [ymd(new Date(y, m - 11, 1)), t, '최근 12개월'];
    case 'custom': return [UI.stats.from || addDays(t, -30), UI.stats.to || t, '기간 지정'];
    default: { const all = Store.all('logs').map(l => l.date).sort(); return [all[0] || t, t, '전체']; }
  }
}
function viewStats() {
  const kids = children();
  const c = curChild();
  const [from, to, label] = periodRange(UI.stats.period);
  const logs = logsRange(c.id, from, to);
  const sums = sumByArea(logs);
  const days = Math.max(1, daysBetween(from, to) + 1);
  const recDays = new Set(logs.map(l => l.date)).size;
  const en = EN_AREAS.reduce((s, a) => s + sums[a], 0);
  const total = Object.values(sums).reduce((a, b) => a + b, 0);
  const cnt = a => logs.filter(l => l.area === a).reduce((s, l) => s + (+l.count || 1) * (l.bookId || a !== 'listen' ? 1 : 0), 0);
  const pages = logs.reduce((s, l) => s + logPages(l), 0);
  const uniq = new Set(logs.filter(l => l.bookId && READ_AREAS.includes(l.area)).map(l => l.bookId));
  // 이 기간에 처음 읽은 책
  const firstEver = {};
  logsRange(c.id).forEach(l => { if (l.bookId && READ_AREAS.includes(l.area) && (!firstEver[l.bookId] || l.date < firstEver[l.bookId])) firstEver[l.bookId] = l.date; });
  const newBooks = [...uniq].filter(id => firstEver[id] >= from).length;

  // 추이 차트
  const monthly = days > 62;
  const rows = [];
  if (monthly) {
    const s = parseYmd(from); s.setDate(1);
    for (let d = new Date(s); ymd(d) <= to; d.setMonth(d.getMonth() + 1)) {
      const key = ymd(d).slice(0, 7);
      const ls = logs.filter(l => l.date.startsWith(key));
      const sv = sumByArea(ls); Object.keys(sv).forEach(k => sv[k] = sv[k] / 60);
      rows.push({ label: `${d.getMonth() + 1}월`, values: sv });
    }
  } else {
    for (let d = from; d <= to; d = addDays(d, 1)) rows.push({ label: String(parseYmd(d).getDate()), values: sumByArea(dayLogs(c.id, d)) });
  }
  const g = c.goals || defaultGoals();
  const goalDaily = Object.values(g).reduce((a, b) => a + (+b || 0), 0);
  const trend = Charts.stacked(rows, AREAS, { fmtY: v => monthly ? v + 'h' : v, fmtTip: v => fmtMin(monthly ? v * 60 : v), goal: monthly ? 0 : goalDaily, maxLabels: monthly ? 12 : 16 });

  // J단계 분포
  const jdist = area => { const o = {}; logs.filter(l => l.area === area && l.bookId).forEach(l => { const b = bookById(l.bookId); const j = b && (b.j || b.jd) || '미정'; o[j] = (o[j] || 0) + (+l.count || 1); }); return o; };
  const lv = latestLevel(c.id);
  const rec = lv ? recommendMix(lv.level) : null;
  const jBars = (area, levels) => {
    const d = jdist(area); const tot = Object.values(d).reduce((a, b) => a + b, 0);
    const items = [...levels, '미정'].filter(j => d[j] || (rec && area === 'enread' && rec[j])).map(j => ({ label: j, value: d[j] || 0, color: AREA[area].color, sub: tot ? Math.round((d[j] || 0) / tot * 100) + '%' : '', mark: rec && area === 'enread' && rec[j] ? rec[j] * tot : null }));
    return items.length ? Charts.hbars(items, { fmt: v => v + '권' }) : '<p class="muted">기록 없음</p>';
  };
  // 분류
  const catCount = {};
  logs.filter(l => l.bookId && READ_AREAS.includes(l.area)).forEach(l => { const b = bookById(l.bookId); const k = (b && b.cat) || '미분류'; catCount[k] = (catCount[k] || 0) + (+l.count || 1); });
  const palette = ['#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6', '#ec4899', '#84cc16', '#64748b', '#a855f7'];
  const catItems = Object.entries(catCount).sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({ label: k, value: v, color: palette[i % palette.length] }));
  // 반복 Top
  const rep = {};
  logs.filter(l => l.bookId && READ_AREAS.includes(l.area)).forEach(l => rep[l.bookId] = (rep[l.bookId] || 0) + (+l.count || 1));
  const top = Object.entries(rep).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const vids = {};
  logs.filter(l => l.area === 'listen').forEach(l => { const k = l.bookId || ('t:' + (l.title || '')); vids[k] = (vids[k] || 0) + (+l.minutes || 0); });
  const topV = Object.entries(vids).sort((a, b) => b[1] - a[1]).slice(0, 8);

  // 누적 마일스톤 (전체 기간)
  const allLogs = logsRange(c.id);
  const allEn = allLogs.filter(l => EN_AREAS.includes(l.area)).reduce((s, l) => s + (+l.minutes || 0), 0);
  const allEnBooks = allLogs.filter(l => l.area === 'enread').reduce((s, l) => s + (+l.count || 1), 0);
  const allFocus = allLogs.filter(l => l.area === 'focus').reduce((s, l) => s + (+l.count || 1), 0);
  const allKo = allLogs.filter(l => l.area === 'koread').reduce((s, l) => s + (+l.count || 1), 0);
  const heat = {};
  allLogs.forEach(l => heat[l.date] = (heat[l.date] || 0) + (+l.minutes || 0));
  const goalH = c.enGoalHours || 3000;
  const mile = (label, val, goal, unit, color) => `<div class="mile"><div class="mile-h"><b>${label}</b><span>${num(val)} / ${num(goal)}${unit}</span></div><div class="pbar big"><i style="width:${Math.min(100, val / goal * 100)}%;background:${color}"></i></div><small class="muted">${Math.round(val / goal * 1000) / 10}%</small></div>`;

  const periods = [['week', '이번 주'], ['month', '이번 달'], ['lastmonth', '지난 달'], ['3m', '3개월'], ['year', '올해'], ['12m', '12개월'], ['all', '전체'], ['custom', '기간 지정']];
  return `
  <section class="card">
    <div class="seg wrap">${periods.map(([k, n]) => `<button class="${UI.stats.period === k ? 'on' : ''}" data-act="statsP" data-p="${k}">${n}</button>`).join('')}</div>
    ${UI.stats.period === 'custom' ? `<div class="row2 mt"><input type="date" value="${from}" data-chg="statsFrom"><input type="date" value="${to}" data-chg="statsTo"></div>` : ''}
    <p class="muted small mt">${esc(c.name)} · ${label} (${from} ~ ${to}, ${days}일)</p>
    <div class="kpis">
      <div><b>${fmtHour(total)}</b><small>총 시간</small></div>
      <div><b>${fmtHour(en)}</b><small>영어 노출</small></div>
      <div><b>${fmtMin(en / days)}</b><small>하루 평균 영어</small></div>
      <div><b>${recDays}<small>/${days}</small></b><small>기록일</small></div>
      <div><b>${num(cnt('enread'))}</b><small>영어책 읽기(권)</small></div>
      <div><b>${num(cnt('focus'))}</b><small>집중듣기(권)</small></div>
      <div><b>${num(cnt('koread'))}</b><small>한글책(권)</small></div>
      <div><b>${num(pages)}</b><small>읽은 쪽수</small></div>
      <div><b>${newBooks}<small>/${uniq.size}</small></b><small>새 책 / 읽은 책 종류</small></div>
    </div>
  </section>
  <section class="card"><div class="card-h"><h3>⏱ 영역별 시간 추이 <small class="muted">${monthly ? '월별' : '일별(분)'}</small></h3></div>${trend}
    <div class="legend-row">${AREAS.map(a => `<span><i style="background:${a.color}"></i>${a.name} ${fmtHour(sums[a.id])}</span>`).join('')}</div></section>
  <div class="grid-2">
    <section class="card"><h3>📗 영어책 읽기 J단계 분포</h3>${jBars('enread', J_LEVELS)}
      ${rec ? `<p class="muted small">세로선 = ${esc(lv.level)} 기준 권장 비율 (현재 단계를 가장 많이, 한 단계 아래·위를 그다음으로)</p>` : '<p class="muted small">레벨 탭에서 현재 단계를 입력하면 권장 비율이 함께 보여요</p>'}</section>
    <section class="card"><h3>🎧 집중듣기 J단계 분포</h3>${jBars('focus', J_LEVELS)}<p class="muted small">집중듣기는 보통 읽기보다 1~2단계 높은 책으로 해요</p></section>
    <section class="card"><h3>📺 흘려듣기 JD단계 분포</h3>${(() => { const d = {}; logs.filter(l => l.area === 'listen').forEach(l => { const b = bookById(l.bookId); const j = b && b.jd || '미정'; d[j] = (d[j] || 0) + (+l.minutes || 0); }); const it = [...JD_LEVELS, '미정'].filter(j => d[j]).map(j => ({ label: j, value: d[j], color: AREA.listen.color })); return it.length ? Charts.hbars(it, { fmt: fmtMin }) : '<p class="muted">기록 없음</p>'; })()}</section>
    <section class="card"><h3>🗂 책 분류</h3>${Charts.donut(catItems, { centerSub: '권', fmt: v => v + '권' })}</section>
    <section class="card"><h3>🔁 많이 반복한 책 Top 10</h3>${top.length ? `<ol class="toplist">${top.map(([id, n]) => { const b = bookById(id); return `<li><button class="linklike" data-act="openBook" data-id="${id}">${esc(bookLabel(b))}</button> ${levelChip(b)} <b>${n}회</b></li>`; }).join('')}</ol>` : '<p class="muted">기록 없음</p>'}</section>
    <section class="card"><h3>📺 많이 본 영상</h3>${topV.length ? `<ol class="toplist">${topV.map(([k, m]) => { const b = k.startsWith('t:') ? null : bookById(k); return `<li>${esc(b ? b.title : k.slice(2) || '제목 없음')} ${levelChip(b)} <b>${fmtMin(m)}</b></li>`; }).join('')}</ol>` : '<p class="muted">기록 없음</p>'}</section>
  </div>
  <section class="card"><h3>🌱 1년 기록 잔디 <small class="muted">진할수록 오래 했어요</small></h3><div class="heat-wrap">${Charts.heatmap(heat, todayStr())}</div></section>
  <section class="card"><h3>🏔 누적 목표 (전체 기간)</h3>
    ${mile('영어 노출 시간', Math.round(allEn / 60), goalH, '시간', '#8b5cf6')}
    ${mile('쉬운 영어책 1000권 읽기', allEnBooks, Math.max(1000, Math.ceil(allEnBooks / 1000) * 1000), '권', '#10b981')}
    ${mile('집중듣기 누적', allFocus, Math.max(500, Math.ceil(allFocus / 500) * 500), '권', '#f59e0b')}
    ${mile('한글책 누적', allKo, Math.max(1000, Math.ceil(allKo / 1000) * 1000), '권', '#3b82f6')}
    <p class="muted small">잠수네 방식의 '하루 3시간 × 3년 ≈ 3,000시간'을 기본 목표로 잡았어요. 아이 설정에서 바꿀 수 있어요.</p>
    ${badgesHtml(c)}
  </section>
  ${kids.length > 1 ? siblingsHtml(kids, from, to) : ''}`;
}
ACT.statsP = el => { UI.stats.period = el.dataset.p; render(); };
CHG.statsFrom = el => { UI.stats.from = el.value; render(); };
CHG.statsTo = el => { UI.stats.to = el.value; render(); };
function siblingsHtml(kids, from, to) {
  return `<section class="card"><h3>👫 형제 비교 <small class="muted">같은 기간</small></h3><div class="table-wrap"><table class="tbl"><thead><tr><th></th>${AREAS.map(a => `<th>${a.icon} ${a.short}</th>`).join('')}<th>영어책</th><th>한글책</th><th>기록일</th></tr></thead><tbody>
    ${kids.map(k => { const ls = logsRange(k.id, from, to); const s = sumByArea(ls); return `<tr><td>${childDot(k)} ${esc(k.name)}</td>${AREAS.map(a => `<td>${fmtHour(s[a.id])}</td>`).join('')}<td>${ls.filter(l => l.area === 'enread').reduce((x, l) => x + (+l.count || 1), 0)}</td><td>${ls.filter(l => l.area === 'koread').reduce((x, l) => x + (+l.count || 1), 0)}</td><td>${new Set(ls.map(l => l.date)).size}</td></tr>`; }).join('')}
  </tbody></table></div></section>`;
}

/* 배지 */
function computeBadges(c) {
  const all = logsRange(c.id);
  const en = all.filter(l => EN_AREAS.includes(l.area)).reduce((s, l) => s + (+l.minutes || 0), 0) / 60;
  const enB = all.filter(l => l.area === 'enread').reduce((s, l) => s + (+l.count || 1), 0);
  const koB = all.filter(l => l.area === 'koread').reduce((s, l) => s + (+l.count || 1), 0);
  const fB = all.filter(l => l.area === 'focus').reduce((s, l) => s + (+l.count || 1), 0);
  const dates = [...new Set(all.map(l => l.date))].sort();
  let best = 0, cur = 0, prev = null;
  dates.forEach(d => { cur = prev && daysBetween(prev, d) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; });
  const list = [];
  const add = (ok, icon, name) => list.push({ ok, icon, name });
  add(all.length > 0, '🌱', '첫 기록');
  [7, 30, 100, 365].forEach(n => add(best >= n, n >= 100 ? '🔥' : '📆', `${n}일 연속 기록`));
  [100, 500, 1000, 3000, 5000].forEach(n => add(enB >= n, n >= 1000 ? '🏆' : '📗', `영어책 ${num(n)}권`));
  [100, 500, 1000].forEach(n => add(fB >= n, '🎧', `집중듣기 ${num(n)}권`));
  [100, 500, 1000, 3000].forEach(n => add(koB >= n, '📘', `한글책 ${num(n)}권`));
  [100, 500, 1000, 2000, 3000].forEach(n => add(en >= n, n >= 1000 ? '👑' : '⏱', `영어 ${num(n)}시간`));
  return { list, best };
}
function badgesHtml(c) {
  const { list, best } = computeBadges(c);
  return `<h4 class="mt">🏅 배지 <small class="muted">최장 연속 ${best}일</small></h4><div class="badges">${list.map(b => `<span class="bdg ${b.ok ? 'ok' : ''}" ${b.ok ? `data-act="certificate" data-name="${esc(b.name)}"` : ''} title="${b.ok ? '눌러서 상장 만들기' : '아직'}">${b.icon}<small>${esc(b.name)}</small></span>`).join('')}</div>`;
}

/* =========================================================
   🎯 레벨
   ========================================================= */
function latestLevel(childId) {
  return Store.all('tests').filter(t => t.childId === childId && t.level).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}
function recommendMix(level) {
  const L = JS_LEVELS.find(x => x.id === level);
  if (!L) return null;
  const j = Math.max(1, L.j);
  const o = {};
  o['J' + j] = 0.5;
  if (j > 1) o['J' + (j - 1)] = 0.25; else o['J' + j] += 0.25;
  if (j < 10) o['J' + (j + 1)] = 0.25;
  return o;
}
const TEST_TYPES = ['잠수네식 단계 점검', 'SR (Star Reading)', 'AR 퀴즈', 'Lexile', '학원 레벨테스트', '학교 평가', '기타'];
function viewLevel() {
  const c = curChild();
  const tests = Store.all('tests').filter(t => t.childId === c.id).sort((a, b) => b.date.localeCompare(a.date));
  const lv = latestLevel(c.id);
  const L = lv && JS_LEVELS.find(x => x.id === lv.level);
  const rec = lv && recommendMix(lv.level);
  const since = addDays(todayStr(), -89);
  const recent = logsRange(c.id, since).filter(l => l.area === 'enread' && l.bookId);
  const d = {}; let tot = 0;
  recent.forEach(l => { const b = bookById(l.bookId); if (b && b.j) { d[b.j] = (d[b.j] || 0) + (+l.count || 1); tot += +l.count || 1; } });
  let advice = '';
  if (rec && tot >= 10) {
    const main = Object.keys(rec).find(k => rec[k] === Math.max(...Object.values(rec)));
    const mainPct = (d[main] || 0) / tot;
    const harder = Object.entries(d).filter(([j]) => jNum(j) > jNum(main) + 1).reduce((s, [, v]) => s + v, 0) / tot;
    if (harder > 0.2) advice = `최근 3개월 영어책 중 ${Math.round(harder * 100)}%가 ${main}보다 2단계 이상 높아요. 잠수네 원칙처럼 '쉬운 책을 많이' 읽히면 레벨업이 더 꾸준해요.`;
    else if (mainPct < 0.3) advice = `현재 단계(${main}) 책 비중이 ${Math.round(mainPct * 100)}%예요. ${main} 책을 절반 정도로 늘려보세요.`;
    else advice = `현재 단계(${main}) 중심으로 잘 읽고 있어요 👍 비중 ${Math.round(mainPct * 100)}%`;
  } else if (rec) advice = '최근 3개월 단계가 입력된 영어책 기록이 10권 이상 쌓이면 분석해 드려요.';
  const months = Store.db.shared.testMonths || [3, 6, 9, 12];
  const nm = (() => { const d0 = new Date(); for (let i = 0; i < 13; i++) { const x = new Date(d0.getFullYear(), d0.getMonth() + i, 1); if (months.includes(x.getMonth() + 1)) return `${x.getFullYear()}년 ${x.getMonth() + 1}월`; } return ''; })();
  const lvTests = tests.filter(t => t.level).slice().reverse();
  const lvIdx = id => JS_LEVELS.findIndex(x => x.id === id);
  return `
  <section class="card level-card">
    <div class="lv-now"><div class="lv-badge">${lv ? esc(lv.level) : '?'}</div><div>
      <h2>${esc(c.name)}의 현재 단계</h2>
      <p>${L ? esc(L.desc) : '아직 입력된 단계가 없어요. 아래에서 점검 결과를 추가해 주세요.'}</p>
      ${lv ? `<small class="muted">${fmtDate(lv.date, { year: true, week: false })} ${esc(lv.type || '')} 기준 · 다음 정기 점검: ${nm}</small>` : ''}
    </div></div>
    ${rec ? `<div class="rec"><h4>📚 추천 읽기 비율 <small class="muted">잠수네 원칙: 현재 단계 책을 가장 많이, 한 단계 쉬운 책과 한 단계 높은 책을 그다음으로</small></h4>
      <div class="rec-bars">${Object.entries(rec).sort((a, b) => jNum(a[0]) - jNum(b[0])).map(([j, p]) => `<div><b>${j}</b><span class="pbar"><i style="width:${p * 100}%"></i></span><small>${Math.round(p * 100)}%</small><small class="muted">실제 ${tot ? Math.round((d[j] || 0) / tot * 100) : 0}%</small></div>`).join('')}</div>
      <p class="advice">💬 ${esc(advice)}</p>
      <p class="muted small">집중듣기: ${L.j ? 'J' + Math.min(10, L.j + 1) + '~J' + Math.min(10, L.j + 2) : 'J1~J2'} 권장 · 흘려듣기: ${L.j <= 1 ? 'JD2~JD3' : L.j <= 3 ? 'JD3~JD4' : L.j <= 6 ? 'JD4~JD6' : 'JD6 이상'} 영상</p></div>` : ''}
  </section>
  <section class="card"><div class="card-h"><h3>📈 단계 변화</h3><button class="btn sm primary" data-act="editTest">＋ 점검 결과 추가</button></div>
    ${lvTests.length ? Charts.line(lvTests.map(t => ({ label: t.date.slice(2, 7).replace('-', '.'), value: lvIdx(t.level), tip: t.level })), { min: 0, max: JS_LEVELS.length - 1, yTicks: JS_LEVELS.map((x, i) => ({ v: i, label: x.id })).filter((_, i) => i % 1 === 0), height: 240 }) : '<p class="muted">단계 기록이 쌓이면 그래프로 보여드려요</p>'}
  </section>
  <section class="card"><h3>🧾 점검 기록</h3>
    <div class="table-wrap"><table class="tbl"><thead><tr><th>날짜</th><th>종류</th><th>단계</th><th>점수</th><th>메모</th></tr></thead><tbody>
    ${tests.map(t => `<tr data-act="editTest" data-id="${t.id}" class="click"><td>${t.date}</td><td>${esc(t.type || '')}</td><td><b>${esc(t.level || '')}</b></td><td>${t.score !== '' && t.score != null ? esc(t.score) + (t.max ? '/' + esc(t.max) : '') : ''}</td><td>${esc(t.memo || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">기록 없음</td></tr>'}
    </tbody></table></div></section>
  <section class="card"><h3>🗺 잠수네 단계 ↔ J단계 ↔ AR 참고표</h3>
    <div class="table-wrap"><table class="tbl small"><thead><tr><th>단계</th><th>편하게 읽는 책</th><th>AR(대략)</th><th>설명</th></tr></thead><tbody>
    ${JS_LEVELS.map(x => `<tr class="${lv && lv.level === x.id ? 'hl' : ''}"><td><b>${x.id}</b></td><td>${x.j ? 'J' + x.j : '-'}</td><td>${['-', '0점대', '1점대 초', '1점대 중후반', '2점대', '3점대', '4점대', '5점대', '6점대', '7점 이상'][x.j]}</td><td>${esc(x.desc)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="muted small">잠수네 영어교실 테스트는 2027년 1월 운영 종료로 더 볼 수 없어요. 분기마다(3·6·9·12월) 도서관 SR 테스트, AR 퀴즈 또는 '이 단계 책을 편하게 읽는가'로 직접 점검해 기록해 두세요.</p>
  </section>`;
}
ACT.editTest = el => {
  const c = curChild();
  const t = el.dataset.id ? Store.get('tests', el.dataset.id) : { childId: c.id, date: todayStr(), type: TEST_TYPES[0], level: (latestLevel(c.id) || {}).level || '' };
  Modal.open(`${modalHead(t.id ? '점검 기록 수정' : '점검 결과 추가')}
  <div class="m-body"><div class="grid2">
    <label class="field"><span>날짜</span><input type="date" id="t-date" value="${t.date}"></label>
    <label class="field"><span>아이</span><select id="t-child">${children().map(k => `<option value="${k.id}" ${k.id === t.childId ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
    <label class="field"><span>종류</span><select id="t-type">${TEST_TYPES.map(x => `<option ${x === t.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
    <label class="field"><span>단계 (잠수네 기준)</span><select id="t-level"><option value="">-</option>${JS_LEVELS.map(x => `<option ${x.id === t.level ? 'selected' : ''}>${x.id}</option>`).join('')}</select></label>
    <label class="field"><span>점수/지수</span><input id="t-score" value="${esc(t.score ?? '')}" placeholder="예) 34 또는 SR 2.4"></label>
    <label class="field"><span>만점</span><input id="t-max" value="${esc(t.max ?? '')}" placeholder="예) 40"></label>
  </div>
  <label class="field"><span>메모 · 코칭 메모</span><textarea id="t-memo" rows="3" placeholder="다음 3개월 동안 집중할 것: J3 그림책 많이, 챕터북 집듣 시작 등">${esc(t.memo || '')}</textarea></label></div>
  <div class="m-foot">${t.id ? `<button class="btn danger ghost" data-act="delTest" data-id="${t.id}">삭제</button><span class="sp"></span>` : ''}<button class="btn ghost" data-act="closeModal">취소</button><button class="btn primary" data-act="saveTest" data-id="${t.id || ''}">저장</button></div>`);
};
ACT.saveTest = el => {
  const v = id => document.getElementById(id).value;
  const base = el.dataset.id ? Store.get('tests', el.dataset.id) : {};
  Store.upsert('tests', { ...base, date: v('t-date'), childId: v('t-child'), type: v('t-type'), level: v('t-level'), score: v('t-score'), max: v('t-max'), memo: v('t-memo') });
  Modal.close(); render(); toast('저장했어요');
};
ACT.delTest = el => { Store.remove('tests', el.dataset.id); Modal.close(); render(); };

/* =========================================================
   📄 포트폴리오 (월간 리포트 · 인쇄/PDF) + 상장
   ========================================================= */
function viewReport() {
  const c = curChild();
  const mo = UI.report.month;
  const [y, m] = mo.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const from = mo + '-01', to = mo + '-' + pad2(last);
  const logs = logsRange(c.id, from, to);
  const sums = sumByArea(logs);
  const recDays = new Set(logs.map(l => l.date)).size;
  const pages = logs.reduce((s, l) => s + logPages(l), 0);
  const prev = (() => { const d = new Date(y, m - 2, 1); const k = ymd(d).slice(0, 7); return sumByArea(logsRange(c.id, k + '-01', k + '-31')); })();
  const diff = a => { const dlt = sums[a] - prev[a]; return dlt ? `<small class="${dlt > 0 ? 'up' : 'down'}">${dlt > 0 ? '▲' : '▼'}${fmtMin(Math.abs(dlt))}</small>` : ''; };
  const books = {};
  logs.filter(l => l.bookId).forEach(l => { const k = l.bookId + '|' + l.area; (books[k] ||= { b: bookById(l.bookId), area: l.area, n: 0, min: 0 }); books[k].n += +l.count || 1; books[k].min += +l.minutes || 0; });
  const blist = Object.values(books).filter(x => x.b).sort((a, b) => AREAS.findIndex(x => x.id === a.area) - AREAS.findIndex(x => x.id === b.area) || b.n - a.n);
  const journals = Store.all('journals').filter(j => j.childId === c.id && j.date >= from && j.date <= to && j.text).sort((a, b) => a.date.localeCompare(b.date));
  const tests = Store.all('tests').filter(t => t.childId === c.id && t.date >= from && t.date <= to);
  const lv = latestLevel(c.id);
  let cal = '';
  const first = new Date(y, m - 1, 1).getDay();
  for (let i = 0; i < first; i++) cal += '<div></div>';
  for (let d = 1; d <= last; d++) { const ds = `${mo}-${pad2(d)}`; const t = Object.values(sumByArea(dayLogs(c.id, ds))).reduce((a, b) => a + b, 0); const st = dayStatus(c, ds); cal += `<div class="rc-c st-${st}"><b>${d}</b>${t ? `<small>${fmtMin(t)}</small>` : ''}</div>`; }
  const months = []; for (let i = 0; i < 24; i++) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(ymd(d).slice(0, 7)); }
  return `
  <section class="card no-print report-ctl">
    <select data-chg="repMonth">${months.map(x => `<option ${x === mo ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <button class="btn primary" data-act="printReport">🖨 인쇄 / PDF 저장</button>
    <button class="btn" data-act="certificate">🏅 상장 만들기</button>
    <p class="muted small">아이별 월간 포트폴리오예요. 인쇄 창에서 'PDF로 저장'을 고르면 파일로 보관할 수 있어요.</p>
  </section>
  <article class="report card" id="report">
    <header class="rp-h"><div><small>아인이네 책벌레 포트폴리오</small><h2>${esc(c.emoji || '')} ${esc(c.name)} · ${y}년 ${m}월</h2>
      <p class="muted">${c.grade ? esc(c.grade) + ' · ' : ''}현재 단계 ${lv ? esc(lv.level) : '-'} · 기록 ${recDays}/${last}일 · 읽은 쪽수 ${num(pages)}쪽</p></div><div class="rp-logo">🐛📚</div></header>
    <div class="rp-kpi">${AREAS.filter(a => sums[a.id] || prev[a.id]).map(a => `<div style="--ac:${a.color}"><small>${a.icon} ${a.name}</small><b>${fmtMin(sums[a.id])}</b>${diff(a.id)}<small class="muted">${logs.filter(l => l.area === a.id && l.bookId).reduce((s, l) => s + (+l.count || 1), 0) || ''}${a.id !== 'listen' && a.id !== 'other' ? '권' : ''}</small></div>`).join('')}
      <div><small>🇺🇸 영어 합계</small><b>${fmtMin(EN_AREAS.reduce((s, a) => s + sums[a], 0))}</b><small class="muted">하루 평균 ${fmtMin(EN_AREAS.reduce((s, a) => s + sums[a], 0) / last)}</small></div></div>
    <div class="rp-grid">
      <div><h4>📅 달력</h4><div class="rp-cal">${WEEK.map(w => `<div class="w">${w}</div>`).join('')}${cal}</div></div>
      <div><h4>📊 J단계 (영어책 읽기)</h4>${(() => { const d = {}; logs.filter(l => l.area === 'enread' && l.bookId).forEach(l => { const b = bookById(l.bookId); const j = b && b.j || '미정'; d[j] = (d[j] || 0) + (+l.count || 1); }); const it = [...J_LEVELS, '미정'].filter(j => d[j]).map(j => ({ label: j, value: d[j], color: AREA.enread.color })); return it.length ? Charts.hbars(it, { fmt: v => v + '권' }) : '<p class="muted">기록 없음</p>'; })()}
        ${tests.length ? `<h4>🎯 이달의 점검</h4>${tests.map(t => `<p>${t.date} ${esc(t.type)} <b>${esc(t.level || '')}</b> ${esc(t.score || '')}</p>`).join('')}` : ''}</div>
    </div>
    <h4>📚 이달에 읽고 듣고 본 것 <small class="muted">${blist.length}종</small></h4>
    <div class="table-wrap"><table class="tbl small"><thead><tr><th>영역</th><th>제목</th><th>단계</th><th>횟수</th><th>시간</th></tr></thead><tbody>
      ${blist.map(x => `<tr><td style="color:${AREA[x.area].color}">${AREA[x.area].short}</td><td>${esc(x.b.title)}</td><td>${esc(x.b.j || x.b.jd || '')}</td><td>${x.n}</td><td>${x.min ? fmtMin(x.min) : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">기록 없음</td></tr>'}
    </tbody></table></div>
    ${journals.length ? `<h4>✍️ 한마디 모음</h4><ul class="journals">${journals.map(j => `<li><b>${fmtDate(j.date, { week: false })}</b> ${esc(j.text)}</li>`).join('')}</ul>` : ''}
  </article>`;
}
CHG.repMonth = el => { UI.report.month = el.value; render(); };
ACT.printReport = () => window.print();
ACT.certificate = el => {
  const c = curChild();
  const { list } = computeBadges(c);
  const got = list.filter(b => b.ok);
  const pre = el.dataset && el.dataset.name || (got[got.length - 1] || {}).name || '꾸준한 독서';
  Modal.open(`${modalHead('🏅 상장 만들기')}
  <div class="m-body no-print"><div class="grid2">
    <label class="field"><span>받는 사람</span><input id="ce-name" value="${esc(c.name)}"></label>
    <label class="field"><span>상 이름</span><input id="ce-title" value="책벌레상"></label>
    <label class="field wide"><span>내용</span><textarea id="ce-body" rows="3">위 어린이는 ${esc(pre)}을(를) 달성하며 매일 꾸준히 책을 읽고 영어를 즐겁게 들었기에 이 상장을 주어 칭찬합니다.</textarea></label>
    <label class="field"><span>날짜</span><input type="date" id="ce-date" value="${todayStr()}"></label>
    <label class="field"><span>주는 사람</span><input id="ce-from" value="사랑하는 엄마 아빠가"></label>
  </div>
  <div class="badges small">${got.map(b => `<button class="bdg ok" data-act="cePick" data-name="${esc(b.name)}">${b.icon}<small>${esc(b.name)}</small></button>`).join('')}</div></div>
  <div class="m-foot"><button class="btn ghost" data-act="closeModal">닫기</button><button class="btn primary" data-act="cePrint">🖨 인쇄 / PDF</button></div>`);
};
ACT.cePick = el => { const t = document.getElementById('ce-body'); t.value = t.value.replace(/위 어린이는 .*?을\(를\)/, `위 어린이는 ${el.dataset.name}을(를)`); };
ACT.cePrint = () => {
  const v = id => esc(document.getElementById(id).value);
  const d = parseYmd(document.getElementById('ce-date').value || todayStr());
  const html = `<div class="cert"><div class="cert-in"><h1>상 장</h1><h2>${v('ce-title')}</h2><p class="cert-name">${v('ce-name')}</p><p class="cert-body">${v('ce-body')}</p><p class="cert-date">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일</p><p class="cert-from">${v('ce-from')}</p><div class="cert-seal">🐛📚</div></div></div>`;
  const holder = document.createElement('div'); holder.id = 'print-cert'; holder.innerHTML = html;
  document.body.appendChild(holder); document.body.classList.add('printing-cert');
  setTimeout(() => { window.print(); setTimeout(() => { holder.remove(); document.body.classList.remove('printing-cert'); }, 500); }, 50);
};

/* =========================================================
   ⚙️ 설정
   ========================================================= */
function viewSettings() {
  const kids = children(); const sh = Store.db.shared; const lo = Store.local;
  const counts = `책 ${Store.all('books').length} · 기록 ${Store.all('logs').length} · 한마디 ${Store.all('journals').length} · 점검 ${Store.all('tests').length}`;
  return `
  <section class="card" id="sec-kids"><div class="card-h"><h3>👶 아이 관리</h3><button class="btn sm primary" data-act="editChild">＋ 아이 추가</button></div>
    ${kids.map(k => `<div class="kid-row">${childDot(k)}<div class="grow"><b>${esc(k.name)}</b> <small class="muted">${esc(k.grade || '')}</small><br><small class="muted">하루 목표: ${AREAS.filter(a => (k.goals || {})[a.id]).map(a => `${a.short} ${fmtMin(k.goals[a.id])}`).join(' · ') || '없음'}</small></div><button class="btn sm" data-act="editChild" data-id="${k.id}">수정</button></div>`).join('') || '<p class="muted">아이를 등록해 주세요</p>'}
  </section>

  <section class="card" id="sec-sync"><h3>☁️ 기기 간 동기화 (아이폰 ↔ 노트북)</h3>
    <p class="small">구글 드라이브에 우리집 전용 저장소를 만들어, 엄마 아이폰에서 기록하면 아빠 노트북에도 자동으로 보이게 해요. 무료이고 데이터는 우리 구글 계정에만 저장돼요.</p>
    <div class="grid2">
      <label class="field wide"><span>동기화 주소 (Apps Script 웹앱 URL)</span><input id="s-url" value="${esc(lo.syncUrl)}" placeholder="https://script.google.com/macros/s/..../exec"></label>
      <label class="field"><span>동기화 비밀번호</span><input id="s-token" value="${esc(lo.syncToken)}" placeholder="스크립트에 적은 비밀번호"></label>
      <label class="chk"><input type="checkbox" id="s-auto" ${lo.autoSync ? 'checked' : ''}> 저장할 때마다 자동 동기화</label>
    </div>
    <div class="row-btns"><button class="btn primary" data-act="saveSync">저장하고 연결 테스트</button><button class="btn" data-act="syncNow">지금 동기화</button><button class="btn ghost" data-act="syncGuide">📘 설정 방법 (5분)</button>${lo.syncUrl ? '<button class="btn ghost" data-act="syncLink">📲 다른 기기 연결 링크</button>' : ''}</div>
    <p class="muted small">상태: ${Sync.enabled() ? (Sync.status === 'error' ? '⚠️ ' + esc(Sync.error) : Store.local.lastSync ? '마지막 동기화 ' + new Date(Store.local.lastSync).toLocaleString('ko-KR') : '아직 동기화 안 함') : '꺼짐 (이 기기에만 저장 중)'}</p>
  </section>

  <section class="card" id="sec-api"><h3>🔎 책 정보 검색 설정 (선택)</h3>
    <p class="small">책 정보는 동기화가 연결되어 있으면 <b>알라딘</b>에서 자동으로 찾아와요(한글책·원서 모두, 키 필요 없음). 카카오 키를 넣으면 검색 결과가 더 많아져요(선택). <a href="https://developers.kakao.com" target="_blank" rel="noopener">developers.kakao.com</a> › 내 애플리케이션 › 앱 추가 › 'REST API 키' 복사 (웹 플랫폼에 이 앱 주소 등록)</p>
    <div class="grid2"><label class="field"><span>카카오 REST API 키</span><input id="s-kakao" value="${esc(sh.kakaoKey)}"></label>
    <label class="field"><span>구글 Books API 키 (선택)</span><input id="s-google" value="${esc(sh.googleKey)}"></label></div>
    <button class="btn" data-act="saveApi">저장</button>
  </section>

  <section class="card" id="sec-rule"><h3>📏 기록 규칙</h3>
    <div class="grid2">
      <label class="field"><span>반복 알림 기준 (같은 책 1년에 n회 이상)</span><input type="number" id="s-repeat" value="${sh.repeatWarn}"></label>
      <label class="field"><span>정기 레벨 점검 달 (쉼표 구분)</span><input id="s-months" value="${(sh.testMonths || []).join(',')}"></label>
    </div>
    <p class="muted small">잠수네 책벌레는 같은 책을 1년에 20회까지만 입력할 수 있었어요. 여기선 제한 없이 기록되고, 기준을 넘으면 '쉬게 해주세요' 알림만 보여줘요. 지난 날짜도 언제든 기록할 수 있어요.</p>
    <button class="btn" data-act="saveRule">저장</button>
  </section>

  <section class="card" id="sec-data"><h3>💾 데이터 · 백업</h3>
    <p class="small muted">${counts}</p>
    <div class="row-btns">
      <button class="btn" data-act="exportJson">⬇️ 전체 백업 파일 받기 (JSON)</button>
      <label class="btn">⬆️ 백업 파일 불러오기<input type="file" accept=".json,application/json" hidden data-chg="importJson"></label>
      <button class="btn" data-act="exportCsv" data-t="logs">📑 기록 엑셀(CSV)</button>
      <button class="btn" data-act="exportCsv" data-t="books">📑 책장 엑셀(CSV)</button>
      <label class="btn">📥 엑셀(CSV) 기록 가져오기<input type="file" accept=".csv,text/csv" hidden data-chg="importCsv"></label>
      <button class="btn ghost" data-act="csvTemplate">CSV 양식 받기</button>
      <button class="btn ghost" data-act="showBackups">🕘 자동 백업에서 복원</button>
    </div>
    <p class="muted small">잠수네에 남아있는 기존 기록(책 제목·날짜·시간)을 CSV 양식에 옮겨 담으면 한 번에 가져올 수 있어요. 같은 책은 ISBN/제목으로 자동으로 묶여요.</p>
    <div class="row-btns mt">${Store.all('books').some(b => b.sample) ? '<button class="btn danger ghost" data-act="clearSample">샘플 데이터 지우기</button>' : '<button class="btn ghost" data-act="loadSample">샘플 데이터 넣어보기</button>'}<button class="btn danger ghost" data-act="resetAll">전체 초기화</button></div>
  </section>

  <section class="card" id="sec-install"><h3>📱 아이폰 · 노트북에 앱으로 설치하기</h3>
    <div class="install">
      <div><h4>🍎 아이폰 (엄마)</h4><ol><li><b>Safari</b>로 이 앱 주소를 엽니다</li><li>아래쪽 <b>공유 버튼(⬆︎)</b> 누르기</li><li><b>'홈 화면에 추가'</b> → 추가</li><li>홈 화면의 🐛 아이콘으로 실행 — 앱처럼 전체화면, 오프라인에서도 동작</li><li>처음 바코드 스캔 때 <b>카메라 허용</b></li></ol></div>
      <div><h4>💻 노트북 (Chrome/Edge)</h4><ol><li>같은 주소를 Chrome으로 열기</li><li>주소창 오른쪽 <b>설치 아이콘(⊕)</b> 또는 메뉴 › '앱 설치'</li><li>바탕화면/독에서 앱처럼 실행</li><li>동기화를 켜면 아이폰 기록이 자동으로 들어와요</li></ol></div>
    </div>
    <p class="muted small">⚠️ 아이폰 Safari는 '홈 화면에 추가'하지 않은 웹사이트의 저장 데이터를 오래 안 쓰면 지울 수 있어요. 꼭 홈 화면에 추가해서 쓰고, 동기화나 월 1회 백업을 켜 두세요.</p>
  </section>
  <p class="muted small center">아인이네 책벌레 v1.0 · 데이터는 이 기기${Sync.enabled() ? '와 우리 구글 드라이브' : ''}에만 저장돼요</p>`;
}

/* 아이 편집 */
ACT.editChild = el => {
  const k = el.dataset.id ? childById(el.dataset.id) : { name: '', grade: '', color: CHILD_COLORS[children().length % CHILD_COLORS.length], emoji: CHILD_EMOJI[children().length % CHILD_EMOJI.length], goals: defaultGoals(), enGoalHours: 3000 };
  Modal.open(`${modalHead(k.id ? '아이 정보 수정' : '아이 등록')}
  <div class="m-body"><div class="grid2">
    <label class="field"><span>이름(애칭) *</span><input id="k-name" value="${esc(k.name)}" placeholder="예) 첫째, 서윤"></label>
    <label class="field"><span>학년/나이</span><input id="k-grade" value="${esc(k.grade || '')}" placeholder="예) 초2"></label>
    <label class="field"><span>영어 시작일 (선택)</span><input type="date" id="k-start" value="${esc(k.start || '')}"></label>
    <label class="field"><span>누적 영어 목표 (시간)</span><input type="number" id="k-engoal" value="${k.enGoalHours || 3000}"></label>
  </div>
  <div class="field"><span>아이콘</span><div class="pick-emoji">${CHILD_EMOJI.map(e => `<button class="${k.emoji === e ? 'on' : ''}" data-act="kEmoji" data-e="${e}">${e}</button>`).join('')}</div></div>
  <div class="field"><span>색상</span><div class="pick-color">${CHILD_COLORS.map(c => `<button class="${k.color === c ? 'on' : ''}" style="background:${c}" data-act="kColor" data-c="${c}"></button>`).join('')}</div></div>
  <h4>하루 목표 시간 (분) <small class="muted">0이면 목표 없음 · 모두 채우면 달력에 금색 동그라미</small></h4>
  <div class="grid3">${AREAS.map(a => `<label class="field"><span>${a.icon} ${a.name}</span><input type="number" inputmode="numeric" id="k-g-${a.id}" value="${(k.goals || {})[a.id] ?? 0}"></label>`).join('')}</div>
  <p class="muted small">참고: 잠수네 권장 '하루 3시간' 예) 흘려듣기 120 + 집중듣기 40 + 영어책 20</p>
  <input type="hidden" id="k-emoji" value="${k.emoji}"><input type="hidden" id="k-color" value="${k.color}"></div>
  <div class="m-foot">${k.id ? `<button class="btn danger ghost" data-act="delChild" data-id="${k.id}">삭제</button><span class="sp"></span>` : ''}<button class="btn ghost" data-act="closeModal">취소</button><button class="btn primary" data-act="saveChild" data-id="${k.id || ''}">저장</button></div>`);
};
ACT.kEmoji = el => { document.getElementById('k-emoji').value = el.dataset.e; el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); };
ACT.kColor = el => { document.getElementById('k-color').value = el.dataset.c; el.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el)); };
ACT.saveChild = el => {
  const v = id => document.getElementById(id).value.trim();
  if (!v('k-name')) return toast('이름을 입력해 주세요');
  const goals = {}; AREAS.forEach(a => goals[a.id] = +v('k-g-' + a.id) || 0);
  const base = el.dataset.id ? childById(el.dataset.id) : { order: children().length };
  const k = Store.upsert('children', { ...base, name: v('k-name'), grade: v('k-grade'), start: v('k-start'), enGoalHours: +v('k-engoal') || 3000, emoji: v('k-emoji'), color: v('k-color'), goals });
  if (!Store.local.currentChild) { Store.local.currentChild = k.id; Store.saveLocal(); }
  Modal.close(); render(); toast('저장했어요');
};
ACT.delChild = async el => {
  const k = childById(el.dataset.id);
  Modal.close();
  const n = Store.all('logs').filter(l => l.childId === k.id).length;
  if (!(await confirmBox(`${esc(k.name)}을(를) 삭제할까요?<br><small>기록 ${n}건도 함께 삭제돼요.</small>`, '삭제', true))) return;
  Store.all('logs').filter(l => l.childId === k.id).forEach(l => Store.remove('logs', l.id));
  Store.remove('children', k.id);
  Store.local.currentChild = ''; Store.saveLocal(); render();
};

/* 동기화 설정 */
ACT.saveSync = async () => {
  Store.local.syncUrl = document.getElementById('s-url').value.trim();
  Store.local.syncToken = document.getElementById('s-token').value.trim();
  Store.local.autoSync = document.getElementById('s-auto').checked;
  Store.local.srvSince = 0; Store.local.lastPush = 0;
  await Store.saveLocal();
  if (Store.local.syncUrl) { const ok = await Sync.run(true); if (ok) render(); else render(); }
  else { toast('동기화를 껐어요'); render(); }
};
ACT.syncLink = () => {
  const link = location.origin + location.pathname + '#sync=' + encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ u: Store.local.syncUrl, t: Store.local.syncToken })))));
  Modal.open(`${modalHead('📲 다른 기기 연결')}<div class="m-body"><p class="small">아래 링크를 아이폰(또는 노트북)에서 열면 동기화 설정이 자동으로 입력돼요. 카톡 '나에게 보내기'나 에어드롭으로 보내세요. <b>가족 외에는 공유하지 마세요.</b></p>
    <textarea rows="4" readonly onclick="this.select()">${esc(link)}</textarea></div>
    <div class="m-foot"><button class="btn primary" data-act="copyText" data-t="${esc(link)}">링크 복사</button></div>`);
};
ACT.copyText = el => { navigator.clipboard.writeText(el.dataset.t).then(() => toast('복사했어요')).catch(() => toast('복사 실패 - 직접 선택해 복사해 주세요')); };
ACT.syncGuide = async () => {
  let code = '';
  try { code = await (await fetch('Code.gs')).text(); } catch (_) { code = '// Code.gs 파일을 열어 복사하세요'; }
  Modal.open(`${modalHead('☁️ 구글 동기화 설정 (처음 한 번, 약 5분)')}
  <div class="m-body guide">
    <ol>
      <li>노트북에서 <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener"><b>script.google.com</b> 새 프로젝트</a>를 엽니다 (구글 로그인).</li>
      <li>편집기에 있는 내용을 모두 지우고, 아래 코드를 <b>통째로 붙여넣기</b> → 💾 저장.</li>
      <li>코드 맨 위 <code>PASSWORD</code> 의 값을 우리집만 아는 비밀번호로 바꿉니다.</li>
      <li>오른쪽 위 <b>배포 › 새 배포</b> › 톱니바퀴에서 <b>웹 앱</b> 선택<br>· 실행 계정: <b>나</b> · 액세스 권한: <b>모든 사용자</b> → 배포</li>
      <li>권한 승인 창이 뜨면 내 계정 선택 › '고급' › '(안전하지 않음)으로 이동' › 허용 (내가 만든 스크립트라 괜찮아요)</li>
      <li>나온 <b>웹 앱 URL</b>(…/exec)을 복사해 이 화면 설정의 '동기화 주소'에, 비밀번호도 함께 넣고 <b>저장하고 연결 테스트</b>.</li>
      <li>아이폰에서는 설정의 <b>'다른 기기 연결 링크'</b>를 열면 끝!</li>
    </ol>
    <div class="code-head"><b>Code.gs</b><button class="btn sm" data-act="copyCode">코드 복사</button></div>
    <pre class="code" id="gs-code">${esc(code)}</pre>
  </div>`, { cls: 'wide' });
};
ACT.copyCode = () => { navigator.clipboard.writeText(document.getElementById('gs-code').textContent).then(() => toast('코드를 복사했어요')); };
ACT.saveApi = () => { Store.setShared({ kakaoKey: document.getElementById('s-kakao').value.trim(), googleKey: document.getElementById('s-google').value.trim() }); toast('저장했어요'); };
ACT.saveRule = () => { Store.setShared({ repeatWarn: +document.getElementById('s-repeat').value || 15, testMonths: document.getElementById('s-months').value.split(/[,\s]+/).map(Number).filter(n => n >= 1 && n <= 12) }); toast('저장했어요'); render(); };

/* 백업 / CSV */
function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
ACT.exportJson = () => { download(`아인이네책벌레_백업_${todayStr()}.json`, JSON.stringify(Store.db)); toast('백업 파일을 저장했어요 (아이폰은 파일 앱 › iCloud Drive에 보관 추천)'); };
CHG.importJson = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d.logs && !d.books) throw new Error('형식이 달라요');
    if (!(await confirmBox(`백업 파일의 기록 ${(d.logs || []).filter(x => !x.deleted).length}건, 책 ${(d.books || []).filter(x => !x.deleted).length}권을 현재 데이터와 합칠까요?<br><small>(같은 항목은 더 최근 것으로 유지)</small>`, '합치기'))) return;
    Store.db = mergeDB(Store.db, d); Store._ver++; Store.save(); render(); toast('불러왔어요');
  } catch (e) { toast('불러오기 실패: ' + e.message); }
};
const csvCell = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const CSV_HEAD = ['날짜', '아이', '영역', '제목', 'ISBN', '종류', '단계', '분류', '시리즈', '쪽수', '시간(분)', '횟수', '반응', '메모'];
ACT.exportCsv = el => {
  let rows;
  if (el.dataset.t === 'books') {
    rows = [['제목', 'ISBN', '종류', 'J단계', 'JD단계', 'AR', 'Lexile', '분류', '시리즈', '번호', '쪽수', '저자', '출판사', '보유', '위치', ...children().map(k => k.name + ' 읽은횟수')]];
    Store.all('books').forEach(b => { const st = bookStats(b.id); rows.push([b.title, b.isbn, { en: '영어책', ko: '한글책', video: '영상' }[b.kind], b.j, b.jd, b.ar, b.lexile, b.cat, b.series, b.seriesNo, b.pages, b.author, b.publisher, OWN[b.own]?.name, b.loc, ...children().map(k => st[k.id] ? (b.kind === 'video' ? st[k.id].listen : st[k.id].total) : 0)]); });
  } else {
    rows = [CSV_HEAD];
    Store.all('logs').sort((a, b) => a.date.localeCompare(b.date)).forEach(l => { const b = bookById(l.bookId); rows.push([l.date, childById(l.childId)?.name, AREA[l.area]?.name, b ? b.title : l.title, b?.isbn, b ? { en: '영어책', ko: '한글책', video: '영상' }[b.kind] : '', b ? (b.j || b.jd) : '', b?.cat, b?.series, logPages(l) || '', l.minutes, l.count, (RATINGS.find(r => r.v === +l.rating) || {}).name || '', l.memo]); });
  }
  download(`아인이네책벌레_${el.dataset.t === 'books' ? '책장' : '기록'}_${todayStr()}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
};
ACT.csvTemplate = () => download('아인이네책벌레_가져오기양식.csv', '\ufeff' + [CSV_HEAD, ['2026-11-28', children()[0]?.name || '첫째', '영어책 읽기', 'Biscuit', '9780064436120', '영어책', 'J1', '리더스북', 'Biscuit', '24', '10', '2', '재밌어요', ''], ['2026-11-28', children()[0]?.name || '첫째', '흘려듣기', 'Peppa Pig', '', '영상', 'JD2', '', '', '', '60', '1', '', '넷플릭스']].map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
CHG.importCsv = async el => {
  const f = el.files[0]; el.value = ''; if (!f) return;
  const rows = parseCsv(await f.text());
  if (rows.length < 2) return toast('내용이 없어요');
  const head = rows[0].map(h => h.trim());
  const col = name => head.findIndex(h => h.replace(/\s/g, '').startsWith(name.replace(/\s/g, '')));
  const ci = { date: col('날짜'), child: col('아이'), area: col('영역'), title: col('제목'), isbn: col('ISBN'), kind: col('종류'), lv: col('단계'), cat: col('분류'), series: col('시리즈'), pages: col('쪽수'), min: col('시간'), count: col('횟수'), memo: col('메모') };
  if (ci.date < 0 || ci.area < 0) return toast('날짜·영역 열이 필요해요. CSV 양식을 받아서 써주세요');
  const areaOf = s => { s = (s || '').replace(/\s/g, ''); if (/흘려|영상|DVD/i.test(s)) return 'listen'; if (/집중|집듣/.test(s)) return 'focus'; if (/한글|한책/.test(s)) return 'koread'; if (/영어|영책|읽기/.test(s)) return 'enread'; return 'other'; };
  let nLog = 0, nBook = 0;
  const kidsByName = Object.fromEntries(children().map(k => [k.name, k]));
  rows.slice(1).forEach(r => {
    const g = i => i >= 0 ? (r[i] || '').trim() : '';
    let date = g(ci.date).replace(/[./]/g, '-');
    if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(date)) return;
    date = date.split('-').map((x, i) => i ? pad2(+x) : x).join('-');
    const name = g(ci.child) || (curChild() || {}).name || '첫째';
    let kid = kidsByName[name];
    if (!kid) { kid = Store.upsert('children', { name, emoji: CHILD_EMOJI[children().length % 10], color: CHILD_COLORS[children().length % 6], goals: defaultGoals(), order: children().length }); kidsByName[name] = kid; }
    const area = areaOf(g(ci.area));
    const title = g(ci.title);
    let book = null;
    if (title && area !== 'other') {
      const isbn = g(ci.isbn) ? ISBN.to13(g(ci.isbn)) : '';
      const kind = area === 'listen' ? 'video' : area === 'koread' ? 'ko' : (/한글/.test(g(ci.kind)) ? 'ko' : 'en');
      book = Store.all('books').find(b => (isbn && b.isbn === isbn) || (b.title.toLowerCase() === title.toLowerCase() && b.kind === kind));
      if (!book) {
        const lv = g(ci.lv).toUpperCase();
        book = Store.upsert('books', { title, isbn, kind, j: /^J\d/.test(lv) && !lv.startsWith('JD') ? lv : '', jd: lv.startsWith('JD') ? lv : '', cat: g(ci.cat), series: g(ci.series), pages: kind !== 'video' && g(ci.pages) && +g(ci.count) <= 1 ? +g(ci.pages) || null : null, own: kind === 'video' ? 'none' : 'own' });
        nBook++;
      }
    }
    Store.upsert('logs', { childId: kid.id, date, area, bookId: book ? book.id : null, title: book ? '' : (title || AREA[area].name), minutes: +g(ci.min) || 0, count: +g(ci.count) || 1, pages: g(ci.pages) ? +g(ci.pages) : null, memo: g(ci.memo) });
    nLog++;
  });
  render(); toast(`기록 ${nLog}건, 새 책 ${nBook}권을 가져왔어요`, 3500);
};
ACT.showBackups = async () => {
  const list = await Store.listBackups();
  Modal.open(`${modalHead('🕘 자동 백업 (하루 1회, 최근 7일)')}<div class="m-body">${list.map(k => `<div class="kid-row"><span class="grow">${k.replace('backup-', '')}</span><button class="btn sm" data-act="restoreBackup" data-k="${k}">이 시점으로 복원</button></div>`).join('') || '<p class="muted">아직 자동 백업이 없어요</p>'}</div>`);
};
ACT.restoreBackup = async el => {
  Modal.close();
  if (!(await confirmBox(`${el.dataset.k.replace('backup-', '')} 백업으로 되돌릴까요? 이후 기록은 사라져요.`, '복원', true))) return;
  const d = await IDB.get(el.dataset.k);
  // 동기화 시 옛 데이터가 이기도록 updatedAt 갱신
  const t = now();
  COLLECTIONS.forEach(c => d[c].forEach(r => r.updatedAt = t));
  Store.db.logs.concat(Store.db.books, Store.db.journals, Store.db.tests, Store.db.children).forEach(r => { if (!COLLECTIONS.some(c => d[c].some(x => x.id === r.id))) { const col = COLLECTIONS.find(c => Store.db[c].includes(r)); d[col].push({ id: r.id, deleted: true, updatedAt: t }); } });
  Store.db = normalizeDB(d); Store._ver++; Store.save(); render(); toast('복원했어요');
};
ACT.resetAll = async () => {
  if (!(await confirmBox('이 기기의 모든 데이터를 지울까요? (먼저 백업 파일을 받아두세요)', '모두 지우기', true))) return;
  const t = now();
  COLLECTIONS.forEach(c => { Store.db[c] = Store.db[c].map(r => ({ id: r.id, deleted: true, updatedAt: t })); });
  Store._ver++; Store.save(); Store.local.currentChild = ''; Store.saveLocal(); render(); toast('초기화했어요');
};

/* 샘플 데이터 */
ACT.loadSample = () => {
  const t = todayStr();
  const k1 = Store.upsert('children', { name: '첫째', grade: '초3', emoji: '🦊', color: '#ef4444', goals: { listen: 60, focus: 30, enread: 30, koread: 30, other: 0 }, enGoalHours: 3000, order: 0, sample: true });
  const k2 = Store.upsert('children', { name: '둘째', grade: '초1', emoji: '🐰', color: '#3b82f6', goals: { listen: 60, focus: 20, enread: 15, koread: 30, other: 0 }, enGoalHours: 3000, order: 1, sample: true });
  const B = (title, j, cat, pages, extra = {}) => Store.upsert('books', { title, j, cat, pages, kind: 'en', own: 'own', sample: true, ...extra });
  const en = [
    B('Biscuit', 'J1', '리더스북', 32, { series: 'Biscuit', seriesNo: 1, isbn: '9780064436120' }), B('Brown Bear, Brown Bear, What Do You See?', 'J1', '그림책', 28),
    B("Don't Let the Pigeon Drive the Bus!", 'J2', '그림책', 36), B('Elephant & Piggie: We Are in a Book!', 'J2', '그림책같은리더스북', 57, { series: 'Elephant & Piggie' }),
    B('Elephant & Piggie: I Will Surprise My Friend!', 'J2', '그림책같은리더스북', 57, { series: 'Elephant & Piggie' }), B('Fly Guy: Hi! Fly Guy', 'J2', '그림책같은리더스북', 30, { series: 'Fly Guy', seriesNo: 1 }),
    B('Froggy Gets Dressed', 'J3', '그림책', 32), B('Henry and Mudge', 'J3', '리더스북', 40, { series: 'Henry and Mudge', seriesNo: 1 }),
    B('Mercy Watson to the Rescue', 'J3', '챕터북', 72, { series: 'Mercy Watson', seriesNo: 1, audio: true }), B('Nate the Great', 'J3', '챕터북', 64, { audio: true }),
    B('Magic Tree House #1: Dinosaurs Before Dark', 'J4', '챕터북', 68, { series: 'Magic Tree House', seriesNo: 1, audio: true }),
    B('Magic Tree House #2: The Knight at Dawn', 'J4', '챕터북', 68, { series: 'Magic Tree House', seriesNo: 2, audio: true }),
    B('Magic Tree House #3: Mummies in the Morning', 'J4', '챕터북', 68, { series: 'Magic Tree House', seriesNo: 3, audio: true }),
    B('Junie B. Jones and the Stupid Smelly Bus', 'J4', '챕터북', 69, { series: 'Junie B. Jones', seriesNo: 1, audio: true }),
    B('Dog Man', 'J4', '그래픽노블·만화', 240, { series: 'Dog Man', seriesNo: 1 }), B('Roald Dahl: The Magic Finger', 'J5', '소설', 64, { audio: true }),
    B('Diary of a Wimpy Kid', 'J6', '소설', 224, { series: 'Diary of a Wimpy Kid', seriesNo: 1, audio: true }), B('Oxford Reading Tree 1+ : Fun at the Beach', 'J1', '리더스북', 16, { series: 'ORT 1+' }),
  ];
  const ko = ['마법의 시간 여행 1', '만년 샤쓰', '지진에서 판다를 구하라', '내가 사는 곳은 바로 여기', '수학도둑 1', '살아남기 시리즈: 바다'].map((title, i) => Store.upsert('books', { title, kind: 'ko', cat: ['창작동화', '문학·고전', '지식·정보', '지식·정보', '만화', '과학'][i], pages: [120, 80, 96, 48, 160, 170][i], own: 'own', sample: true }));
  const vids = [['Peppa Pig', 'JD2', '넷플릭스'], ['Toopy and Binoo', 'JD2', '유튜브'], ['Curious George', 'JD3', '넷플릭스'], ['Octonauts', 'JD4', '넷플릭스'], ['Bluey', 'JD4', '디즈니+'], ['Magic School Bus', 'JD5', '넷플릭스']].map(([title, jd, platform]) => Store.upsert('books', { title, jd, platform, kind: 'video', own: 'none', sample: true }));
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  for (let i = 75; i >= 0; i--) {
    const d = addDays(t, -i);
    [[k1, en.slice(6), en.slice(8, 17), vids.slice(2)], [k2, en.slice(0, 9), en.slice(4, 12), vids.slice(0, 4)]].forEach(([k, readPool, focusPool, vPool]) => {
      if (Math.random() < 0.1) return;
      Store.upsert('logs', { childId: k.id, date: d, area: 'listen', bookId: pick(vPool).id, minutes: rnd(40, 90), count: 1, sample: true, createdAt: parseYmd(d).getTime() + 72000000 });
      if (Math.random() < 0.85) Store.upsert('logs', { childId: k.id, date: d, area: 'focus', bookId: pick(focusPool).id, minutes: rnd(15, 40), count: 1, rating: pick([4, 5, 3, '']), sample: true, createdAt: parseYmd(d).getTime() + 72000000 });
      const nRead = rnd(2, k === k2 ? 5 : 3);
      for (let r = 0; r < nRead; r++) Store.upsert('logs', { childId: k.id, date: d, area: 'enread', bookId: pick(readPool).id, minutes: rnd(8, 18), count: 1, rating: pick([5, 4, 4, 3]), sample: true, createdAt: parseYmd(d).getTime() + 72000000 });
      if (Math.random() < 0.7) Store.upsert('logs', { childId: k.id, date: d, area: 'koread', bookId: pick(ko).id, minutes: rnd(20, 50), count: 1, sample: true, createdAt: parseYmd(d).getTime() + 72000000 });
    });
  }
  Store.upsert('tests', { childId: k1.id, date: addDays(t, -270), type: '잠수네식 단계 점검', level: '발전1', score: 30, max: 40, sample: true });
  Store.upsert('tests', { childId: k1.id, date: addDays(t, -180), type: '잠수네식 단계 점검', level: '발전2', score: 33, max: 40, sample: true });
  Store.upsert('tests', { childId: k1.id, date: addDays(t, -90), type: '잠수네식 단계 점검', level: '심화1', score: 34, max: 40, memo: 'J4 챕터북 집듣 계속, J3 그림책 많이', sample: true });
  Store.upsert('tests', { childId: k2.id, date: addDays(t, -90), type: '잠수네식 단계 점검', level: '적응2', score: 35, max: 40, sample: true });
  Store.upsert('journals', { childId: k1.id, date: addDays(t, -1), text: '매직트리하우스 집듣 하다가 깔깔 웃음. 다음 권 사달라고 함!', sample: true });
  Store.local.currentChild = k1.id; Store.saveLocal();
  Modal.closeAll(); go('home'); toast('샘플 데이터를 넣었어요. 설정에서 언제든 지울 수 있어요', 3500);
};
ACT.clearSample = async () => {
  if (!(await confirmBox('샘플 데이터를 모두 지울까요? (직접 입력한 기록은 그대로)', '지우기', true))) return;
  const t = now();
  COLLECTIONS.forEach(c => { Store.db[c] = Store.db[c].map(r => r.sample ? { id: r.id, deleted: true, updatedAt: t } : r); });
  Store._ver++; Store.save(); Store.local.currentChild = ''; Store.saveLocal(); render(); toast('샘플을 지웠어요');
};

/* 다른 기기 연결 링크(#sync=...) 처리 */
(function handleSyncLink() {
  const m = location.hash.match(/sync=([^&]+)/);
  if (!m) return;
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1])))));
    window.PENDING_SYNC = o;
  } catch (_) {}
})();
