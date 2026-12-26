'use strict';
// Học qua phim: mọi nội dung nằm trong data/*.json (tạo bằng tools/build.py),
// tiến độ của người học chỉ lưu trong localStorage của trình duyệt.

const $ = id => document.getElementById(id);
const app = $('app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(s % 60).padStart(2, '0'); };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let LESSONS = [], SEEN = {}, SHOWS = {}, VOICES = {}, FILM = {};
const PHRASES = new Map();   // id -> { p, lesson, si } theo đúng thứ tự dạy

// ---------- Dây đèn và tuyết ----------
$('lights').innerHTML = '<i></i>'.repeat(24);
$('snow').innerHTML = Array.from({ length: 26 }, () => {
  const size = 7 + Math.random() * 13, time = 9 + Math.random() * 10;
  return `<i style="left:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${time}s;animation-delay:-${Math.random() * time}s"></i>`;
}).join('');

// ---------- Full màn ----------
/* Safari cũ trên iPad và máy Mac dùng tên có tiền tố webkit. iPhone không cho trang web full màn nên nút được ẩn. */
const root = document.documentElement;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function showFull() {
  const on = isFull(), name = on ? 'Thoát full màn' : 'Full màn';
  $('fullIcon').setAttribute('d', on ? 'M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4' : 'M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4');
  $('fullBtn').querySelector('span').textContent = name; $('fullBtn').title = name; $('fullBtn').setAttribute('aria-label', name);
}
$('fullBtn').hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
$('fullBtn').onclick = async () => {
  try { await (isFull() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (root.requestFullscreen || root.webkitRequestFullscreen).call(root)); }
  catch (e) { console.warn('Không đổi được chế độ full màn', e); }
};
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, showFull));
showFull();

// ---------- Tiến độ ----------
const STORE = 'learn-progress';
const STEPS = [1, 3, 7, 16, 35];   // số ngày tới lần ôn kế tiếp
let state = { srs: {}, done: {}, drafts: {}, time: {}, skip: {} };   // skip: cụm vừa bị bỏ qua, chờ làm lại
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
/** Ghi lại lần trả lời đầu tiên; cụm từng sai được ưu tiên khi ôn. */
function answered(q, ok) {
  if (!q.id) return;
  meet(q.id); delete state.skip[q.id];
  const r = state.srs[q.id]; r.miss = Math.max(0, (r.miss || 0) + (ok ? -1 : 2)); save();
}
function skipped(id) { state.skip[id] = 1; save(); }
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
/** Câu có bản thu (data/voices.json) thì phát bản thu; chưa có thì nhờ giọng của trình duyệt. */
const clip = new Audio(); let clipWant = '';
function hush() { clipWant = ''; clip.pause(); if (canSpeak) speechSynthesis.cancel(); }
function speak(text, rate = 0.9) {
  hush();
  if (!VOICES[text]) return speakBrowser(text, rate);
  clipWant = text; clip.src = `audio/${VOICES[text]}.mp3`;
  clip.defaultPlaybackRate = clip.playbackRate = rate < 0.9 ? 0.7 : 1;
  clip.play().catch(e => { if (e.name !== 'AbortError' && e.name !== 'NotAllowedError' && clipWant === text) speakBrowser(text, rate); });
}
/** Phát tiếng phim (film/, data/film.json); không phát được thì đọc bằng giọng rõ. */
function actor(text) {
  hush();
  if (!FILM[text]) return speak(text);
  clipWant = text; clip.src = `film/${FILM[text]}.mp3`; clip.defaultPlaybackRate = clip.playbackRate = 1;
  clip.play().catch(e => { if (e.name !== 'AbortError' && e.name !== 'NotAllowedError' && clipWant === text) speak(text); });
}
function speakBrowser(text, rate) {
  if (!canSpeak) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = rate; if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
const canHear = text => canSpeak || !!VOICES[text];
/** Nút nghe: chỉ hiện `label`; `name` là tên đọc cho người dùng trình đọc màn hình và hiện khi rê chuột. */
const say1 = (text, label, name, attrs = '') => `<button class="say" data-say="${esc(text)}" ${attrs} title="${name}" aria-label="${name}: ${esc(text)}">${label}</button>`;
const actorBtn = text => FILM[text] ? say1(text, '🎬', 'Tiếng phim', 'data-actor="1"') + ' ' : '';
/** Câu thoại có tiếng phim thì có hai nút: tiếng diễn viên và giọng đọc rõ. */
const sayBtn = text => actorBtn(text) + (canHear(text) ? say1(text, '🔊', FILM[text] ? 'Giọng rõ' : 'Nghe') : '');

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
  else if (b.dataset.actor) actor(b.dataset.say);
  else speak(b.dataset.say, +b.dataset.rate || 0.9);
});

// ---------- Gặp lại ----------
const sameEp = (h, l) => h.show === l.show && h.season === l.season && h.episode === l.episode;
/** Phim lẻ (@season 0, @episode 0) không có mùa và tập. */
const isFilm = h => !h.episode;
const epName = h => isFilm(h) ? h.show : `${h.show} mùa ${h.season} tập ${h.episode}`;
const epShort = h => isFilm(h) ? h.show : `Ep. ${h.episode}`;
/** Cụm đã dạy ở buổi trước và xuất hiện lại trong đoạn phim của buổi này. */
function metAgain(lesson, si) {
  const s = lesson.sessions[si], out = [];
  for (const [id, e] of PHRASES) {
    if (e.lesson === lesson && e.si >= si) break;            // PHRASES xếp theo thứ tự dạy
    if (e.lesson.show === lesson.show && !e.lesson.special !== !lesson.special) continue;   // người học có thể chưa học Special Part, nên hai bên không nhắc cụm của nhau
    const hit = SEEN[id].find(h => sameEp(h, lesson) && h.t >= s.from && h.t <= s.to);
    if (hit) out.push({ ...e, id, hit });
  }
  if (!isFilm(lesson)) return out.slice(-6);
  const own = out.filter(e => e.lesson.show === lesson.show);   // phim lẻ dài: 5 cụm từ phim khác và 3 cụm từ các phân cảnh trước
  return [...out.filter(e => !own.includes(e)).slice(-5), ...own.slice(-3)];
}
/** Các lần cụm này xuất hiện ở phim khác, mỗi phim tối đa hai câu. */
function metElsewhere(id, lesson) {
  const count = {};
  return SEEN[id].filter(h => h.show !== lesson.show && (count[h.show] = (count[h.show] || 0) + 1) <= 2);
}
/** Lần xuất hiện ở tập trước, khi cụm này chưa được dạy. */
function metBefore(id, lesson) {
  return SEEN[id].find(h => h.show === lesson.show && (h.season < lesson.season || (h.season === lesson.season && h.episode < lesson.episode)));
}
const taughtAt = (e, lesson) => (e.lesson === lesson ? '' : `${epName(e.lesson)}, ${partName(e.lesson)}, `) + groupName(e.lesson, e.si);

