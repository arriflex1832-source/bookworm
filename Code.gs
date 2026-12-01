/**
 * 우리집 책벌레 - 구글 드라이브 동기화 서버
 * 1) 아래 PASSWORD 를 우리집만 아는 값으로 바꾸고 저장
 * 2) 배포 > 새 배포 > 유형: 웹 앱 / 실행: 나 / 액세스: 모든 사용자 > 배포
 * 3) 나온 웹 앱 URL(.../exec)을 앱 설정 > 동기화 주소에 붙여넣기
 * 데이터는 내 구글 드라이브의 '우리집책벌레_데이터.json' 파일 하나에 저장됩니다.
 */
const PASSWORD = '여기에-비밀번호-입력';
const FILE_NAME = '우리집책벌레_데이터.json';
const COLLECTIONS = ['children', 'books', 'logs', 'journals', 'tests'];

function doGet() {
  return json_({ ok: true, msg: '우리집 책벌레 동기화 서버가 동작 중입니다.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const req = JSON.parse(e.postData.contents || '{}');
    if (String(req.token || '') !== String(PASSWORD)) return json_({ ok: false, error: '비밀번호가 맞지 않아요' });
    const file = getFile_();
    let server = {};
    try { server = JSON.parse(file.getBlob().getDataAsString('UTF-8') || '{}'); } catch (err) { server = {}; }
    const merged = merge_(server, req.db || {});
    file.setContent(JSON.stringify(merged));
    return json_({ ok: true, db: merged, at: new Date().toISOString() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function merge_(a, b) {
  const out = { version: 1 };
  COLLECTIONS.forEach(function (c) {
    const m = {};
    (a[c] || []).forEach(function (r) { m[r.id] = r; });
    (b[c] || []).forEach(function (r) { const o = m[r.id]; if (!o || (r.updatedAt || 0) > (o.updatedAt || 0)) m[r.id] = r; });
    out[c] = Object.keys(m).map(function (k) { return m[k]; });
  });
  const sa = a.shared || {}, sb = b.shared || {};
  out.shared = (sb.updatedAt || 0) > (sa.updatedAt || 0) ? sb : sa;
  return out;
}

function getFile_() {
  const it = DriveApp.getFilesByName(FILE_NAME);
  if (it.hasNext()) return it.next();
  return DriveApp.createFile(FILE_NAME, '{}', 'application/json');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** (선택) 기록을 구글 시트로 보고 싶을 때: 편집기에서 이 함수를 선택해 ▶ 실행 */
function exportToSheet() {
  const db = JSON.parse(getFile_().getBlob().getDataAsString('UTF-8') || '{}');
  const kids = {}; (db.children || []).filter(function (k) { return !k.deleted; }).forEach(function (k) { kids[k.id] = k.name; });
  const books = {}; (db.books || []).filter(function (b) { return !b.deleted; }).forEach(function (b) { books[b.id] = b; });
  const AREA = { listen: '흘려듣기', focus: '집중듣기', enread: '영어책 읽기', koread: '한글책 읽기', other: '기타' };
  const rows = [['날짜', '아이', '영역', '제목', '단계', '시간(분)', '횟수', '메모']];
  (db.logs || []).filter(function (l) { return !l.deleted; }).sort(function (x, y) { return x.date < y.date ? -1 : 1; }).forEach(function (l) {
    const b = books[l.bookId];
    rows.push([l.date, kids[l.childId] || '', AREA[l.area] || l.area, b ? b.title : (l.title || ''), b ? (b.j || b.jd || '') : '', l.minutes || 0, l.count || 1, l.memo || '']);
  });
  const ss = SpreadsheetApp.create('우리집책벌레_기록_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd'));
  ss.getActiveSheet().getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  Logger.log(ss.getUrl());
}
