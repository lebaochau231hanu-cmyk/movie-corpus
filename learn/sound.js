'use strict';
// Tiếng khi bấm. Mọi tiếng được tạo ngay trong trình duyệt bằng Web Audio, không cần tệp âm thanh.
//   tap   nút, hộp quà, đường dẫn     word  mở hoặc đóng một cụm từ
//   pick  chọn đáp án                 air   bấm vào chỗ trống (rất nhẹ)
//   right, wrong  kết quả câu trả lời (app.js gọi)
const sound = (() => {
  const KEY = 'learn-sound', VOLUME = 0.55;
  const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];   // ngũ cung: bấm cụm nào cũng thuận tai
  let ctx = null, on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { console.warn('Không đọc được cài đặt tiếng', e); }

  /** Một nốt ngắn trượt từ tần số f0 tới f1 rồi tắt dần trong len giây. */
  function tone(c, out, t, { f0, f1 = f0, slide = 0.04, len, vol, type = 'sine' }) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + slide);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.01);
  }
  /** Tiếng "tách" rất ngắn ở đầu cú bấm, giúp nghe rõ và chắc tay. */
  function tick(c, out, t, { freq, len, vol }) {
    const n = Math.ceil(c.sampleRate * len), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9; g.gain.value = vol;
    s.connect(f).connect(g).connect(out); s.start(t);
  }
  const bell = (c, out, t, f, vol, len) => { tone(c, out, t, { f0: f, len, vol }); tone(c, out, t, { f0: f * 2.76, len: len * 0.4, vol: vol * 0.22 }); };

  const KINDS = {
    tap(c, out, t) { tick(c, out, t, { freq: 2600, len: 0.012, vol: 0.5 }); tone(c, out, t, { f0: 330, f1: 170, len: 0.08, vol: 0.5 }); },
    pick(c, out, t) {
      tick(c, out, t, { freq: 4200, len: 0.009, vol: 0.6 }); tone(c, out, t, { f0: 720, f1: 480, slide: 0.02, len: 0.05, vol: 0.32, type: 'triangle' });
      tick(c, out, t + 0.045, { freq: 3000, len: 0.008, vol: 0.35 });
    },
    word(c, out, t, { n = 0, closing = false } = {}) {
      const f = NOTES[n % NOTES.length];
      if (closing) return tone(c, out, t, { f0: f * 0.75, f1: f * 0.45, slide: 0.07, len: 0.12, vol: 0.32 });
      tone(c, out, t, { f0: f * 0.6, f1: f, slide: 0.035, len: 0.2, vol: 0.4 }); tone(c, out, t + 0.03, { f0: f * 2, len: 0.12, vol: 0.07 });
    },
    air(c, out, t) { tone(c, out, t, { f0: 260, f1: 180, len: 0.045, vol: 0.13 }); },
    right(c, out, t) { bell(c, out, t, 783.99, 0.26, 0.35); bell(c, out, t + 0.09, 1174.66, 0.26, 0.55); },
    wrong(c, out, t) { tone(c, out, t, { f0: 294, f1: 277, len: 0.16, vol: 0.32 }); tone(c, out, t + 0.11, { f0: 233, f1: 208, slide: 0.1, len: 0.24, vol: 0.32 }); },
  };

  function play(kind, opt, delay = 0) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!on || !AC) return;
    try {
      ctx ||= new AC({ latencyHint: 'interactive' });
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      const out = ctx.createGain(); out.gain.value = VOLUME; out.connect(ctx.destination);
      KINDS[kind](ctx, out, ctx.currentTime + 0.004 + delay, opt);
    } catch (e) { console.warn('Không phát được tiếng', e); }
  }

  /** Chọn tiếng theo thứ vừa được bấm. */
  function click(el) {
    if (el.closest('video')) return;
    const word = el.closest('.phrase > summary, [data-m]');
    if (word) {
      const item = word.closest('.phrase') || word;
      return play('word', { n: [...item.parentNode.children].filter(x => x.matches('.phrase, [data-m]')).indexOf(item), closing: !!item.open });
    }
    play(el.closest('.opts button') ? 'pick' : el.closest('a, button, summary') ? 'tap' : 'air');
  }
  // Chuột: kêu ngay lúc nhấn xuống cho liền tay. Cảm ứng và bàn phím: chờ click, để lúc cuộn trang không kêu.
  let pressed = false;
  addEventListener('pointerdown', ev => {
    pressed = ev.pointerType === 'mouse' && ev.button === 0;
    if (pressed && ev.clientX < document.documentElement.clientWidth) click(ev.target);
  }, true);
  addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    if (pressed && ev.detail) { pressed = false; return; }
    click(ev.target);
  }, true);

  const btn = document.getElementById('sndBtn');
  function show() {
    const label = on ? 'Tắt tiếng bấm' : 'Bật tiếng bấm';
    btn.textContent = on ? '🔔' : '🔕'; btn.title = label; btn.setAttribute('aria-label', label);
  }
  btn.onclick = () => {
    on = !on; show(); play('tap');
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { console.warn('Không lưu được cài đặt tiếng', e); }
  };
  show();
  return { play, KINDS };
})();
