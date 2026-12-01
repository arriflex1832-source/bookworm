/**
 * 아인이네 책벌레 - 구글 드라이브 동기화 서버 (v2: 바뀐 것만 주고받기, 대용량 분할 저장)
 * 1) 아래 PASSWORD 를 우리집만 아는 값으로 바꾸고 저장
 * 2) 배포 > 새 배포 > 유형: 웹 앱 / 실행: 나 / 액세스: 모든 사용자 > 배포
 * 3) 나온 웹 앱 URL(.../exec)을 앱 설정 > 동기화 주소에 붙여넣기
 * 데이터는 내 구글 드라이브의 '아인이네책벌레_데이터' 폴더에 저장됩니다.
 */
const PASSWORD = '여기에-비밀번호-입력';
const FOLDER_NAME = '아인이네책벌레_데이터';
const COLLECTIONS = ['children', 'books', 'logs', 'journals', 'tests'];
const CHUNK = 2 * 1024 * 1024; // 글자 200만 자씩 나눠 저장 (파일당 10MB 제한 대비)

function doGet() {
  return json_({ ok: true, msg: '아인이네 책벌레 동기화 서버가 동작 중입니다.' });
}

function doPost(e) {
  const req0 = JSON.parse(e.postData.contents || '{}');
  if (req0.action === 'lookup') { // 책 정보 검색 (알라딘) - 동기화 잠금 없이 처리
    if (String(req0.token || '') !== String(PASSWORD)) return json_({ ok: false, error: '비밀번호가 맞지 않아요' });
    try { return json_({ ok: true, items: lookup_(req0) }); } catch (err) { return json_({ ok: false, error: String(err) }); }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const req = req0;
    if (String(req.token || '') !== String(PASSWORD)) return json_({ ok: false, error: '비밀번호가 맞지 않아요' });
    const nowMs = Date.now();
    const since = req.v === 2 ? (req.since || 0) : 0;
    const incomingAll = req.v === 2 ? (req.changes || {}) : (req.db || {});
    const out = { ok: true, now: nowMs, changes: {} };
    COLLECTIONS.forEach(function (c) {
      let data = read_(c) || [];
      const incoming = incomingAll[c] || [];
      const accepted = {};
      if (incoming.length) {
        const idx = {};
        data.forEach(function (r, i) { idx[r.id] = i; });
        let changed = false;
        incoming.forEach(function (r) {
          const i = idx[r.id];
          const o = i == null ? null : data[i];
          if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) {
            r.sv = nowMs;
            if (i == null) { idx[r.id] = data.length; data.push(r); } else data[i] = r;
            accepted[r.id] = true; changed = true;
          }
        });
        if (changed) write_(c, data);
      }
      out.changes[c] = data.filter(function (r) { return (r.sv || 0) > since && !accepted[r.id]; });
    });
    let shared = read_('shared') || null;
    const inShared = req.v === 2 ? req.shared : (req.db && req.db.shared);
    if (inShared && (!shared || (inShared.updatedAt || 0) > (shared.updatedAt || 0))) { shared = inShared; write_('shared', shared); }
    out.shared = shared;
    if (req.v !== 2) { // 예전 버전 앱 호환
      const db = { version: 1, shared: shared || {} };
      COLLECTIONS.forEach(function (c) { db[c] = read_(c) || []; });
      return json_({ ok: true, db: db });
    }
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
function part_(f, name) { const it = f.getFilesByName(name); return it.hasNext() ? it.next() : null; }
function read_(c) {
  const f = folder_();
  let s = '';
  for (let i = 0; ; i++) {
    const file = part_(f, c + '.' + i + '.json');
    if (!file) break;
    s += file.getBlob().getDataAsString('UTF-8');
  }
  if (!s) return null;
  try { return JSON.parse(s); } catch (err) { return null; }
}
function write_(c, obj) {
  const f = folder_();
  const s = JSON.stringify(obj);
  const n = Math.max(1, Math.ceil(s.length / CHUNK));
  for (let i = 0; i < n; i++) {
    const chunk = s.substr(i * CHUNK, CHUNK);
    const name = c + '.' + i + '.json';
    const file = part_(f, name);
    if (file) file.setContent(chunk); else f.createFile(name, chunk, 'application/json');
  }
  for (let i = n; ; i++) { const extra = part_(f, c + '.' + i + '.json'); if (!extra) break; extra.setTrashed(true); }
}
/* ---------- 책 정보 검색: 알라딘 검색 결과에서 제목·저자·출판사·표지·ISBN·쪽수 ---------- */
function lookup_(req) {
  const opt = { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0' } };
  if (req.itemId) { // 선택한 책의 상세정보 (ISBN·쪽수)
    const ph = UrlFetchApp.fetch('https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=' + encodeURIComponent(req.itemId), opt).getContentText('UTF-8');
    const pm = ph.match(/(\d{2,4})쪽/), im = ph.match(/ISBN\s*:?\s*(97[89]\d{10})/);
    return [{ itemId: req.itemId, pages: pm ? +pm[1] : null, isbn: im ? im[1] : '' }];
  }
  const q = String(req.q || '').trim();
  if (!q) return [];
  const html = UrlFetchApp.fetch('https://www.aladin.co.kr/search/wsearchresult.aspx?SearchTarget=All&SearchWord=' + encodeURIComponent(q), opt).getContentText('UTF-8');
  const parts = html.split('<div class="ss_book_box"').slice(1, 11);
  const items = parts.map(function (p) {
    const g = function (re) { const m = p.match(re); return m ? m[1] : ''; };
    const title = clean_(g(/class="bo3">([\s\S]*?)<\/a>/));
    const sub = clean_(g(/class="ss_f_g2">([\s\S]*?)<\/span>/)).replace(/^-\s*/, '');
    const lis = p.match(/<li>([\s\S]*?)<\/li>/g) || [];
    const infoLi = lis.filter(function (l) { return /AuthorSearch|PublisherSearch|\(지은이\)|(19|20)\d{2}년/.test(l) && l.indexOf('class="bo3"') < 0; })[0] || '';
    const info = infoLi ? clean_(infoLi).split('|').map(function (x) { return x.trim(); }) : [];
    return {
      itemId: g(/itemId="(\d+)"/),
      title: title, subtitle: sub,
      kindHint: g(/class="tit_category">\[([^\]]+)\]/),
      author: (info[0] || '').replace(/\((지은이|글|그림|옮긴이|엮은이|저자)[^)]*\)/g, '').replace(/\s+,/g, ',').trim(),
      publisher: info[1] || '',
      year: ((info.join(' ').match(/(19|20)\d{2}/) || [])[0]) || '',
      cover: g(/<img src="(https:\/\/image\.aladin\.co\.kr\/product\/[^"]+)"/),
      isbn: g(/chkCart\.([0-9X]{10,13})"/),
    };
  }).filter(function (x) { return x.title && (!x.kindHint || /도서|eBook|전자책/.test(x.kindHint)); });
  if (req.pages && items.length) {
    const it = items[0];
    try {
      const ph = UrlFetchApp.fetch('https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=' + it.itemId, opt).getContentText('UTF-8');
      const m = ph.match(/(\d{2,4})쪽/); if (m) it.pages = +m[1];
    } catch (err) {}
  }
  return items;
}
function clean_(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** (선택) 기록을 구글 시트로 보고 싶을 때: 편집기에서 이 함수를 선택해 ▶ 실행 */
function exportToSheet() {
  const kids = {}; (read_('children') || []).filter(function (k) { return !k.deleted; }).forEach(function (k) { kids[k.id] = k.name; });
  const books = {}; (read_('books') || []).filter(function (b) { return !b.deleted; }).forEach(function (b) { books[b.id] = b; });
  const AREA = { listen: '흘려듣기', focus: '집중듣기', enread: '영어책 읽기', koread: '한글책 읽기', other: '기타' };
  const rows = [['날짜', '아이', '영역', '제목', '단계', '시간(분)', '횟수', '메모']];
  (read_('logs') || []).filter(function (l) { return !l.deleted; }).sort(function (x, y) { return x.date < y.date ? -1 : 1; }).forEach(function (l) {
    const b = books[l.bookId];
    rows.push([l.date, kids[l.childId] || '', AREA[l.area] || l.area, b ? b.title : (l.title || ''), b ? (b.j || b.jd || '') : '', l.minutes || 0, l.count || 1, l.memo || '']);
  });
  const ss = SpreadsheetApp.create('아인이네책벌레_기록_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd'));
  ss.getActiveSheet().getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  Logger.log(ss.getUrl());
}