// ---------- Day và nhóm cụm ----------
/** Day thứ d (từ 1) gồm các nhóm [đầu, cuối). */
function dayRange(l, d) { const a = l.days.slice(0, d - 1).reduce((x, y) => x + y, 0); return [a, a + l.days[d - 1]]; }
const dayOf = (l, si) => l.days.findIndex((_, i) => si < dayRange(l, i + 1)[1]) + 1;
const groups = (l, d) => { const [a, b] = dayRange(l, d); return l.sessions.slice(a, b).map((s, i) => ({ s, si: a + i, n: i + 1 })); };
const dayPhrases = (l, d) => groups(l, d).flatMap(g => g.s.phrases);
const groupName = (l, si) => { const d = dayOf(l, si), n = `nhóm ${si - dayRange(l, d)[0] + 1}`; return l.special ? n : `${dayName(l, d)}, ${n}`; };
/** Phim lẻ (@scenes tên ; tên) chia theo phân cảnh nối tiếp nhau trong phim thay cho Day. */
const dayName = (l, d) => `${l.scenes ? 'Phân cảnh' : 'Day'} ${d}`;
const sceneTime = (l, d) => { const g = groups(l, d); return `Từ phút ${mmss(g[0].s.from)} đến ${mmss(g[g.length - 1].s.to)}`; };
/** Special Part (@special yes): các cụm khó của cả tập hoặc cả phim, chỉ chia nhóm chứ không chia Day. */
const otherParts = l => isFilm(l) ? `Part 1 tới Part ${LESSONS.filter(x => sameEp(x, l) && !x.special).length}` : 'Part 1 và Part 2';
const partName = l => l.special ? 'Special Part' : `Part ${l.part}`;

// ---------- Timer: thời gian học của từng Day ----------
const IDLE = 180;   // không chạm vào trang 3 phút thì tự dừng
let clock = null, paused = false, lastTouch = Date.now();
const clockText = t => { const h = Math.floor(t / 3600); return (h ? h + ':' : '') + (h ? String(Math.floor(t % 3600 / 60)).padStart(2, '0') : Math.floor(t / 60)) + ':' + String(t % 60).padStart(2, '0'); };
const spent = key => state.time[key] || 0;
const partTime = l => l.days.reduce((a, _, i) => a + spent(`${l.id}/d${i + 1}`), 0);
const idle = () => Date.now() - lastTouch > IDLE * 1000;
function setClock(l, d) {
  clock = l && d ? `${l.id}/d${d}` : null;
  $('timer').hidden = !clock; document.body.classList.toggle('studying', !!clock); if (clock) showClock();
}
function showClock() {
  $('ttime').textContent = clockText(spent(clock));
  const label = paused ? 'Tính giờ tiếp' : 'Tạm dừng tính giờ';
  $('tbtn').textContent = paused ? '▶' : '❚❚'; $('tbtn').title = label; $('tbtn').setAttribute('aria-label', label);
  $('timer').classList.toggle('off', paused || idle());
  $('timer').title = paused ? 'Đang tạm dừng' : idle() ? 'Tự dừng vì bạn chưa thao tác' : 'Thời gian bạn đã học mục này';
}
setInterval(() => {
  if (!clock) return;
  if (!paused && !document.hidden && !idle()) {
    state.time[clock] = spent(clock) + 1;
    if (state.time[clock] % 5 === 0) save();
  }
  showClock();
}, 1000);
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(e => addEventListener(e, () => { lastTouch = Date.now(); }, { passive: true }));
addEventListener('pagehide', () => { if (clock) save(); });
$('tbtn').onclick = () => { paused = !paused; save(); showClock(); };

// ---------- Trang ----------
const showUrl = name => `#/${SHOWS[name].slug}`;
const epUrl = l => isFilm(l) ? showUrl(l.show) : `${showUrl(l.show)}/s${l.season}e${l.episode}`;
const dayUrl = (l, d) => `#/${l.id}/d${d}`;
const toHome = () => ['Tất cả phim', '#/'];
const toShow = name => [name, showUrl(name)];
/** Đường dẫn tới tập phim; phim lẻ thì trang phim cũng là trang tập. */
const toEp = l => isFilm(l) ? [toShow(l.show)] : [toShow(l.show), [epShort(l), epUrl(l)]];
const toPart = l => [partName(l), lessonUrl(l)];
const toDay = (l, d) => l.special ? toPart(l) : [dayName(l, d), dayUrl(l, d)];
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
const doneKey = (l, si, ex) => `${l.id}/${l.scenes ? 'c' : ''}${si + 1}/${ex}`;
const doneCount = (l, si) => EX.filter(([k]) => state.done[doneKey(l, si, k)]).length;
const crumbs = (...links) => `<p class="small muted">${links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join(' › ')}</p>`;

const soonBox = (big, small = '', st = '') => `<li class="box soon"><div><b>${esc(big)}</b><small>${esc(small)}</small>${st ? `<span>${esc(st)}</span>` : ''}</div></li>`;
const box = (href, big, small, st = '', cls = '') => `<li class="box ${cls}"><a href="${href}"><b>${esc(big)}</b><small>${esc(small)}</small>${st ? `<span>${esc(st)}</span>` : ''}</a></li>`;
const groupsDone = (l, list) => { const d = list.reduce((a, g) => a + doneCount(l, g.si), 0); return d ? `Đã làm ${Math.round(d / (list.length * EX.length) * 100)}%` : ''; };

