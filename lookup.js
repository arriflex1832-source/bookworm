/* 책 정보 조회 + 바코드 스캐너 */
'use strict';

const ISBN = {
  clean: s => String(s || '').replace(/[^0-9Xx]/g, '').toUpperCase(),
  valid13(s) {
    if (!/^\d{13}$/.test(s)) return false;
    const sum = s.split('').slice(0, 12).reduce((a, d, i) => a + (+d) * (i % 2 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === +s[12];
  },
  to13(s) {
    s = ISBN.clean(s);
    if (s.length === 13) return s;
    if (s.length !== 10) return s;
    const core = '978' + s.slice(0, 9);
    const sum = core.split('').reduce((a, d, i) => a + (+d) * (i % 2 ? 3 : 1), 0);
    return core + ((10 - (sum % 10)) % 10);
  },
  isBook: s => /^97[89]\d{10}$/.test(s),
  isKorean: s => /^979(11|12)|^97889/.test(s),
};

function tfetch(url, opt = {}, ms = 7000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  return fetch(url, { ...opt, signal: ac.signal }).finally(() => clearTimeout(t));
}

const EDITION_RE = /\s*\((?:[^()]*?(?:Paperback|Hardcover|Board Book|양장|반양장|무선|미국판|영국판|개정판|특별판|보급판|International|Edition|Library Binding|Mass Market)[^()]*)\)\s*$/i;
const Lookup = {
  async byIsbn(isbn) {
    isbn = ISBN.to13(isbn);
    const jobs = [this.kakao('isbn', isbn), this.aladin(isbn, true), this.openLibrary(isbn)];
    if (Store.db.shared.googleKey) jobs.push(this.google(`isbn:${isbn}`));
    const results = await Promise.allSettled(jobs);
    const found = results.filter(r => r.status === 'fulfilled' && r.value && r.value[0]).map(r => r.value[0]);
    if (!found.length) return null;
    const pick = k => (found.find(f => f[k]) || {})[k] || '';
    return {
      isbn, title: pick('title'), author: pick('author'), publisher: pick('publisher'),
      cover: pick('cover'), pages: +pick('pages') || null, year: pick('year'),
      source: found.map(f => f.source).join('+'),
    };
  },
  async byTitle(q) {
    const jobs = [this.kakao('title', q), this.aladin(q, false), this.openLibrarySearch(q)];
    if (Store.db.shared.googleKey) jobs.push(this.google(`intitle:${q}`));
    const results = await Promise.allSettled(jobs);
    const list = [];
    const seen = new Set();
    results.forEach(r => (r.status === 'fulfilled' ? r.value || [] : []).forEach(b => {
      const key = b.isbn || (b.title + b.author).toLowerCase();
      if (!seen.has(key)) { seen.add(key); list.push(b); }
    }));
    return list.slice(0, 24);
  },
  /* 알라딘 검색 (구글 동기화 서버를 거쳐서 조회 - 키 필요 없음, 한글책·원서 모두) */
  async aladin(q, pages) {
    const L = Store.local;
    if (!L.syncUrl) return [];
    const r = await tfetch(L.syncUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'lookup', token: L.syncToken || '', q, pages }) }, 20000);
    const d = await r.json();
    if (!d.ok) return [];
    return (d.items || []).map(x => ({
      isbn: /^[0-9X]{10,13}$/.test(x.isbn || '') ? ISBN.to13(x.isbn) : '',
      title: (x.title || '').replace(EDITION_RE, '').trim(), author: x.author, publisher: x.publisher,
      cover: x.cover, pages: x.pages || null, year: x.year, source: '알라딘', itemId: x.itemId,
    }));
  },
  async aladinDetail(itemId) {
    const L = Store.local;
    if (!L.syncUrl || !itemId) return null;
    try {
      const r = await tfetch(L.syncUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'lookup', token: L.syncToken || '', itemId }) }, 15000);
      const d = await r.json();
      return d.ok && d.items && d.items[0] ? d.items[0] : null;
    } catch (_) { return null; }
  },
  async kakao(target, q) {
    const key = Store.db.shared.kakaoKey;
    if (!key) return [];
    const r = await tfetch(`https://dapi.kakao.com/v3/search/book?target=${target}&size=10&query=${encodeURIComponent(q)}`, { headers: { Authorization: 'KakaoAK ' + key } });
    if (!r.ok) return [];
    const d = await r.json();
    return (d.documents || []).map(x => ({
      isbn: (x.isbn || '').split(' ').find(s => s.length === 13) || ISBN.to13((x.isbn || '').split(' ')[0] || ''),
      title: x.title, author: (x.authors || []).join(', '), publisher: x.publisher,
      cover: x.thumbnail, year: (x.datetime || '').slice(0, 4), source: '카카오',
    }));
  },
  async google(q) {
    const key = Store.db.shared.googleKey;
    const r = await tfetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=10${key ? '&key=' + key : ''}`);
    if (!r.ok) return [];
    const d = await r.json();
    return (d.items || []).map(it => {
      const v = it.volumeInfo || {};
      const ids = v.industryIdentifiers || [];
      return {
        isbn: (ids.find(i => i.type === 'ISBN_13') || {}).identifier || '',
        title: v.title + (v.subtitle && v.title.length < 30 ? ': ' + v.subtitle : ''), author: (v.authors || []).join(', '),
        publisher: v.publisher || '', pages: v.pageCount || null, year: (v.publishedDate || '').slice(0, 4),
        cover: ((v.imageLinks || {}).thumbnail || '').replace('http://', 'https://'), source: '구글',
      };
    });
  },
  async openLibrary(isbn) {
    const r = await tfetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    if (!r.ok) return [];
    const d = await r.json();
    const b = d['ISBN:' + isbn];
    if (!b) return [];
    return [{
      isbn, title: b.title, author: (b.authors || []).map(a => a.name).join(', '),
      publisher: (b.publishers || []).map(p => p.name).join(', '), pages: b.number_of_pages || null,
      cover: (b.cover && (b.cover.medium || b.cover.small)) || '', year: (b.publish_date || '').slice(-4), source: '오픈라이브러리',
    }];
  },
  async openLibrarySearch(q) {
    if (/[가-힣]/.test(q)) return [];
    const r = await tfetch(`https://openlibrary.org/search.json?title=${encodeURIComponent(q)}&limit=8&fields=title,author_name,isbn,number_of_pages_median,cover_i,first_publish_year,publisher`);
    if (!r.ok) return [];
    const d = await r.json();
    return (d.docs || []).map(x => ({
      isbn: ((x.isbn || []).find(i => i.length === 13 && i.startsWith('978')) || ''),
      title: x.title, author: (x.author_name || []).slice(0, 2).join(', '), publisher: (x.publisher || [])[0] || '',
      pages: x.number_of_pages_median || null, year: x.first_publish_year || '',
      cover: x.cover_i ? `https://covers.openlibrary.org/b/id/${x.cover_i}-M.jpg` : '', source: '오픈라이브러리',
    }));
  },
};

