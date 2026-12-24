'use strict';
// Học qua phim: mọi nội dung nằm trong data/*.json (tạo bằng tools/build.py),
// tiến độ của người học chỉ lưu trong localStorage của trình duyệt.

const $ = id => document.getElementById(id);
const app = $('app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let LESSONS = [], SEEN = {};
const PHRASES = new Map();   // id -> { p, lesson, si } theo đúng thứ tự dạy

// ---------- Tiến độ ----------
const STORE = 'learn-progress';
const STEPS = [1, 3, 7, 16, 35];   // số ngày tới lần ôn kế tiếp
let state = { srs: {}, done: {}, drafts: {} };
try { state = { ...state, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch (e) { console.warn('Không đọc được tiến độ', e); }
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { console.warn('Không lưu được tiến độ', e); }
  showDue();
}
function dayKey(plus = 0) {
  const d = new Date(); d.setDate(d.getDate() + plus);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const due = () => Object.keys(state.srs).filter(id => PHRASES.has(id) && state.srs[id].due <= dayKey());
function meet(id) { if (!state.srs[id]) { state.srs[id] = { b: 0, due: dayKey(STEPS[0]) }; save(); } }
function reviewed(id, ok) {
  const r = state.srs[id]; if (!r) return;
  r.b = ok ? Math.min(r.b + 1, STEPS.length - 1) : 0;
  r.due = dayKey(STEPS[r.b]);
  save();
}
function showDue() { const n = due().length; $('navReview').innerHTML = 'Ôn hôm nay' + (n ? ` <b>${n}</b>` : ''); }

// ---------- Câu có {cụm từ} ----------
const parts = s => s.split(/\{([^{}]+)\}/);                    // chỉ số lẻ là phần cần học
const plain = s => parts(s).map((x, i) => i % 2 ? x.split('|')[0] : x).join('');
const marked = s => parts(s).map((x, i) => i % 2 ? `<mark>${esc(x.split('|')[0])}</mark>` : esc(x)).join('');
const answers = s => parts(s).filter((_, i) => i % 2).map(x => x.split('|'));

// ---------- So câu trả lời ----------
function norm(s) {
  return ' ' + s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\bcan't\b/g, 'can not').replace(/\bcannot\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/n't\b/g, ' not')
    .replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ll\b/g, ' will').replace(/'ve\b/g, ' have')
    .replace(/\blet's\b/g, 'let us').replace(/'s been\b/g, ' has been').replace(/'s\b/g, ' is')
    .replace(/\bwanna\b/g, 'want to').replace(/\bgonna\b/g, 'going to')
    .replace(/\b(okay|all right|alright)\b/g, 'ok').replace(/'/g, '').replace(/\s+/g, ' ').trim();
}
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
const same = (typed, options) => options.some(o => norm(o) === norm(typed));
const close = (typed, options) => options.some(o => norm(o).length > 3 && distance(norm(o), norm(typed)) <= 2);

// ---------- Âm thanh ----------
const canSpeak = 'speechSynthesis' in window;
let voice = null;
function pickVoice() {
  const v = speechSynthesis.getVoices().filter(x => /^en/i.test(x.lang));
  voice = v.find(x => /en[-_]US/i.test(x.lang) && /natural|google|samantha|aria|jenny/i.test(x.name)) || v.find(x => /en[-_]US/i.test(x.lang)) || v[0] || null;
}
if (canSpeak) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text, rate = 0.9) {
  if (!canSpeak) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = rate; if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
const sayBtn = (text, label = '🔊', rate = '') => canSpeak ? `<button class="say" data-say="${esc(text)}" data-rate="${rate}" aria-label="Nghe: ${esc(text)}">${label}</button>` : '';

// ---------- Video đã gắn ở trang tra phụ đề (chỉ có trên máy đã gắn) ----------
const videos = new Map();
const idb = new Promise(res => {
  // Giữ đúng phiên bản và cấu trúc của ../index.html vì hai trang dùng chung kho này
  let r; try { r = indexedDB.open('movie-corpus', 3); } catch (e) { return res(null); }
  r.onupgradeneeded = ev => {
    const db = r.result;
    if (ev.oldVersion < 2 && db.objectStoreNames.contains('files')) db.deleteObjectStore('files');
    if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
    if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos');
  };
  r.onsuccess = () => res(r.result); r.onerror = () => res(null);
});
async function findVideos() {
  const db = await idb; if (!db || !window.showOpenFilePicker) return;
  await Promise.all([...new Set(LESSONS.map(l => l.file))].map(key => new Promise(res => {
    const q = db.transaction('videos').objectStore('videos').get(key);
    q.onsuccess = () => { if (q.result) videos.set(key, { handle: q.result }); res(); };
    q.onerror = () => res();
  })));
}
const filmBtn = (lesson, sec) => videos.has(lesson.file) ? `<button class="say" data-film="${esc(lesson.file)}" data-sec="${sec}">🎬 Xem đoạn này</button>` : '';
async function playFilm(key, sec) {
  const v = videos.get(key), el = $('pv');
  try {
    if (!v.url) {
      if (await v.handle.queryPermission({ mode: 'read' }) !== 'granted' && await v.handle.requestPermission({ mode: 'read' }) !== 'granted') return;
      v.url = URL.createObjectURL(await v.handle.getFile());
    }
  } catch (e) { alertBox('Không mở được video. Bạn gắn lại video ở trang tra phụ đề nhé.'); return; }
  if (el.dataset.key !== key) { el.src = v.url; el.dataset.key = key; }
  $('ptitle').textContent = mmss(sec); $('player').hidden = false;
  const go = () => { el.currentTime = Math.max(0, sec + +(localStorage.getItem('offset:' + key) || 0) - 1); el.play().catch(() => {}); };
  el.readyState >= 1 ? go() : el.addEventListener('loadedmetadata', go, { once: true });
}
function alertBox(text) { $('ptitle').textContent = text; $('player').hidden = false; }
$('pclose').onclick = () => { $('pv').pause(); $('player').hidden = true; };

document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-say],[data-film]'); if (!b) return;
  if (b.dataset.film) playFilm(b.dataset.film, +b.dataset.sec);
  else speak(b.dataset.say, +b.dataset.rate || 0.9);
});

// ---------- Gặp lại ----------
const sameEp = (h, l) => h.show === l.show && h.season === l.season && h.episode === l.episode;
const epName = h => `${h.show} ${h.season ? `mùa ${h.season} ` : ''}tập ${h.episode}`;
/** Cụm đã dạy ở buổi trước và xuất hiện lại trong đoạn phim của buổi này. */
function metAgain(lesson, si) {
  const s = lesson.sessions[si], out = [];
  for (const [id, e] of PHRASES) {
    if (e.lesson === lesson && e.si >= si) break;            // PHRASES xếp theo thứ tự dạy
    const hit = SEEN[id].find(h => sameEp(h, lesson) && h.t >= s.from && h.t <= s.to);
    if (hit) out.push({ ...e, id, hit });
  }
  return out.slice(-6);
}
/** Lần xuất hiện ở tập trước, khi cụm này chưa được dạy. */
function metBefore(id, lesson) {
  return SEEN[id].find(h => h.show === lesson.show && (h.season < lesson.season || (h.season === lesson.season && h.episode < lesson.episode)));
}
const taughtAt = (e, lesson) => (e.lesson === lesson ? '' : `${epName(e.lesson)}, phần ${e.lesson.part}, `) + `buổi ${e.si + 1}`;

// ---------- Trang ----------
const lessonUrl = l => `#/${l.id}`;
const sessionUrl = (l, si) => `#/${l.id}/${si + 1}`;
const EX = [
  ['guess', 'Đoán nghĩa', 'Đọc cảnh phim, chọn nghĩa đúng'],
  ['listen', 'Nghe và điền', 'Nghe câu trong phim, gõ phần còn thiếu'],
  ['cloze', 'Đổi bối cảnh', 'Dùng cụm từ trong tình huống mới'],
  ['choose', 'Chọn cụm hợp cảnh', 'Phân biệt các cụm dễ lẫn'],
  ['reverse', 'Dịch ngược', 'Đọc tiếng Việt, gõ câu tiếng Anh'],
  ['talk', 'Phản xạ hội thoại', 'Đáp lại một tình huống có thật'],
  ['write', 'Kể chuyện của bạn', 'Viết 3–5 câu với các cụm vừa học'],
];
const doneKey = (l, si, ex) => `${l.id}/${si + 1}/${ex}`;
const doneCount = (l, si) => EX.filter(([k]) => state.done[doneKey(l, si, k)]).length;
const crumbs = (...links) => `<p class="small muted">${links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join(' › ')}</p>`;

function home() {
  const n = due().length, known = Object.keys(state.srs).length;
  app.innerHTML = `<h1>Mỗi phim hai phần, mỗi buổi mười cụm từ</h1>
    ${known ? `<div class="card"><h3>${n ? `Hôm nay có ${n} cụm cần ôn` : 'Hôm nay không có cụm nào cần ôn'}</h3>
      <p class="muted">Bạn đang học ${known} cụm.</p>${n ? '<a class="btn" href="#/review">Ôn ngay</a>' : ''}</div>`
    : '<p>Chọn một phần phim để bắt đầu. Học thẻ từ trước, rồi làm bài tập từ dễ đến khó.</p>'}
    ${[...new Set(LESSONS.map(l => l.show))].map(show => `<h2>${esc(show)}</h2><ul class="list">${LESSONS.filter(l => l.show === show).map(l => {
      const total = l.sessions.length * EX.length, d = l.sessions.reduce((a, _, i) => a + doneCount(l, i), 0);
      return `<li><a class="item" href="${lessonUrl(l)}"><b>Mùa ${l.season}, tập ${l.episode} · Phần ${l.part}</b>
        <small>${esc(l.title)} · phút ${mmss(l.from)}–${mmss(l.to)} · ${l.sessions.reduce((a, s) => a + s.phrases.length, 0)} cụm</small>
        <span class="st">${d ? Math.round(d / total * 100) + '%' : ''}</span></a></li>`;
    }).join('')}</ul>`).join('')}
    <h2>Tiến độ của bạn</h2>
    <p class="muted">Tiến độ chỉ lưu trên trình duyệt này. Muốn học tiếp ở máy khác thì tải tệp tiến độ xuống rồi mở ở máy đó.</p>
    <div class="bar"><button class="ghost" id="expP">Tải tiến độ xuống</button><button class="ghost" id="impP">Mở tệp tiến độ</button></div><p id="impMsg" role="status"></p>`;
  $('expP').onclick = () => download(new Blob([JSON.stringify(state)], { type: 'application/json' }), `tien-do-${dayKey()}.json`);
  $('impP').onclick = () => {
    const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
    f.onchange = async () => {
      try {
        const s = JSON.parse(await f.files[0].text());
        if (!s || typeof s.srs !== 'object' || typeof s.done !== 'object') throw new Error('sai định dạng');
        state = { srs: s.srs, done: s.done, drafts: s.drafts || {} }; save(); home(); $('impMsg').textContent = 'Đã mở tiến độ.';
      } catch (e) { $('impMsg').textContent = 'Tệp này không phải tệp tiến độ. Bạn chọn tệp có tên tien-do-….json nhé.'; }
    };
    f.click();
  };
}

function lessonPage(l) {
  app.innerHTML = `${crumbs(['Tất cả phim', '#/'])}
    <h1>${esc(l.show)}, mùa ${l.season} tập ${l.episode} · Phần ${l.part}</h1>
    <p class="muted">${esc(l.title)} · phút ${mmss(l.from)}–${mmss(l.to)}</p>
    <ol class="list">${l.sessions.map((s, i) => `<li><a class="item" href="${sessionUrl(l, i)}"><b>Buổi ${i + 1}. ${esc(s.title)}</b>
      <small>${s.phrases.slice(0, 4).map(p => esc(p.en)).join(', ')}…</small><span class="st">${doneCount(l, i)}/${EX.length} bài</span></a></li>`).join('')}</ol>
    <div class="bar"><a class="btn" href="${lessonUrl(l)}/test">Bài tổng kết 20 câu</a>
      <button class="ghost" id="word">Tải bài tập (Word)</button><button class="ghost" id="excel">Tải danh sách từ (Excel)</button></div>
    <p id="dlMsg" role="status"></p>`;
  $('word').onclick = () => wordFile(l);
  $('excel').onclick = () => excelFile(l).catch(() => { $('dlMsg').textContent = 'Chưa tạo được tệp Excel. Bạn kiểm tra mạng rồi thử lại nhé.'; });
}

function phraseCard(p, l) {
  const before = metBefore(p.id, l);
  return `<details class="phrase"><summary lang="en">${esc(p.en)}</summary><div class="body">
    <p class="vi">${esc(p.vi)} <span class="tag">${esc(p.lv)}</span></p>
    ${before ? `<p class="again small"><b>Từng xuất hiện ở ${esc(epName(before))}, ${mmss(before.t)}</b> (lúc đó chưa học)<br><span lang="en">${esc(before.en)}</span></p>` : ''}
    <div class="film"><p class="small muted">Trong phim, ${mmss(p.t)}. ${esc(p.scene)}</p>
      <p class="en" lang="en">${marked(p.line[0])} ${sayBtn(plain(p.line[0]))} ${filmBtn(l, p.t)}</p><p>${esc(p.line[1])}</p></div>
    <dl><dt>Cách dùng</dt><dd>${esc(p.use)}</dd><div class="warn"><dt>Dễ nhầm</dt><dd>${esc(p.tip)}</dd></div></dl>
    <ul class="ctx">${p.x.map(([c, en, vi]) => `<li><small>${esc(c)}</small><div class="en" lang="en">${marked(en)}</div><div>${esc(vi)}</div>${sayBtn(plain(en))}</li>`).join('')}</ul></div></details>`;
}

function sessionPage(l, si) {
  const s = l.sessions[si], again = metAgain(l, si);
  app.innerHTML = `${crumbs(['Tất cả phim', '#/'], [`Tập ${l.episode}, phần ${l.part}`, lessonUrl(l)])}
    <h1>Buổi ${si + 1}. ${esc(s.title)}</h1><p class="muted">Đoạn phim ${mmss(s.from)}–${mmss(s.to)} · ${s.phrases.length} cụm mới</p>
    <div class="bar"><a class="btn" href="#bai-tap" id="toEx">Tới phần bài tập</a></div>
    ${again.length ? `<section class="again"><h3>Gặp lại</h3><p>Các cụm bạn đã học lại xuất hiện trong đoạn phim này.</p>${again.map(a => `<details class="phrase"><summary lang="en">${esc(a.p.en)}</summary><div class="body">
      <p class="vi">${esc(a.p.vi)}</p><p class="small muted">Học ở ${esc(taughtAt(a, l))}. Lần này ở phút ${mmss(a.hit.t)}:</p>
      <p class="en" lang="en">${esc(a.hit.en)} ${sayBtn(a.hit.en)} ${filmBtn(l, a.hit.t)}</p></div></details>`).join('')}
      <div class="bar"><a class="btn" href="${sessionUrl(l, si)}/again">Làm nhanh ${again.length} câu</a></div></section>` : ''}
    <div class="between"><h2>Cụm từ mới</h2><button class="say" id="openAll">Mở tất cả</button></div>
    <p class="muted">Thử đoán nghĩa trước, rồi bấm vào cụm để xem.</p><div id="words">${s.phrases.map(p => phraseCard(p, l)).join('')}</div>
    <h2 id="bai-tap">Bài tập</h2><ol class="list">${EX.map(([k, name, sub], i) => `<li><a class="item" href="${sessionUrl(l, si)}/${k}"><b>${i + 1}. ${name}</b><small>${sub}</small>
      <span class="st">${state.done[doneKey(l, si, k)] || ''}</span></a></li>`).join('')}</ol>
    ${si + 1 < l.sessions.length ? `<div class="bar"><a class="btn ghost" href="${sessionUrl(l, si + 1)}">Sang buổi ${si + 2}</a></div>` : ''}`;
  $('openAll').onclick = () => {
    const all = [...$('words').children], open = all.some(d => !d.open);
    all.forEach(d => { d.open = open; }); $('openAll').textContent = open ? 'Thu gọn tất cả' : 'Mở tất cả';
  };
  $('toEx').onclick = ev => { ev.preventDefault(); $('bai-tap').scrollIntoView(); };
}

// ---------- Câu hỏi ----------
const clozeQ = (id, en, vi, extra = {}) => ({ kind: 'cloze', id, en, vi, ...extra });
/** Mỗi lần ôn lấy một câu khác với lần trước. */
function freshCloze(id) {
  const { p } = PHRASES.get(id), all = [...p.x.map(x => [x[1], x[2]]), p.g];
  const last = (state.srs[id] || {}).last;
  const i = shuffle(all.map((_, k) => k).filter(k => k !== last))[0];
  if (state.srs[id]) state.srs[id].last = i;
  return clozeQ(id, ...all[i]);
}
function guessQ(p, pool) {
  const wrong = shuffle(pool.filter(o => o.id !== p.id)).slice(0, 3).map(o => o.vi);
  return { kind: 'pick', id: p.id, intro: p.scene, en: p.line[0], ask: `Cụm được tô vàng nghĩa là gì?`, a: p.vi, opts: shuffle([p.vi, ...wrong]), why: p.use };
}
function questions(l, si, ex) {
  const s = l.sessions[si];
  switch (ex) {
    case 'guess': return shuffle(s.phrases).map(p => guessQ(p, s.phrases));
    case 'listen': return shuffle(s.phrases).map(p => clozeQ(p.id, p.line[0], p.line[1], { listen: true, film: filmBtn(l, p.t) }));
    case 'cloze': return shuffle(s.phrases).map(p => clozeQ(p.id, p.g[0], p.g[1]));
    case 'choose': return s.choose.map(c => ({ kind: 'pick', ask: 'Chọn cụm hợp nhất với chỗ trống.', en: c.q, a: c.a, opts: shuffle(c.opts), why: c.why }));
    case 'reverse': return shuffle(s.phrases).map(p => ({ kind: 'reverse', id: p.id, vi: p.r[0], ans: p.r[1], en: p.en }));
    case 'again': return metAgain(l, si).map(a => freshCloze(a.id));
  }
}

/** Chạy một loạt câu; câu sai được hỏi lại ở cuối. */
function run(title, back, list, { onFirst = () => {}, onDone = () => {} } = {}) {
  const queue = [...list], total = list.length; let right = 0, pos = 0;
  const here = location.hash;
  function show() {
    if (pos >= queue.length) {
      onDone(right, total);
      app.innerHTML = `${crumbs(back)}<h1>${right === total ? 'Đúng hết luôn!' : 'Xong rồi!'}</h1><p>Bạn trả lời đúng ngay lần đầu <b>${right}/${total}</b> câu.${right < total ? ' Các câu sai đã được hỏi lại.' : ''}</p>
        <div class="bar"><a class="btn" href="${back[1]}">Quay lại</a><button class="ghost" id="redo">Làm lần nữa</button></div>`;
      $('redo').onclick = route; return;
    }
    const q = queue[pos], retry = pos >= total;
    app.innerHTML = `${crumbs(back)}<h1>${esc(title)}</h1><div class="meter"><i style="width:${pos / queue.length * 100}%"></i></div>
      <p class="small muted">Câu ${pos + 1}/${queue.length}${retry ? ' · hỏi lại câu sai' : ''}</p><div class="card" id="qbox"></div>`;
    const finish = (ok, html, cls = ok ? 'ok' : 'no') => {
      if (location.hash !== here) return;
      if (!retry) { if (ok) right++; onFirst(q, ok); }
      if (!ok) queue.push(q);
      $('qbox').insertAdjacentHTML('beforeend', `<div class="fb ${cls}" role="status">${html}</div><div class="bar"><button id="next">Tiếp tục</button></div>`);
      const next = () => { pos++; show(); };
      $('next').onclick = next; $('next').focus({ preventScroll: true });
      $('next').scrollIntoView({ block: 'nearest' });
    };
    ({ pick, cloze, reverse })[q.kind](q, $('qbox'), finish);
  }
  show();
}

function pick(q, box, finish) {
  box.innerHTML = `${q.intro ? `<p class="muted">${esc(q.intro)}</p>` : ''}<p class="q" lang="en">${marked(q.en)}</p><p>${esc(q.ask)}</p>
    <div class="opts">${q.opts.map(o => `<button>${esc(o)}</button>`).join('')}</div>`;
  const btns = [...box.querySelectorAll('.opts button')];
  btns.forEach((b, i) => b.onclick = () => {
    const ok = q.opts[i] === q.a;
    btns.forEach((x, k) => { x.disabled = true; if (q.opts[k] === q.a) x.classList.add('right'); });
    if (!ok) b.classList.add('wrong');
    const full = plain(q.en).replace('___', q.a);
    finish(ok, `<p><b>${ok ? 'Đúng rồi!' : 'Chưa đúng.'}</b> ${esc(q.why)}</p><p lang="en" class="en">${esc(full)} ${sayBtn(full)}</p>`);
  });
}

function cloze(q, box, finish) {
  const want = answers(q.en), text = plain(q.en); let n = 0, tried = false;
  const e = PHRASES.get(q.id);
  box.innerHTML = `${q.listen && canSpeak ? `<div class="bar">${sayBtn(text, '🔊 Nghe')}${sayBtn(text, '🐢 Nghe chậm', 0.6)}${q.film}</div>` : ''}
    <form><p class="q" lang="en">${parts(q.en).map((x, i) => i % 2 ? `<input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Chỗ trống ${++n}" style="width:${Math.max(5, want[n - 1][0].length + 3)}ch">` : esc(x)).join('')}</p>
    <p id="vi" ${q.listen && canSpeak ? 'hidden' : ''}>${esc(q.vi)}</p><p id="tip" class="muted" role="status"></p>
    <div class="bar"><button>Kiểm tra</button><button type="button" class="ghost" id="hint">Gợi ý</button></div></form>`;
  const inputs = [...box.querySelectorAll('input')], tip = $('tip');
  inputs[0].focus({ preventScroll: true });
  if (q.listen) speak(text);
  $('hint').onclick = () => {
    if ($('vi').hidden) { $('vi').hidden = false; inputs[0].focus(); return; }
    tip.textContent = 'Chữ cái đầu: ' + want.map(a => a[0].split(' ').map(w => w[0] + '_'.repeat(Math.max(0, w.length - 1))).join(' ')).join('  /  ');
    inputs[0].focus();
  };
  box.querySelector('form').onsubmit = ev => {
    ev.preventDefault();
    const blank = inputs.find(i => !i.value.trim());
    if (blank) { blank.focus(); tip.textContent = 'Bạn điền hết các chỗ trống nhé. Chưa nhớ ra thì bấm Gợi ý.'; return; }
    const good = inputs.map((i, k) => same(i.value, want[k]));
    if (!good.every(Boolean) && !tried && inputs.every((i, k) => good[k] || close(i.value, want[k]))) {
      tried = true; tip.textContent = 'Gần đúng rồi! Xem lại chính tả hoặc cách chia động từ, rồi thử thêm lần nữa.'; inputs[good.indexOf(false)].focus(); return;
    }
    inputs.forEach(i => { i.readOnly = true; });
    box.querySelector('form > .bar').remove(); $('vi').hidden = false; tip.remove();
    const ok = good.every(Boolean);
    finish(ok, `<p><b>${ok ? 'Đúng rồi!' : 'Chưa đúng. Câu đầy đủ là:'}</b></p><p class="en" lang="en">${marked(q.en)} ${sayBtn(text)}</p>
      ${ok ? '' : `<p><b lang="en">${esc(e.p.en)}</b>: ${esc(e.p.vi)}</p><p>${esc(e.p.use)}</p>`}`);
  };
}

function reverse(q, box, finish) {
  box.innerHTML = `<p>Nói câu này bằng tiếng Anh, dùng cụm <b lang="en" id="cue" hidden>${esc(q.en)}</b><button class="say" id="hint">Xem cụm gợi ý</button></p><p class="q">${esc(q.vi)}</p>
    <form><textarea rows="2" lang="en" aria-label="Câu tiếng Anh" autocapitalize="sentences" spellcheck="false"></textarea><div class="bar"><button>Kiểm tra</button></div></form>`;
  const form = box.querySelector('form'), ta = box.querySelector('textarea');
  $('hint').onclick = () => { $('cue').hidden = false; $('hint').remove(); ta.focus(); };
  ta.focus({ preventScroll: true });
  ta.onkeydown = ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); form.requestSubmit(); } };
  form.onsubmit = ev => {
    ev.preventDefault(); if (!ta.value.trim()) { ta.focus(); return; }
    ta.readOnly = true; form.querySelector('.bar').remove();
    const model = pretty(q.ans[0]);
    if (same(ta.value, q.ans)) return finish(true, `<p><b>Đúng rồi!</b></p><p class="en" lang="en">${esc(model)} ${sayBtn(model)}</p>`);
    box.insertAdjacentHTML('beforeend', `<div class="fb mid" id="self" role="status"><p><b>Khác câu mẫu.</b> Câu mẫu là:</p><p class="en" lang="en">${esc(model)} ${sayBtn(model)}</p>
      <p>Một câu có thể có nhiều cách nói. Bạn so lại xem câu của mình có đúng không?</p><div class="bar"><button id="mine">Câu của mình cũng đúng</button><button class="ghost" id="redoIt">Mình sai, hỏi lại sau</button></div></div>`);
    const end = ok => { $('self').querySelector('.bar').remove(); finish(ok, ok ? '<p>Đã tính là đúng.</p>' : '<p>Câu này sẽ quay lại ở cuối bài.</p>', 'mid'); };
    $('mine').onclick = () => end(true); $('redoIt').onclick = () => end(false);
  };
}
/** Câu mẫu thường được soạn không có dấu cuối câu; thêm vào khi hiển thị. */
function pretty(s) { if (/[.?!]$/.test(s)) return s; return s[0].toUpperCase() + s.slice(1) + (/^(do|does|did|can|could|would|may|what|how|want|is|are) /i.test(s) && !/^what a /i.test(s) ? '?' : '.'); }

// ---------- Nói và viết ----------
function openTask(l, si, ex) {
  const s = l.sessions[si], items = ex === 'talk' ? s.talk : [s.write], name = EX.find(e => e[0] === ex)[1], key = doneKey(l, si, ex);
  const drafts = state.drafts[key] || [];
  app.innerHTML = `${crumbs(['Tất cả phim', '#/'], [`Buổi ${si + 1}`, sessionUrl(l, si)])}<h1>${name}</h1>
    <p>${ex === 'talk' ? 'Nói to câu trả lời trước, rồi viết lại. Xong mới mở câu mẫu để so.' : 'Dùng ít nhất 3 cụm của buổi này. Bấm vào cụm để xem nghĩa.'}</p>
    ${ex === 'write' ? `<p>${s.phrases.map(p => `<button class="say" title="${esc(p.vi)}" data-m="${esc(p.vi)}" lang="en">${esc(p.en)}</button>`).join(' ')}</p><p id="mean" class="muted" role="status"></p>` : ''}
    ${items.map(([q, a], i) => `<div class="card"><p><b>${esc(q)}</b></p><textarea rows="${ex === 'talk' ? 3 : 7}" data-i="${i}" lang="en" aria-label="${esc(q)}">${esc(drafts[i] || '')}</textarea>
      <details><summary>Xem câu mẫu</summary><p class="en" lang="en">${esc(a)} ${sayBtn(a)}</p></details></div>`).join('')}
    <div class="bar"><button id="fin">Đánh dấu đã làm</button><button class="ghost" id="copy">Sao chép để nhờ sửa bài</button></div><p id="msg" role="status"></p>`;
  const tas = [...app.querySelectorAll('textarea')];
  tas.forEach(t => t.oninput = () => { state.drafts[key] = tas.map(x => x.value); save(); });
  app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { $('mean').textContent = `${b.textContent}: ${b.dataset.m}`; });
  $('fin').onclick = () => { if (!tas.some(t => t.value.trim())) { $('msg').textContent = 'Bạn viết ít nhất một câu trước nhé.'; tas[0].focus(); return; } state.done[key] = '✓'; save(); location.hash = sessionUrl(l, si); };
  $('copy').onclick = async () => {
    const text = `Sửa giúp mình bài tiếng Anh này: chỉ ra lỗi, giải thích bằng tiếng Việt và gợi ý câu tự nhiên hơn.\nCụm từ của buổi học: ${s.phrases.map(p => p.en).join('; ')}\n\n` + items.map(([q], i) => `${q}\n${tas[i].value}`).join('\n\n');
    try { await navigator.clipboard.writeText(text); $('msg').textContent = 'Đã sao chép. Bạn dán vào tin nhắn cho giáo viên hoặc Claude nhé.'; }
    catch (e) { $('msg').textContent = 'Trình duyệt không cho sao chép. Bạn bôi đen bài viết rồi chép tay nhé.'; }
  };
}

function reviewPage() {
  const ids = due();
  if (!ids.length) {
    const next = Object.values(state.srs).map(r => r.due).sort()[0];
    app.innerHTML = `${crumbs(['Tất cả phim', '#/'])}<h1>Hôm nay không có cụm nào cần ôn</h1><p>${next ? `Lần ôn tới là ngày ${next.split('-').reverse().join('/')}.` : 'Khi bạn làm bài tập, các cụm sẽ tự vào đây từ ngày hôm sau.'}</p><a class="btn" href="#/">Chọn bài học</a>`;
    return;
  }
  run('Ôn hôm nay', ['Tất cả phim', '#/'], shuffle(ids).slice(0, 30).map(freshCloze), { onFirst: (q, ok) => reviewed(q.id, ok) });
}
function testPage(l) {
  const all = l.sessions.flatMap(s => s.phrases);
  const qs = shuffle(all).slice(0, 20).map((p, i) => i % 4 === 0 ? guessQ(p, all) : i % 4 === 3 ? { kind: 'reverse', id: p.id, vi: p.r[0], ans: p.r[1], en: p.en } : freshCloze(p.id));
  run('Bài tổng kết', [`Tập ${l.episode}, phần ${l.part}`, lessonUrl(l)], qs, { onFirst: q => meet(q.id) });
}

// ---------- Tải về ----------
function download(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const fileName = l => `${l.show} S${l.season}E${l.episode} phan ${l.part}`;
const gap = s => parts(s).map((x, i) => i % 2 ? '__________' : esc(x)).join('');
function wordFile(l) {
  const body = l.sessions.map((s, i) => `<h2>Buổi ${i + 1}. ${esc(s.title)}</h2>
    <table border="1" cellspacing="0" cellpadding="5"><tr><th>Cụm từ</th><th>Nghĩa</th><th>Trong phim</th><th>Ví dụ khác</th></tr>
    ${s.phrases.map(p => `<tr><td><b>${esc(p.en)}</b></td><td>${esc(p.vi)}</td><td>${esc(plain(p.line[0]))} (${mmss(p.t)})</td><td>${esc(plain(p.x[0][1]))}<br><i>${esc(p.x[0][2])}</i></td></tr>`).join('')}</table>
    <h3>A. Điền cụm từ</h3><ol>${s.phrases.map(p => `<li>${gap(p.g[0])}<br><i>${esc(p.g[1])}</i></li>`).join('')}</ol>
    <h3>B. Chọn cụm hợp cảnh</h3><ol>${s.choose.map(c => `<li>${esc(c.q)} (${c.opts.map(esc).join(' / ')})</li>`).join('')}</ol>
    <h3>C. Dịch sang tiếng Anh</h3><ol>${s.phrases.map(p => `<li>${esc(p.r[0])}</li>`).join('')}</ol>
    <h3>D. Phản xạ hội thoại</h3><ol>${s.talk.map(t => `<li>${esc(t[0])}</li>`).join('')}</ol>
    <h3>E. Viết</h3><p>${esc(s.write[0])}</p>`).join('');
  const keys = l.sessions.map((s, i) => `<h3>Buổi ${i + 1}</h3><p><b>A.</b> ${s.phrases.map((p, k) => `${k + 1}. ${answers(p.g[0]).map(a => esc(a[0])).join(' ... ')}`).join('; ')}</p>
    <p><b>B.</b> ${s.choose.map((c, k) => `${k + 1}. ${esc(c.a)}`).join('; ')}</p><p><b>C.</b> ${s.phrases.map((p, k) => `${k + 1}. ${esc(pretty(p.r[1][0]))}`).join(' ')}</p>
    <p><b>D.</b> ${s.talk.map((t, k) => `${k + 1}. ${esc(t[1])}`).join(' ')}</p><p><b>E.</b> ${esc(s.write[1])}</p>`).join('');
  download(new Blob(['\ufeff', `<html><head><meta charset="utf-8"><style>body{font-family:Calibri,sans-serif;font-size:11pt}table{border-collapse:collapse}</style></head><body>
    <h1>${esc(l.show)}, mùa ${l.season} tập ${l.episode}, phần ${l.part}</h1>${body}<br style="page-break-before:always"><h2>Đáp án</h2>${keys}</body></html>`], { type: 'application/msword' }), fileName(l) + '.doc');
}
let xlsxLib;
async function excelFile(l) {
  xlsxLib ||= new Promise((ok, no) => { document.head.append(Object.assign(document.createElement('script'), { src: '../xlsx.full.min.js', onload: ok, onerror: () => { xlsxLib = null; no(new Error('xlsx')); } })); });
  await xlsxLib;
  const rows = l.sessions.flatMap((s, i) => s.phrases.map(p => ({ 'Buổi': i + 1, 'Cụm từ': p.en, 'Nghĩa': p.vi, 'Mức': p.lv, 'Phút': mmss(p.t), 'Câu trong phim': plain(p.line[0]), 'Dịch': p.line[1], 'Cách dùng': p.use, 'Dễ nhầm': p.tip,
    ...Object.fromEntries(p.x.map((x, k) => [`Ví dụ ${k + 1}`, plain(x[1])])) })));
  const ws = XLSX.utils.json_to_sheet(rows), wb = XLSX.utils.book_new();
  ws['!cols'] = [6, 28, 34, 6, 7, 44, 44, 50, 50, 44, 44, 44, 44].map(wch => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws, 'Từ vựng'); XLSX.writeFile(wb, fileName(l) + '.xlsx');
}

// ---------- Điều hướng ----------
function route() {
  if (canSpeak) speechSynthesis.cancel(); window.scrollTo(0, 0);
  const [id, sn, ex] = location.hash.replace(/^#\/?/, '').split('/');
  if (id === 'review') return reviewPage();
  const l = LESSONS.find(x => x.id === id); if (!l) return home();
  if (sn === 'test') return testPage(l);
  const si = +sn - 1; if (!l.sessions[si]) return lessonPage(l);
  if (ex === 'talk' || ex === 'write') return openTask(l, si, ex);
  const qs = ex && questions(l, si, ex);
  if (!qs || !qs.length) return sessionPage(l, si);
  const name = ex === 'again' ? 'Gặp lại' : EX.find(e => e[0] === ex)[1];
  run(name, [`Buổi ${si + 1}`, sessionUrl(l, si)], qs, {
    onFirst: q => q.id && meet(q.id),
    onDone: (r, n) => { if (ex !== 'again') { state.done[doneKey(l, si, ex)] = `${r}/${n}`; save(); } },
  });
}
(async () => {
  try {
    [LESSONS, SEEN] = await Promise.all(['data/lessons.json', 'data/seen.json'].map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }));
  } catch (e) { console.error(e); app.innerHTML = '<h1>Chưa tải được bài học</h1><p>Bạn kiểm tra mạng rồi tải lại trang nhé.</p>'; return; }
  LESSONS.forEach(l => l.sessions.forEach((s, si) => s.phrases.forEach(p => PHRASES.set(p.id, { p, lesson: l, si }))));
  await findVideos().catch(e => console.warn('Không đọc được video đã gắn', e));
  showDue(); window.addEventListener('hashchange', route); route();
})();