/** Các bước học: [tên, cách làm, hình vẽ]. */
const STEPS5 = [
  ['Xem lần 1', 'Xem một nửa tập, bật phụ đề song song Anh – Việt. Cứ xem và tận hưởng, không cần dừng.', '<rect x="9" y="15" width="40" height="27" rx="3"/><path d="M22 49h14M25 22l11 6.500-11 6.500z"/>'],
  ['Học từ vựng trên web', 'Học từng Day (phim lẻ thì học từng phân cảnh) hay học luôn cả Part. Bấm 🎬 để nghe tiếng gốc trong phim, 🔊 để nghe giọng AI. Đọc kỹ xem cụm đó dùng khi nào, cần thì ghi vào vở.', '<path d="M9 13q11-3 20 4 9-7 20-4v31q-11-3-20 4-9-7-20-4zM29 17v31"/>'],
  ['Làm bài tập', 'Học xong nhóm nào thì làm bài tập của nhóm đó.', '<path d="M12 46l3-12 24-24 9 9-24 24zM34 15l9 9M12 46l12-3"/>'],
  ['Xem lần 2', 'Vẫn bật phụ đề. Dừng lại vài lần để ngấm cách nhân vật dùng các cụm vừa học.', '<path d="M6 29q23-28 46 0-23 28-46 0z"/><circle cx="29" cy="29" r="7"/>'],
  ['Xem lần 3', 'Tắt hẳn phụ đề, chỉ nghe cho ngấm.', '<path d="M10 36V30a19 19 0 0 1 38 0v6M10 34h7v13h-3a4 4 0 0 1-4-4zM48 34h-7v13h3a4 4 0 0 0 4-4z"/>'],
];
const GUIDE = 'learn-guide';   // 'closed' khi người học đã thu gọn mục Hướng dẫn
function guideCard() {
  let open = true;
  try { open = localStorage.getItem(GUIDE) !== 'closed'; } catch (e) { console.warn('Không đọc được trạng thái Hướng dẫn', e); }
  return `<details class="guide" id="guide" ${open ? 'open' : ''}><summary><small>Hướng dẫn</small><b>Xem 3 lần, học ở giữa</b></summary>
    <div class="body"><p>Mỗi ngày khoảng 1 giờ. Trước khi bắt đầu, bạn cài tiện ích <a href="https://www.languagereactor.com" target="_blank" rel="noopener">Language Reactor</a> trên Chrome để xem Netflix với hai phụ đề Anh – Việt cùng lúc.</p>
    <ol>${STEPS5.map(([name, how, art]) => `<li><svg viewBox="0 0 58 58" aria-hidden="true">${art}</svg><div><b>${name}</b><p>${how}</p></div></li>`).join('')}</ol></div></details>`;
}
const showSize = own => own.length && isFilm(own[0]) ? `Phim lẻ · ${own.length} phần · ${own.reduce((a, l) => a + countOf(l), 0)} cụm` : `${new Set(own.map(l => l.season + '-' + l.episode)).size} tập đang học được`;
function home() {
  const n = due().length, known = Object.keys(state.srs).length;
  app.innerHTML = `${guideCard()}<h1>Hôm nay bạn học phim nào?</h1>
    <ul class="boxes films">${Object.keys(SHOWS).map(name => box(showUrl(name), name, showSize(LESSONS.filter(l => l.show === name)), '', 'door')).join('')}
      ${soonBox('Coming soon').repeat(3)}</ul>
    ${known ? `<h2>Ôn tập</h2><div class="card"><h3>${n ? `Hôm nay có ${n} cụm cần ôn` : 'Hôm nay không có cụm nào cần ôn'}</h3>
      <p class="muted">Bạn đang học ${known} cụm.</p>${n ? '<a class="btn" href="#/review">Ôn ngay</a>' : ''}</div>` : ''}
    <h2>Tiến độ của bạn</h2>
    <p class="muted">Tiến độ chỉ lưu trên trình duyệt này. Muốn học tiếp ở máy khác thì tải tệp tiến độ xuống rồi mở ở máy đó.</p>
    <div class="bar"><button class="ghost" id="expP">Tải tiến độ xuống</button><button class="ghost" id="impP">Mở tệp tiến độ</button></div><p id="impMsg" role="status"></p>`;
  $('guide').ontoggle = e => { try { localStorage.setItem(GUIDE, e.target.open ? 'open' : 'closed'); } catch (x) { console.warn('Không nhớ được trạng thái Hướng dẫn', x); } };
  $('expP').onclick = () => download(new Blob([JSON.stringify(state)], { type: 'application/json' }), `tien-do-${dayKey()}.json`);
  $('impP').onclick = () => {
    const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
    f.onchange = async () => {
      try {
        const s = JSON.parse(await f.files[0].text());
        if (!s || typeof s.srs !== 'object' || typeof s.done !== 'object') throw new Error('sai định dạng');
        state = { srs: s.srs, done: s.done, drafts: s.drafts || {}, time: s.time || {}, skip: s.skip || {} }; save(); home(); $('impMsg').textContent = 'Đã mở tiến độ.';
      } catch (e) { $('impMsg').textContent = 'Tệp này không phải tệp tiến độ. Bạn chọn tệp có tên tien-do-….json nhé.'; }
    };
    f.click();
  };
}