/* ---------- 바코드 스캐너 ---------- */
const Scanner = {
  stream: null, raf: null, reader: null, active: false, lastCode: '', lastAt: 0, detector: null,

  async start(video, onCode) {
    this.stop();
    this.active = true;
    const constraints = { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false };
    const fire = code => {
      const t = Date.now();
      if (code === this.lastCode && t - this.lastAt < 2500) return;
      this.lastCode = code; this.lastAt = t;
      beep();
      onCode(code);
    };
    let useNative = false;
    if ('BarcodeDetector' in window) {
      try {
        const fmts = await BarcodeDetector.getSupportedFormats();
        if (fmts.includes('ean_13')) { this.detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'code_128'] }); useNative = true; }
      } catch (_) {}
    }
    if (useNative) {
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      video.srcObject = this.stream;
      video.setAttribute('playsinline', ''); video.muted = true;
      await video.play();
      const loop = async () => {
        if (!this.active) return;
        try {
          const codes = await this.detector.detect(video);
          if (codes && codes[0]) fire(codes[0].rawValue);
        } catch (_) {}
        this.raf = setTimeout(loop, 180);
      };
      loop();
    } else {
      if (!window.ZXing) throw new Error('스캐너 라이브러리를 불러오지 못했어요');
      const hints = new Map();
      hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.CODE_128]);
      hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
      this.reader = new ZXing.BrowserMultiFormatReader(hints, 250);
      video.setAttribute('playsinline', ''); video.muted = true;
      await this.reader.decodeFromConstraints(constraints, video, (result) => {
        if (result && this.active) fire(result.getText());
      });
    }
  },
  stop() {
    this.active = false;
    clearTimeout(this.raf);
    if (this.reader) { try { this.reader.reset(); } catch (_) {} this.reader = null; }
    if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
  },
  async torch(on) {
    try {
      const s = this.stream || (this.reader && this.reader.stream);
      const track = s && s.getVideoTracks()[0];
      if (track) await track.applyConstraints({ advanced: [{ torch: on }] });
    } catch (_) {}
  },
  /* 사진 파일에서 바코드 읽기 (카메라 미리보기가 안 될 때 대안) */
  async fromFile(file) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = img.width * scale; c.height = img.height * scale;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    if ('BarcodeDetector' in window) {
      try { const d = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] }); const r = await d.detect(c); if (r[0]) return r[0].rawValue; } catch (_) {}
    }
    if (window.ZXing) {
      const hints = new Map();
      hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
      hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A]);
      const reader = new ZXing.MultiFormatReader(); reader.setHints(hints);
      for (const rot of [0, 90]) {
        try {
          let cv = c;
          if (rot) { cv = document.createElement('canvas'); cv.width = c.height; cv.height = c.width; const g = cv.getContext('2d'); g.translate(cv.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); }
          const src = new ZXing.HTMLCanvasElementLuminanceSource(cv);
          const bmp = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(src));
          return reader.decode(bmp).getText();
        } catch (_) {}
      }
    }
    return null;
  },
};

let _audioCtx;
function beep() {
  try {
    _audioCtx = _audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = _audioCtx.createOscillator(), g = _audioCtx.createGain();
    o.frequency.value = 1250; g.gain.value = 0.08;
    o.connect(g); g.connect(_audioCtx.destination);
    o.start(); o.stop(_audioCtx.currentTime + 0.09);
  } catch (_) {}
  try { navigator.vibrate && navigator.vibrate(60); } catch (_) {}
}
