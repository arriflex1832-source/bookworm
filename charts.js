/* 간단한 SVG 차트 (오프라인 동작, 외부 라이브러리 없음) */
'use strict';

const Charts = {
  /* 누적 막대: rows=[{label, values:{key:num}}], keys=[{id,color,name}] */
  stacked(rows, keys, opt = {}) {
    const W = opt.width || 640, H = opt.height || 220, padL = 40, padB = 26, padT = 12, padR = 8;
    const totals = rows.map(r => keys.reduce((s, k) => s + (r.values[k.id] || 0), 0));
    let max = Math.max(1, ...totals);
    const step = niceStep(max / 4); max = Math.ceil(max / step) * step;
    const cw = (W - padL - padR) / Math.max(1, rows.length);
    const bw = Math.max(2, Math.min(38, cw * 0.66));
    const y = v => padT + (H - padT - padB) * (1 - v / max);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">`;
    for (let v = 0; v <= max; v += step) {
      s += `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`;
      s += `<text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" class="ax">${opt.fmtY ? opt.fmtY(v) : v}</text>`;
    }
    const every = Math.ceil(rows.length / (opt.maxLabels || 16));
    rows.forEach((r, i) => {
      const x = padL + cw * i + (cw - bw) / 2;
      let acc = 0;
      keys.forEach(k => {
        const v = r.values[k.id] || 0; if (!v) return;
        const y1 = y(acc + v), h = y(acc) - y1;
        s += `<rect x="${x}" y="${y1}" width="${bw}" height="${Math.max(0, h)}" fill="${k.color}" rx="2"><title>${esc(r.label)} ${esc(k.name)}: ${opt.fmtTip ? opt.fmtTip(v) : v}</title></rect>`;
        acc += v;
      });
      if (i % every === 0) s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" class="ax">${esc(r.label)}</text>`;
    });
    if (opt.goal) s += `<line x1="${padL}" x2="${W - padR}" y1="${y(opt.goal)}" y2="${y(opt.goal)}" class="goal"/><text x="${W - padR}" y="${y(opt.goal) - 4}" text-anchor="end" class="ax goal-t">목표</text>`;
    return s + '</svg>';
  },

  /* 가로 막대: items=[{label, value, color, sub, mark}] */
  hbars(items, opt = {}) {
    const max = Math.max(1, ...items.map(i => Math.max(i.value, i.mark || 0)));
    return `<div class="hbars">${items.map(i => `
      <div class="hbar-row">
        <span class="hbar-l">${esc(i.label)}</span>
        <span class="hbar-track">
          <span class="hbar-fill" style="width:${(i.value / max * 100).toFixed(1)}%;background:${i.color || 'var(--brand)'}"></span>
          ${i.mark != null ? `<span class="hbar-mark" style="left:${(i.mark / max * 100).toFixed(1)}%" title="권장"></span>` : ''}
        </span>
        <span class="hbar-v">${opt.fmt ? opt.fmt(i.value) : i.value}${i.sub ? `<small> ${esc(i.sub)}</small>` : ''}</span>
      </div>`).join('')}</div>`;
  },

  /* 도넛: items=[{label,value,color}] */
  donut(items, opt = {}) {
    const total = items.reduce((s, i) => s + i.value, 0);
    const R = 52, r = 32, C = 60;
    let a0 = -Math.PI / 2, s = `<svg viewBox="0 0 120 120" class="donut">`;
    if (!total) s += `<circle cx="60" cy="60" r="${(R + r) / 2}" fill="none" stroke="#e5e7eb" stroke-width="${R - r}"/>`;
    items.filter(i => i.value > 0).forEach(i => {
      const a1 = a0 + (i.value / total) * Math.PI * 2;
      if (i.value === total) {
        s += `<circle cx="60" cy="60" r="${(R + r) / 2}" fill="none" stroke="${i.color}" stroke-width="${R - r}"/>`;
      } else {
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad, a) => `${C + rad * Math.cos(a)},${C + rad * Math.sin(a)}`;
        s += `<path d="M${p(R, a0)} A${R},${R} 0 ${large} 1 ${p(R, a1)} L${p(r, a1)} A${r},${r} 0 ${large} 0 ${p(r, a0)}Z" fill="${i.color}"><title>${esc(i.label)}: ${i.value}</title></path>`;
      }
      a0 = a1;
    });
    s += `<text x="60" y="58" text-anchor="middle" class="donut-n">${opt.center ?? total}</text><text x="60" y="74" text-anchor="middle" class="donut-s">${esc(opt.centerSub || '')}</text></svg>`;
    const legend = items.filter(i => i.value > 0).map(i => `<li><i style="background:${i.color}"></i>${esc(i.label)} <b>${opt.fmt ? opt.fmt(i.value) : i.value}</b> <small>${total ? Math.round(i.value / total * 100) : 0}%</small></li>`).join('');
    return `<div class="donut-wrap">${s}<ul class="legend">${legend || '<li class="muted">기록 없음</li>'}</ul></div>`;
  },

  /* 연간 잔디(히트맵): map {ymd: minutes} */
  heatmap(map, endDate, opt = {}) {
    const days = opt.days || 371;
    const end = parseYmd(endDate);
    const start = new Date(end); start.setDate(start.getDate() - days + 1);
    start.setDate(start.getDate() - start.getDay());
    const cell = 11, gap = 2;
    const weeks = Math.ceil((end - start) / 86400000 / 7) + 1;
    const W = 24 + weeks * (cell + gap), H = 16 + 7 * (cell + gap);
    const lv = v => !v ? 0 : v < 30 ? 1 : v < 90 ? 2 : v < 180 ? 3 : 4;
    const colors = ['#eef1ef', '#c6e9d6', '#86d1a8', '#3fae76', '#1f7a50'];
    let s = `<svg viewBox="0 0 ${W} ${H}" class="heat">`;
    ['', '월', '', '수', '', '금', ''].forEach((t, i) => { if (t) s += `<text x="0" y="${16 + i * (cell + gap) + 9}" class="ax">${t}</text>`; });
    let lastM = -1;
    for (let d = new Date(start), i = 0; d <= end; d.setDate(d.getDate() + 1), i++) {
      const w = Math.floor(i / 7), dow = d.getDay();
      const key = ymd(d), v = map[key] || 0;
      const x = 24 + w * (cell + gap), y = 16 + dow * (cell + gap);
      if (d.getDate() <= 7 && dow === 0 && d.getMonth() !== lastM) { lastM = d.getMonth(); s += `<text x="${x}" y="10" class="ax">${d.getMonth() + 1}월</text>`; }
      s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${colors[lv(v)]}"><title>${key} ${v ? fmtMin(v) : '기록 없음'}</title></rect>`;
    }
    return s + '</svg>';
  },

  /* 꺾은선(레벨 변화 등): pts=[{label, value}] */
  line(pts, opt = {}) {
    const W = opt.width || 640, H = opt.height || 180, padL = 52, padB = 26, padT = 14, padR = 14;
    if (!pts.length) return '<p class="muted">기록이 없어요</p>';
    const min = opt.min ?? Math.min(...pts.map(p => p.value)), max = opt.max ?? Math.max(...pts.map(p => p.value));
    const span = Math.max(1, max - min);
    const x = i => padL + (pts.length === 1 ? (W - padL - padR) / 2 : (W - padL - padR) * i / (pts.length - 1));
    const y = v => padT + (H - padT - padB) * (1 - (v - min) / span);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart">`;
    (opt.yTicks || []).forEach(t => { s += `<line x1="${padL}" x2="${W - padR}" y1="${y(t.v)}" y2="${y(t.v)}" class="grid"/><text x="${padL - 6}" y="${y(t.v) + 4}" text-anchor="end" class="ax">${esc(t.label)}</text>`; });
    s += `<polyline fill="none" stroke="${opt.color || 'var(--brand)'}" stroke-width="2.5" points="${pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}"/>`;
    pts.forEach((p, i) => {
      s += `<circle cx="${x(i)}" cy="${y(p.value)}" r="4.5" fill="#fff" stroke="${opt.color || 'var(--brand)'}" stroke-width="2.5"><title>${esc(p.label)} ${esc(p.tip || '')}</title></circle>`;
      s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="ax">${esc(p.label)}</text>`;
    });
    return s + '</svg>';
  },

  ring(pct, color, size = 64, label = '') {
    const r = (size - 8) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="ring">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#eceeed" stroke-width="7"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      <text x="50%" y="54%" text-anchor="middle" dominant-baseline="middle" class="ring-t">${label}</text></svg>`;
  },
};

function niceStep(x) {
  if (x <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