function showPage(name) {
  if (LESSONS.some(l => l.show === name && isFilm(l))) return episodePage(name, 0, 0);
  const sh = SHOWS[name], eps = new Map();
  LESSONS.filter(l => l.show === name).forEach(l => eps.set(`${l.season}-${l.episode}`, l));
  const list = [...new Set([...eps.keys(), ...sh.soon.map(x => x.join('-'))])].map(k => k.split('-').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  app.innerHTML = `${crumbs(toHome())}<h1>${esc(name)}</h1><p>${esc(sh.intro)}</p>
    ${[...new Set(list.map(x => x[0]))].map(sn => `<h2>Season ${sn}</h2><ul class="boxes">${list.filter(x => x[0] === sn).map(([, e]) => {
      const l = eps.get(`${sn}-${e}`), info = sh.episodes[`${sn}-${e}`];
      return l ? box(epUrl(l), `Ep. ${e}`, info ? info.vi : l.title) : soonBox(`Ep. ${e}`, 'Coming soon');
    }).join('')}</ul>`).join('')}`;
}

const countOf = l => l.sessions.reduce((a, s) => a + s.phrases.length, 0);
function episodePage(name, sn, ep) {
  const parts = LESSONS.filter(l => l.show === name && l.season === sn && l.episode === ep), l = parts[0];
  if (!l) return showPage(name);
  const info = SHOWS[name].episodes[`${sn}-${ep}`] || { vi: l.title, about: [], people: [], parts: {} };
  app.innerHTML = `${isFilm(l) ? crumbs(toHome()) : crumbs(toHome(), toShow(name))}<h1>${esc(epShort(l))}: ${esc(info.vi)}</h1>${isFilm(l) ? `<p>${esc(SHOWS[name].intro)}</p>` : `<p class="muted" lang="en">${esc(l.title)}</p>`}
    <h2>${isFilm(l) ? 'Bối cảnh phim' : 'Bối cảnh tập phim'}</h2><div class="about">${info.about.map(t => `<p>${esc(t)}</p>`).join('')}</div>
    <details class="phrase"><summary>Các nhân vật</summary><div class="body"><dl class="people">${info.people.map(([n, t]) => `<div><dt>${esc(n)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl></div></details>
    <h2>Chọn phần để học</h2><ul class="boxes two">${(isFilm(l) ? parts.filter(x => !x.special).map(x => x.part) : [1, 2]).map(n => {
      const x = parts.find(y => y.part === n), t = info.parts[n] || '';
      return x ? box(lessonUrl(x), `Part ${n}`, t, x.scenes ? `Từ phút ${mmss(x.from)} đến ${mmss(x.to)} · ${x.scenes.length} phân cảnh · ${countOf(x)} cụm` : `${countOf(x)} cụm · ${x.days.length} Day · phút ${mmss(x.from)}–${mmss(x.to)}`) : soonBox(`Part ${n}`, t, 'Coming soon');
    }).join('')}${parts.filter(x => x.special).map(x => box(lessonUrl(x), partName(x), `Cụm khó hơn và hay của ${isFilm(x) ? 'cả phim' : 'cả tập'}, không có trong ${otherParts(x)}.`,
      `${countOf(x)} cụm`, 'special')).join('')}</ul>
    <h2>Cần ôn lại</h2>${againCard(l)}`;
}

// ---------- Cụm cần ôn của cả tập ----------
const againUrl = l => `${epUrl(l)}/on-lai`;
/** Cụm từng trả lời sai (đúng lại hai lần thì hết), và cụm chưa làm bài nào hoặc vừa bỏ qua. */
function againLists(l) {
  const own = [...PHRASES].filter(([, e]) => sameEp(e.lesson, l)).map(([id, e]) => ({ id, ...e }));
  const special = own.some(e => e.lesson.special && (state.srs[e.id] || state.skip[e.id]));   // chưa đụng tới Special Part thì không tính là còn thiếu
  const all = own.filter(e => special || !e.lesson.special);
  const wrong = all.filter(e => (state.srs[e.id] || {}).miss > 0).sort((a, b) => state.srs[b.id].miss - state.srs[a.id].miss);
  return { all, wrong, undone: all.filter(e => !wrong.includes(e) && (!state.srs[e.id] || state.skip[e.id])) };
}
function againCard(l) {
  const { all, wrong, undone } = againLists(l);
  return `<div class="card"><p>${wrong.length || undone.length ? `Bạn có <b>${wrong.length}</b> cụm từng trả lời sai và <b>${undone.length}</b> cụm chưa làm, trong ${all.length} cụm của ${epShort(l)}.` : `Bạn đã làm đúng cả ${all.length} cụm của ${epShort(l)}.`}</p>
    <div class="bar"><a class="btn" href="${againUrl(l)}">Xem danh sách</a></div></div>`;
}
function againPage(l) {
  const { wrong, undone } = againLists(l);
  const cards = list => list.map(e => phraseCard(e.p, e.lesson)).join('');
  const byGroup = [...new Set(undone.map(e => e.lesson.sessions[e.si]))].map(s => { const g = undone.filter(e => e.lesson.sessions[e.si] === s); return `<h3>${partName(g[0].lesson)}, ${groupName(g[0].lesson, g[0].si)}: ${esc(s.title)}</h3>${cards(g)}`; }).join('');
  const start = (n, kind) => `<div class="bar"><a class="btn" href="${againUrl(l)}/${kind}">${n > 15 ? 'Ôn 15 cụm đầu' : `Ôn ${n} cụm này`}</a></div>`;
  app.innerHTML = `${crumbs(toHome(), ...toEp(l))}<h1>Cần ôn lại ở ${esc(epShort(l))}</h1>
    <h2>Từng trả lời sai (${wrong.length})</h2>${wrong.length ? `<p>Trả lời đúng thêm một hai lần thì cụm sẽ tự rời danh sách này.</p>${start(wrong.length, 'sai')}<div class="words">${cards(wrong)}</div>` : '<p class="muted">Chưa có cụm nào.</p>'}
    <h2>Chưa làm (${undone.length})</h2>${undone.length ? `<p>Các cụm bạn chưa làm bài tập, hoặc đã bấm bỏ qua.</p>${start(undone.length, 'chua-lam')}<div class="words">${byGroup}</div>` : '<p class="muted">Bạn đã làm hết rồi.</p>'}`;
}
function againRun(l, kind) {
  const lists = againLists(l), list = (kind === 'sai' ? lists.wrong : lists.undone).slice(0, 15);
  if (!list.length) return againPage(l);
  // cụm chưa làm bao giờ thì đoán nghĩa trước; cụm đã gặp thì phần lớn là điền từ
  run(kind === 'sai' ? 'Ôn cụm từng sai' : 'Làm cụm chưa làm', [`Cần ôn lại ở ${epShort(l)}`, againUrl(l)],
    list.map((e, i) => state.srs[e.id] && i % 3 ? freshCloze(e.id) : guessQ(e.p, e.lesson.sessions[e.si].phrases)), { onFirst: answered });
}

const groupList = (l, d) => `<ol class="list">${groups(l, d).map(g => `<li><a class="item" href="${sessionUrl(l, g.si)}"><b>${esc(g.s.title)}</b>
  <small>${g.s.phrases.slice(0, 4).map(p => esc(p.en)).join(', ')}…</small><span class="st">${doneCount(l, g.si)}/${EX.length} bài</span></a></li>`).join('')}</ol>`;
function lessonPage(l) {
  app.innerHTML = `${crumbs(toHome(), ...toEp(l))}
    <h1>${esc(epShort(l))} · ${partName(l)}</h1>
    <p class="muted">${l.special ? `${countOf(l)} cụm khó hơn của ${isFilm(l) ? 'cả phim' : 'cả tập'}, không có trong ${otherParts(l)}.` : `Phút ${mmss(l.from)}–${mmss(l.to)} trong phim.`} Bạn đã học phần này <b>${clockText(partTime(l))}</b>.</p>
    ${l.special ? groupList(l, 1) : `<ul class="boxes${l.days.length % 3 ? ' two' : ' three'}">${l.days.map((_, i) => {
      const d = i + 1, list = groups(l, d), t = spent(`${l.id}/d${d}`);
      return box(dayUrl(l, d), dayName(l, d), l.scenes ? l.scenes[i] : `${d > 1 ? `Ôn lại Day ${d - 1}, rồi học ` : ''}${dayPhrases(l, d).length} cụm mới`, [l.scenes ? `${sceneTime(l, d)} · ${dayPhrases(l, d).length} cụm` : '', groupsDone(l, list), t ? `⏱ ${clockText(t)}` : ''].filter(Boolean).join(' · '));
    }).join('')}</ul>`}
    <div class="bar"><a class="btn" href="${lessonUrl(l)}/test">Kiểm tra cả ${partName(l)}</a>
      <button class="ghost" id="word">Tải bài tập (Word)</button><button class="ghost" id="excel">Tải danh sách từ (Excel)</button></div>
    <p id="dlMsg" role="status"></p>`;
  $('word').onclick = () => wordFile(l);
  $('excel').onclick = () => excelFile(l).catch(() => { $('dlMsg').textContent = 'Chưa tạo được tệp Excel. Bạn kiểm tra mạng rồi thử lại nhé.'; });
}

function dayPage(l, d) {
  const old = d > 1 && state.done[`${l.id}/d${d}/review`];
  app.innerHTML = `${crumbs(toHome(), ...toEp(l), toPart(l))}<h1>${dayName(l, d)}${l.scenes ? `: ${esc(l.scenes[d - 1])}` : ''}</h1>
    ${l.scenes ? `<p class="muted">${sceneTime(l, d)} trong phim.</p>` : ''}${d > 1 && !l.scenes ? `<section class="again"><h3>Ôn Day ${d - 1} trước nhé</h3><p>15 câu, ưu tiên các cụm bạn từng trả lời sai.${old ? ` Lần trước bạn đúng <b>${old}</b>.` : ''}</p>
      <div class="bar"><a class="btn" href="${dayUrl(l, d)}/review">Ôn tập Day ${d - 1}</a></div></section><h2>Học Day ${d}</h2>` : ''}
    <p>${dayPhrases(l, d).length} cụm mới, chia thành ${groups(l, d).length} nhóm nhỏ. Xong nhóm nào thì nghỉ một chút rồi học tiếp.</p>
    ${groupList(l, d)}
    <div class="bar"><a class="btn" href="${dayUrl(l, d)}/test">Kiểm tra ${dayName(l, d)}</a>${l.days[d] ? `<a class="btn ghost" href="${dayUrl(l, d + 1)}">Sang ${dayName(l, d + 1)}</a>` : ''}</div>`;
}
/** 15 câu ôn Day trước: cụm từng sai nhiều đứng trước, còn lại chọn ngẫu nhiên. */
function dayReview(l, d) {
  const miss = p => (state.srs[p.id] || {}).miss || 0;
  const qs = shuffle(dayPhrases(l, d - 1)).sort((a, b) => miss(b) - miss(a)).slice(0, 15);
  run(`Ôn tập Day ${d - 1}`, toDay(l, d), shuffle(qs).map((p, i) => i % 3 ? freshCloze(p.id) : guessQ(p, dayPhrases(l, d - 1))),
    { onFirst: answered, onDone: (a, n) => { state.done[`${l.id}/d${d}/review`] = `${a}/${n}`; save(); }, ep: l });
}

/** Thẻ từ đi theo thứ tự: câu thoại trong phim, công thức in đỏ, rồi các ví dụ khác. */
const formula = p => `<div class="formula"><p lang="en">${esc(p.en)}</p><p class="vi">${esc(p.vi)} <span class="tag">${esc(p.lv)}</span></p></div>`;
function phraseCard(p, l) {
  const before = metBefore(p.id, l), other = metElsewhere(p.id, l);
  return `<details class="phrase"><summary lang="en"><span>${marked(p.head || p.line[0])}</span></summary><div class="body">
    <div class="film"><p>${sayBtn(plain(p.line[0]))} ${filmBtn(l, p.t)}</p>${p.head ? `<p class="full" lang="en">${marked(p.line[0])}</p>` : ''}<p><b>${esc(p.line[1])}</b></p><p class="small muted">Phút ${mmss(p.t)}. ${esc(p.scene)}</p></div>
    ${formula(p)}
    <dl><dt>Cách dùng</dt><dd>${esc(p.use)}</dd><div class="warn"><dt>Dễ nhầm</dt><dd>${esc(p.tip)}</dd></div></dl>
    <h4>Ví dụ khác</h4>
    <ul class="ctx">${p.x.map(([c, en, vi]) => `<li><small>${esc(c)}</small><div class="en" lang="en">${marked(en)}</div><div>${esc(vi)}</div>${sayBtn(plain(en))}</li>`).join('')}</ul>
    ${before ? `<p class="again small"><b>Từng xuất hiện ở ${esc(epName(before))}, ${mmss(before.t)}</b> (lúc đó chưa học)<br><span lang="en">${esc(before.en)}</span></p>` : ''}
    ${other.length ? `<div class="again small"><b>Cũng gặp ở phim khác</b>${other.map(h => `<p>${esc(epName(h))}, phút ${mmss(h.t)}: <span lang="en">${esc(h.en)}</span></p>`).join('')}</div>` : ''}</div></details>`;
}

function sessionPage(l, si) {
  const s = l.sessions[si], again = metAgain(l, si), d = dayOf(l, si), last = dayRange(l, d)[1] - 1;
  app.innerHTML = `${crumbs(toHome(), ...toEp(l), ...(l.special ? [] : [toPart(l)]), toDay(l, d))}
    <h1>${esc(s.title)}</h1><p class="muted">Đoạn phim ${mmss(s.from)}–${mmss(s.to)} · ${s.phrases.length} cụm mới</p>
    <div class="bar"><a class="btn" href="#bai-tap" id="toEx">Tới phần bài tập</a></div>
    ${again.length ? `<section class="again"><h3>Gặp lại</h3><p>Trong các câu thoại này có cụm bạn đã học. Bạn thử nhớ lại, rồi bấm vào câu để xem.</p>${again.map(a => `<details class="phrase"><summary lang="en"><span>${esc(a.hit.en)}</span></summary><div class="body">
      <p>${sayBtn(a.hit.en)} ${filmBtn(l, a.hit.t)} <span class="small muted">Phút ${mmss(a.hit.t)}</span></p>${formula(a.p)}
      <p class="small muted">Học ở ${esc(taughtAt(a, l))}.</p></div></details>`).join('')}
      <div class="bar"><a class="btn" href="${sessionUrl(l, si)}/again">Làm nhanh ${again.length} câu</a></div></section>` : ''}
    <div class="between"><h2>Cụm từ mới</h2><button class="say" id="openAll">Mở tất cả</button></div>
    <p class="muted">Đọc câu thoại, thử đoán nghĩa phần tô vàng, rồi bấm vào câu để xem công thức và ví dụ.</p><div id="words">${s.phrases.map(p => phraseCard(p, l)).join('')}</div>
    <h2 id="bai-tap">Bài tập</h2><ol class="list">${EX.map(([k, name, sub], i) => `<li><a class="item" href="${sessionUrl(l, si)}/${k}"><b>${i + 1}. ${name}</b><small>${sub}</small>
      <span class="st">${state.done[doneKey(l, si, k)] || ''}</span></a></li>`).join('')}</ol>
    <div class="bar">${si < last ? `<a class="btn ghost" href="${sessionUrl(l, si + 1)}">Sang nhóm tiếp theo</a>` : `<a class="btn ghost" href="${toDay(l, d)[1]}">Về ${toDay(l, d)[0]}</a>`}</div>`;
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
    case 'choose': return s.choose.map(c => ({ kind: 'pick', id: c.id, ask: 'Chọn cụm hợp nhất với chỗ trống.', en: c.q, a: c.a, opts: shuffle(c.opts), why: c.why }));
    case 'reverse': return shuffle(s.phrases).map(p => ({ kind: 'reverse', id: p.id, vi: p.r[0], ans: p.r[1], en: p.en }));
    case 'again': return metAgain(l, si).map(a => freshCloze(a.id));
  }
}

/** Chạy một loạt câu. Người học qua lại tự do giữa các câu; câu sai được hỏi lại ở cuối, câu bỏ qua được nhắc khi xong. */
function run(title, back, list, { onFirst = () => {}, onDone = () => {}, after = null, ep = null } = {}) {
  const items = list.map(q => ({ q })), total = list.length, here = location.hash;   // mỗi câu: { q, retry, box, ok }
  const open = x => x.ok === undefined;
  let pos = 0;
  const go = n => { pos = n; hush(); window.scrollTo(0, 0); n < items.length ? show() : end(); };
  const dots = () => `<ol class="dots">${items.map((x, i) => `<li><button class="${open(x) ? '' : x.ok ? 'ok' : 'no'}" data-n="${i}" ${i === pos ? 'aria-current="step"' : ''}
    aria-label="Câu ${i + 1}, ${open(x) ? 'chưa làm' : x.ok ? 'đúng' : 'sai'}">${i + 1}</button></li>`).join('')}</ol>`;
  const wireDots = () => app.querySelectorAll('.dots button').forEach(b => { b.onclick = () => go(+b.dataset.n); });

  function show() {
    const it = items[pos];
    app.innerHTML = `${crumbs(back)}<h1>${esc(title)}</h1>${dots()}
      <p class="small muted">Câu ${pos + 1}/${items.length}${it.retry ? ' · hỏi lại câu sai' : ''}</p><div id="slot"></div>
      <div class="bar steps"><button class="ghost" id="prev" ${pos ? '' : 'disabled'}>‹ Câu trước</button><button id="next"></button></div>`;
    wireDots();
    $('prev').onclick = () => go(pos - 1);
    const next = target => {
      $('next').textContent = target < items.length ? 'Câu sau ›' : 'Xem kết quả ›';
      $('next').className = open(it) ? 'ghost' : '';
      $('next').onclick = () => { if (open(it) && !it.retry && it.q.id) skipped(it.q.id); go(target); };
    };
    next(pos + 1);
    if (it.box) {      // quay lại câu cũ: giữ nguyên chữ đã gõ hoặc kết quả
      $('slot').append(it.box);
      (open(it) && it.box.querySelector('input,textarea,.opts button') || $('next')).focus({ preventScroll: true });
      return;
    }
    it.box = Object.assign(document.createElement('div'), { className: 'card', id: 'qbox' });
    $('slot').append(it.box);
    const finish = (ok, html, cls = ok ? 'ok' : 'no') => {
      if (location.hash !== here || items[pos] !== it) return;
      it.ok = ok;
      if (!it.retry) onFirst(it.q, ok);
      if (!ok) items.push({ q: it.q, retry: true });
      if (cls !== 'mid') sound.play(ok ? 'right' : 'wrong', null, 0.09);
      it.box.insertAdjacentHTML('beforeend', `<div class="fb ${cls}" role="status">${html}</div>`);
      app.querySelector('.dots').outerHTML = dots(); wireDots();
      const later = items.findIndex((x, i) => i > pos && open(x));   // vừa làm xong thì sang câu chưa làm gần nhất
      next(later < 0 ? items.length : later);
      $('next').focus({ preventScroll: true }); $('next').scrollIntoView({ block: 'nearest' });
    };
    ({ pick, cloze, reverse })[it.q.kind](it.q, it.box, finish);
  }

  function end() {
    const first = items.filter(x => !x.retry), left = first.filter(open).length, right = first.filter(x => x.ok).length;
    if (!left) onDone(right, total);
    const names = pickOut => [...new Set(first.filter(x => x.q.id && pickOut(x)).map(x => x.q.id))].map(id => `<b lang="en">${esc(PHRASES.get(id).p.en)}</b>`).join(', ');
    const wrong = names(x => x.ok === false), undone = names(open), todo = items.findIndex(open);
    app.innerHTML = `${crumbs(back)}<h1>${left ? `Còn ${left} câu chưa làm` : right === total ? 'Đúng hết luôn!' : 'Xong rồi!'}</h1>${dots()}
      <p>Bạn trả lời đúng ngay lần đầu <b>${right}/${total}</b> câu.${!left && todo >= 0 ? ' Các câu sai vẫn đang chờ bạn làm lại.' : ''}</p>
      ${wrong || undone ? `<div class="card">${wrong ? `<p>Cụm trả lời sai: ${wrong}</p>` : ''}${undone ? `<p>Cụm bỏ qua: ${undone}</p>` : ''}${ep ? `<p class="muted">Các cụm này nằm trong <a href="${againUrl(ep)}">danh sách cần ôn của ${esc(epShort(ep))}</a>.</p>` : ''}</div>` : ''}
      <div class="bar">${todo >= 0 ? `<button id="todo">${left ? 'Làm câu còn lại' : 'Làm lại câu sai'}</button>` : after ? `<a class="btn" href="${after[1]}">${esc(after[0])}</a>` : ''}
        <a class="btn ${todo >= 0 || after ? 'ghost' : ''}" href="${back[1]}">Quay lại</a><button class="ghost" id="redo">Làm lại từ đầu</button></div>`;
    wireDots();
    if (todo >= 0) $('todo').onclick = () => go(todo);
    $('redo').onclick = route;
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
  const want = answers(q.en), text = plain(q.en); let n = 0;
  const e = PHRASES.get(q.id);
  box.innerHTML = `${q.listen && canHear(text) ? `<div class="bar">${actorBtn(text)}${say1(text, '🔊', FILM[text] ? 'Giọng rõ' : 'Nghe')}${say1(text, '🐢 Nghe chậm', 'Nghe chậm', 'data-rate="0.6"')}${q.film}</div>` : ''}
    <form><p class="q" lang="en">${parts(q.en).map((x, i) => i % 2 ? `<input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Chỗ trống ${++n}" style="width:${Math.max(5, want[n - 1][0].length + 3)}ch">` : esc(x)).join('')}</p>
    <p id="vi" ${q.listen && canHear(text) ? 'hidden' : ''}>${esc(q.vi)}</p><p id="tip" class="muted" role="status"></p>
    <div class="bar"><button>Kiểm tra</button><button type="button" class="ghost" id="hint">Gợi ý</button></div></form>`;
  const inputs = [...box.querySelectorAll('input')], tip = $('tip');
  inputs[0].focus({ preventScroll: true });
  if (q.listen) actor(text);
  $('hint').onclick = () => {
    if ($('vi').hidden) { $('vi').hidden = false; inputs[0].focus(); return; }
    tip.textContent = 'Chữ cái đầu: ' + want.map(a => a[0].split(' ').map(w => w[0] + '_'.repeat(Math.max(0, w.length - 1))).join(' ')).join('  /  ');
    inputs[0].focus();
  };
  // câu có nhiều chỗ trống: Enter sang chỗ trống kế tiếp, hết chỗ trống mới kiểm tra
  inputs.forEach((i, k) => { i.onkeydown = ev => { const rest = inputs.slice(k + 1).find(x => !x.value.trim()); if (ev.key === 'Enter' && i.value.trim() && rest) { ev.preventDefault(); rest.focus(); } }; });
  box.querySelector('form').onsubmit = ev => {
    ev.preventDefault();
    const good = inputs.map((i, k) => same(i.value, want[k])), ok = good.every(Boolean);
    const empty = inputs.every(i => !i.value.trim()), near = !ok && inputs.every((i, k) => good[k] || close(i.value, want[k]));
    inputs.forEach(i => { i.readOnly = true; });
    box.querySelector('form > .bar').remove(); $('vi').hidden = false; tip.remove();
    finish(ok, `<p><b>${ok ? 'Đúng rồi!' : near ? 'Gần đúng rồi, bạn xem lại chính tả hoặc cách chia động từ. Câu đầy đủ là:' : empty ? 'Câu đầy đủ là:' : 'Chưa đúng. Câu đầy đủ là:'}</b></p><p class="en" lang="en">${marked(q.en)} ${sayBtn(text)}</p>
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
    ev.preventDefault();
    ta.readOnly = true; form.querySelector('.bar').remove();
    const model = pretty(q.ans[0]);
    if (same(ta.value, q.ans)) return finish(true, `<p><b>Đúng rồi!</b></p><p class="en" lang="en">${esc(model)} ${sayBtn(model)}</p>`);
    if (!ta.value.trim()) return finish(false, `<p><b>Câu mẫu là:</b></p><p class="en" lang="en">${esc(model)} ${sayBtn(model)}</p>`);
    box.insertAdjacentHTML('beforeend', `<div class="fb mid" id="self" role="status"><p><b>Khác câu mẫu.</b> Câu mẫu là:</p><p class="en" lang="en">${esc(model)} ${sayBtn(model)}</p>
      <p>Một câu có thể có nhiều cách nói. Bạn so lại xem câu của mình có đúng không?</p><div class="bar"><button id="mine">Câu của mình cũng đúng</button><button class="ghost" id="redoIt">Mình sai, hỏi lại sau</button></div></div>`);
    const end = ok => { $('self').querySelector('.bar').remove(); finish(ok, ok ? '<p>Đã tính là đúng.</p>' : '<p>Câu này sẽ quay lại ở cuối bài.</p>', 'mid'); };
    $('mine').onclick = () => end(true); $('redoIt').onclick = () => end(false);
  };
}
/** Câu mẫu thường được soạn không có dấu cuối câu; thêm vào khi hiển thị. */
/** Viết hoa chữ đầu và thêm dấu cuối câu; câu cuối cùng là câu hỏi thì thêm dấu hỏi. */
function pretty(s) {
  if (/[.?!]$/.test(s)) return s;
  const last = s.split(/(?<=[.?!]) /).pop(), ask = /^(do|does|did|can|could|would|will|should|may|what|what's|how|how's|how'd|which|where|where's|when|why|who|who's|want|need|is|are|am|anybody|anyone|anything) /i.test(last) && !/^(what an?|do not|when) /i.test(last);
  return s[0].toUpperCase() + s.slice(1) + (ask ? '?' : '.');
}

// ---------- Nói và viết ----------
function openTask(l, si, ex) {
  const s = l.sessions[si], items = ex === 'talk' ? s.talk : [s.write], name = EX.find(e => e[0] === ex)[1], key = doneKey(l, si, ex);
  const drafts = state.drafts[key] || [];
  app.innerHTML = `${crumbs(toDay(l, dayOf(l, si)), [s.title, sessionUrl(l, si)])}<h1>${name}</h1>
    <p>${ex === 'talk' ? 'Nói to câu trả lời trước, rồi viết lại. Xong mới mở câu mẫu để so.' : 'Dùng ít nhất 3 cụm của nhóm này. Bấm vào cụm để xem nghĩa.'}</p>
    ${ex === 'write' ? `<p>${s.phrases.map(p => `<button class="say" title="${esc(p.vi)}" data-m="${esc(p.vi)}" lang="en">${esc(p.en)}</button>`).join(' ')}</p><p id="mean" class="muted" role="status"></p>` : ''}
    ${items.map(([q, a], i) => `<div class="card"><p><b>${esc(q)}</b></p><textarea rows="${ex === 'talk' ? 3 : 7}" data-i="${i}" lang="en" aria-label="${esc(q)}">${esc(drafts[i] || '')}</textarea>
      <details><summary>Xem câu mẫu</summary><p class="en" lang="en">${esc(a)} ${sayBtn(a)}</p></details></div>`).join('')}
    <div class="bar"><button id="fin">Đánh dấu đã làm</button><button class="ghost" id="copy">Sao chép để nhờ sửa bài</button></div><p id="msg" role="status"></p>`;
  const tas = [...app.querySelectorAll('textarea')];
  tas.forEach(t => t.oninput = () => { state.drafts[key] = tas.map(x => x.value); save(); });
  app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { $('mean').textContent = `${b.textContent}: ${b.dataset.m}`; });
  $('fin').onclick = () => { if (!tas.some(t => t.value.trim())) { $('msg').textContent = 'Bạn viết ít nhất một câu trước nhé.'; tas[0].focus(); return; } state.done[key] = '✓'; save(); location.hash = sessionUrl(l, si); };
  $('copy').onclick = async () => {
    const text = `Sửa giúp mình bài tiếng Anh này: chỉ ra lỗi, giải thích bằng tiếng Việt và gợi ý câu tự nhiên hơn.\nCụm từ của bài học: ${s.phrases.map(p => p.en).join('; ')}\n\n` + items.map(([q], i) => `${q}\n${tas[i].value}`).join('\n\n');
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
  run('Ôn hôm nay', ['Tất cả phim', '#/'], shuffle(ids).slice(0, 30).map(freshCloze), { onFirst: (q, ok) => { answered(q, ok); reviewed(q.id, ok); } });
}
function testPage(l, d) {
  const all = d ? dayPhrases(l, d) : l.sessions.flatMap(s => s.phrases);
  const qs = shuffle(all).slice(0, d ? 15 : 20).map((p, i) => i % 4 === 0 ? guessQ(p, all) : i % 4 === 3 ? { kind: 'reverse', id: p.id, vi: p.r[0], ans: p.r[1], en: p.en } : freshCloze(p.id));
  run(d ? `Kiểm tra ${dayName(l, d)}` : `Kiểm tra cả ${partName(l)}`, d ? toDay(l, d) : toPart(l), qs, { onFirst: answered, ep: l });
}

// ---------- Tải về ----------
function download(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const fileName = l => `${l.show}${isFilm(l) ? '' : ` S${l.season}E${l.episode}`} ${partName(l)}`;
const gap = s => parts(s).map((x, i) => i % 2 ? '__________' : esc(x)).join('');
function wordFile(l) {
  const body = l.sessions.map((s, i) => `<h2>${groupName(l, i)}. ${esc(s.title)}</h2>
    <table border="1" cellspacing="0" cellpadding="5"><tr><th>Trong phim</th><th>Công thức</th><th>Nghĩa</th><th>Ví dụ khác</th></tr>
    ${s.phrases.map(p => `<tr><td>${esc(plain(p.line[0]))} (${mmss(p.t)})<br><i>${esc(p.line[1])}</i></td><td style="color:#b3202e"><b>${esc(p.en)}</b></td><td>${esc(p.vi)}</td><td>${esc(plain(p.x[0][1]))}<br><i>${esc(p.x[0][2])}</i></td></tr>`).join('')}</table>
    <h3>A. Điền cụm từ</h3><ol>${s.phrases.map(p => `<li>${gap(p.g[0])}<br><i>${esc(p.g[1])}</i></li>`).join('')}</ol>
    <h3>B. Chọn cụm hợp cảnh</h3><ol>${s.choose.map(c => `<li>${esc(c.q)} (${c.opts.map(esc).join(' / ')})</li>`).join('')}</ol>
    <h3>C. Dịch sang tiếng Anh</h3><ol>${s.phrases.map(p => `<li>${esc(p.r[0])}</li>`).join('')}</ol>
    <h3>D. Phản xạ hội thoại</h3><ol>${s.talk.map(t => `<li>${esc(t[0])}</li>`).join('')}</ol>
    <h3>E. Viết</h3><p>${esc(s.write[0])}</p>`).join('');
  const keys = l.sessions.map((s, i) => `<h3>${groupName(l, i)}</h3><p><b>A.</b> ${s.phrases.map((p, k) => `${k + 1}. ${answers(p.g[0]).map(a => esc(a[0])).join(' ... ')}`).join('; ')}</p>
    <p><b>B.</b> ${s.choose.map((c, k) => `${k + 1}. ${esc(c.a)}`).join('; ')}</p><p><b>C.</b> ${s.phrases.map((p, k) => `${k + 1}. ${esc(pretty(p.r[1][0]))}`).join(' ')}</p>
    <p><b>D.</b> ${s.talk.map((t, k) => `${k + 1}. ${esc(t[1])}`).join(' ')}</p><p><b>E.</b> ${esc(s.write[1])}</p>`).join('');
  download(new Blob(['\ufeff', `<html><head><meta charset="utf-8"><style>body{font-family:Calibri,sans-serif;font-size:11pt}table{border-collapse:collapse}</style></head><body>
    <h1>${esc(l.show)}, ${isFilm(l) ? '' : `Season ${l.season}, Ep. ${l.episode}, `}${partName(l)}</h1>${body}<br style="page-break-before:always"><h2>Đáp án</h2>${keys}</body></html>`], { type: 'application/msword' }), fileName(l) + '.doc');
}
let xlsxLib;
async function excelFile(l) {
  xlsxLib ||= new Promise((ok, no) => { document.head.append(Object.assign(document.createElement('script'), { src: '../xlsx.full.min.js', onload: ok, onerror: () => { xlsxLib = null; no(new Error('xlsx')); } })); });
  await xlsxLib;
  const rows = l.sessions.flatMap((s, i) => s.phrases.map(p => ({ ...(l.special ? {} : l.scenes ? { 'Phân cảnh': dayOf(l, i) } : { 'Day': dayOf(l, i) }), 'Nhóm': i - dayRange(l, dayOf(l, i))[0] + 1, 'Phút': mmss(p.t), 'Câu trong phim': plain(p.line[0]), 'Dịch': p.line[1], 'Công thức': p.en, 'Nghĩa': p.vi, 'Mức': p.lv, 'Cách dùng': p.use, 'Dễ nhầm': p.tip,
    ...Object.fromEntries(p.x.map((x, k) => [`Ví dụ ${k + 1}`, plain(x[1])])) })));
  const ws = XLSX.utils.json_to_sheet(rows), wb = XLSX.utils.book_new();
  ws['!cols'] = [...(l.special ? [] : [l.scenes ? 10 : 6]), 7, 7, 44, 44, 28, 34, 6, 50, 50, 44, 44, 44, 44].map(wch => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws, 'Từ vựng'); XLSX.writeFile(wb, fileName(l) + '.xlsx');
}

// ---------- Đăng nhập ----------
/* Chỉ chặn người xem thông thường: trang tĩnh trong repo công khai nên ai mở thẳng repo vẫn xem được tệp.
   data/login.json chỉ chứa mã băm; đổi mật khẩu bằng tools/login.py. */
const PASS = 'learn-login';
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
async function passHash(user, password, { salt, rounds }) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`${user.trim().toLowerCase()}\n${password.trim()}`), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt.match(/../g), h => parseInt(h, 16)), iterations: rounds }, key, 256));
}
/** Chờ tới khi đăng nhập đúng. Trình duyệt đã đăng nhập thì vào thẳng, trừ khi mật khẩu đã đổi. */
async function login() {
  const lock = await fetchJson('data/login.json');
  let saved = null;
  try { saved = localStorage.getItem(PASS); } catch (e) { console.warn('Không đọc được lần đăng nhập trước', e); }
  if (saved === lock.hash) return;
  document.body.classList.add('locked');
  app.innerHTML = `<form class="card login" id="login">
    <div class="wreath" aria-hidden="true">🎄</div>
    <h1>Học qua phim</h1><p class="muted">Bạn đăng nhập để vào học nhé.</p>
    <label for="user">Tên đăng nhập</label><input id="user" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required>
    <label for="pass">Mật khẩu</label><input id="pass" type="password" autocomplete="current-password" required>
    <label class="show"><input type="checkbox" id="peek"> Hiện mật khẩu</label>
    <p id="loginMsg" role="alert"></p><button>Vào học</button></form>`;
  $('peek').onchange = e => { $('pass').type = e.target.checked ? 'text' : 'password'; };
  $('user').focus();
  await new Promise(done => {
    $('login').onsubmit = async e => {
      e.preventDefault();
      const btn = $('login').querySelector('button'); btn.disabled = true; $('loginMsg').textContent = '';
      try {
        if (await passHash($('user').value, $('pass').value, lock) === lock.hash) {
          try { localStorage.setItem(PASS, lock.hash); } catch (x) { console.warn('Không nhớ được lần đăng nhập này', x); }
          return done();
        }
        $('loginMsg').textContent = 'Tên đăng nhập hoặc mật khẩu chưa đúng. Bạn thử lại nhé.'; $('pass').select();
      } catch (x) { console.error(x); $('loginMsg').textContent = 'Trình duyệt này không đăng nhập được. Bạn thử mở bằng Chrome hoặc Safari bản mới nhé.'; }
      btn.disabled = false;
    };
  });
  document.body.classList.remove('locked');
}
$('logout').onclick = () => { try { localStorage.removeItem(PASS); } catch (e) { console.warn('Không đăng xuất được', e); } location.reload(); };

// ---------- Điều hướng ----------
/** Nút ông già Noel: về trang vừa xem; nếu mở thẳng vào trang này thì lên trang cấp trên. */
const trail = [];
function mark() {
  const at = location.hash || '#/';
  if (trail[trail.length - 2] === at) trail.pop(); else if (trail[trail.length - 1] !== at) trail.push(at);
  $('back').hidden = at === '#/';
}
$('back').onclick = () => { if (trail.length > 1) return history.back(); const up = app.querySelectorAll('p.small a[href^="#/"]'); location.hash = up.length ? up[up.length - 1].getAttribute('href') : '#/'; };
function route() {
  mark();
  hush(); window.scrollTo(0, 0);
  const [id, sn, ex, kind] = location.hash.replace(/^#\/?/, '').split('/');
  const name = Object.keys(SHOWS).find(k => SHOWS[k].slug === id), l = LESSONS.find(x => x.id === id);
  const day = l && /^d[1-9]$/.test(sn) && l.days[sn[1] - 1] ? +sn[1] : 0, si = +sn - 1;
  setClock(l, day || (l && l.sessions[si] ? dayOf(l, si) : 0));
  if (id === 'review') return reviewPage();
  const film = name && LESSONS.find(x => x.show === name && isFilm(x));
  if (film && sn === 'on-lai') return ex ? againRun(film, ex) : againPage(film);
  if (name) { const m = /^s(\d+)e(\d+)$/.exec(sn || ''); if (film || !m) return showPage(name);
    const own = LESSONS.find(x => x.show === name && x.season === +m[1] && x.episode === +m[2]);
    if (own && ex === 'on-lai') return kind ? againRun(own, kind) : againPage(own);
    return episodePage(name, +m[1], +m[2]); }
  if (!l) return home();
  if (day && !l.special) return ex === 'review' && day > 1 && !l.scenes ? dayReview(l, day) : ex === 'test' ? testPage(l, day) : dayPage(l, day);
  if (sn === 'test') return testPage(l); if (!l.sessions[si]) return lessonPage(l);
  if (ex === 'talk' || ex === 'write') return openTask(l, si, ex);
  const qs = ex && questions(l, si, ex);
  if (!qs || !qs.length) return sessionPage(l, si);
  const title = ex === 'again' ? 'Gặp lại' : EX.find(e => e[0] === ex)[1];
  const follow = EX[EX.findIndex(e => e[0] === ex) + 1];
  run(title, [l.sessions[si].title, sessionUrl(l, si)], qs, {
    onFirst: answered, ep: l, after: ex === 'again' ? null : [`Bài tiếp: ${follow[1]}`, `${sessionUrl(l, si)}/${follow[0]}`],
    onDone: (r, n) => { if (ex !== 'again') { state.done[doneKey(l, si, ex)] = `${r}/${n}`; save(); } },
  });
}
async function fetchJson(u) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
/** Trình duyệt có thể giữ index.html cũ vài phút sau khi đăng bản mới; nếu vậy thì tự tải lại một lần. */
async function freshPage() {
  const mine = document.querySelector('script[src^="app.js"]').getAttribute('src');
  const r = await fetch('index.html', { cache: 'no-cache' }), live = r.ok && (/app\.js\?v=\d+/.exec(await r.text()) || [])[0];
  if (!live || live === mine || sessionStorage.getItem('reloaded') === live) return;
  sessionStorage.setItem('reloaded', live); location.reload();
}
(async () => {
  freshPage().catch(e => console.warn('Không kiểm tra được bản mới', e));
  try {
    await login();
    [LESSONS, SEEN, SHOWS, VOICES] = await Promise.all(['data/lessons.json', 'data/seen.json', 'shows.json', 'data/voices.json'].map(fetchJson));
  } catch (e) { console.error(e); app.innerHTML = '<h1>Chưa tải được bài học</h1><p>Bạn kiểm tra mạng rồi tải lại trang nhé.</p>'; return; }
  FILM = await fetch('data/film.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));   // không có tệp này thì chỉ dùng giọng rõ
  LESSONS.forEach(l => l.sessions.forEach((s, si) => s.phrases.forEach(p => PHRASES.set(p.id, { p, lesson: l, si }))));
  await findVideos().catch(e => console.warn('Không đọc được video đã gắn', e));
  showDue(); window.addEventListener('hashchange', route); route();
})();
