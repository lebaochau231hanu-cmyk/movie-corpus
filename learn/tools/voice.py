#!/usr/bin/env python3
"""Tạo giọng đọc cho một bài bằng Gemini TTS (Google AI Studio).

    GEMINI_API_KEY=... python3 learn/tools/voice.py friends-s01e01-p1 [tên lượt ...]

Đọc cảm xúc từng câu ở learn/voices/<bài>.txt, thu nhiều câu trong một lượt gọi (gói miễn phí
chỉ cho khoảng 10 lượt mỗi ngày), cắt ra ở các quãng lặng, rồi lưu learn/audio/*.mp3 và
learn/data/voices.json (câu -> tên tệp). Câu đã có tệp thì bỏ qua. Cần ffmpeg và
pip install numpy pocketsphinx.
Sau khi chạy hãy kiểm tra lại từng câu bằng learn/tools/voice_check.py.
"""
import base64, hashlib, io, json, os, re, subprocess, sys, urllib.error, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from pocketsphinx import Decoder

LEARN = Path(__file__).resolve().parent.parent
MODEL = os.environ.get('TTS_MODEL', 'gemini-2.5-flash-preview-tts')
PER_CALL = 36   # nhiều câu hơn thì máy hay đọc sót, lặp hoặc hỏng giữa chừng
RAW = Path(os.environ.get('TTS_RAW', '/tmp/tts-raw'))
BASE = 'General American accent, natural everyday conversation, clear enough for a beginner learner. Mood: '
CAST = {'Monica': 'Sulafat', 'Alan': 'Achird', 'Paula': 'Sulafat', 'Lizzy': 'Leda', 'Phoebe': 'Sulafat', 'Rachel': 'Leda', 'Chandler': 'Zubenelgenubi', 'Ross': 'Achird', 'Joey': 'Achird', 'Paul': 'Achird',
        'Carol': 'Leda', 'Marsha': 'Leda', 'Susan': 'Sulafat', 'Judy': 'Sulafat', 'Barry': 'Zubenelgenubi', 'Jack': 'Zubenelgenubi', 'Oberman': 'Sulafat',
        'Jules': 'Leda', 'Becky': 'Sulafat', 'Paige': 'Leda', 'Doris': 'Sulafat', 'Patty': 'Sulafat', 'Fiona': 'Sulafat', 'JulesMom': 'Sulafat', 'receptionist': 'Sulafat',
        'Ben': 'Zubenelgenubi', 'Matt': 'Achird', 'Cameron': 'Achird', 'Davis': 'Achird', 'Jason': 'Achird', 'Lewis': 'Achird', 'interviewer': 'Achird', 'man': 'Achird', 'announcer': 'Achird', 'Alonzo': 'Achird', 'woman': 'Sulafat'}   # mỗi lượt chỉ dùng được hai giọng
NUMBERS = {'3': 'three', '18': 'eighteen', '20': 'twenty', '30': 'thirty', '60': 'sixty'}   # số viết bằng chữ số trong bài; thêm vào đây khi có số mới
WOMEN = {'Monica', 'Paula', 'Lizzy', 'Phoebe', 'Rachel', 'Carol', 'Marsha', 'Susan', 'Judy', 'Oberman', 'Jules', 'Becky', 'Paige', 'Doris', 'Patty', 'Fiona', 'JulesMom', 'receptionist', 'woman'}
PAIRS = [('Aoede', 'Achird'), ('Kore', 'Puck'), ('Autonoe', 'Iapetus'), ('Laomedeia', 'Sadachbia'), ('Despina', 'Umbriel')]   # nữ, nam

plain = lambda s: re.sub(r'\{([^{}]+)\}', lambda m: m[1].split('|')[0], s)
def pretty(s):   # giống pretty() trong app.js
    if s[-1] in '.?!': return s
    last = re.split(r'(?<=[.?!]) ', s)[-1]
    ask = re.match(r"(do|does|did|can|could|would|will|should|may|what|what's|how|how's|how'd|which|where|where's|when|why|who|who's|want|need|is|are|am|anybody|anyone|anything) ", last, re.I) and not re.match(r'(what an?|do not|when) ', last, re.I)
    return s[0].upper() + s[1:] + ('?' if ask else '.')
name = lambda text: hashlib.sha1(text.encode()).hexdigest()[:10]

def plan(lesson_id):
    """Trả về {tên lượt: [(câu, [(giọng, cảm xúc, lời)])]}."""
    lesson = next(l for l in json.loads((LEARN / 'data/lessons.json').read_text('utf-8')) if l['id'] == lesson_id)
    notes, part = {'D': {}, 'W': {}, 'A': {}}, None
    for line in (LEARN / f'voices/{lesson_id}.txt').read_text('utf-8').splitlines():
        if not line.strip() or line[0] == '#': continue
        cells = [c.strip() for c in line.split('|')]
        if cells[0] in 'DWA': part = notes[cells[0]]
        elif part is None: notes[cells[0]] = cells[1:]
        else: part[cells[0]] = cells[1:]
    jobs, seen = {'phim-nu': [], 'phim-nam': []}, set()

    def film(text, note):
        if text in seen: return
        seen.add(text)
        who, mood = [x.strip() for x in note.split(':', 1)]
        turns, moods = [text], [m.strip() for m in mood.split(' / ')]
        voices = [CAST[who]]
        if len(moods) == 2: turns, voices = list(re.match(r'(.*?\.) (\S+ \S+)$', text).groups()), [CAST[who], CAST['Joey']]
        jobs['phim-nu' if who in WOMEN else 'phim-nam'].append((text, list(zip(voices, moods, turns))))

    for si, s in enumerate(lesson['sessions']):
        job, turn = jobs.setdefault(f'nhom-{si + 1}', []), 0
        def talk(text, mood):
            nonlocal turn
            if text in seen: return
            seen.add(text)
            pair, first = PAIRS[si % len(PAIRS)], turn % 2
            if mood[:2] in ('f:', 'm:'): first, mood = int(mood[0] == 'm'), mood[2:].strip()
            turn += 1
            moods, quotes = mood.split(' / '), re.match(r'"([^"]+)" "([^"]+)"$', text)
            if len(moods) == 2 and not quotes: quotes = re.match(r'(.*?[.?!]) (.+)$', text)   # câu đáp án viết không có dấu ngoặc kép
            if len(moods) == 2:
                assert quotes, text
                job.append((text, [(pair[first], moods[0], quotes[1]), (pair[1 - first], moods[1], quotes[2])]))
            else: job.append((text, [(pair[first], mood, text.replace('"', ''))]))
        for p in s['phrases']:
            n = notes[p['id']]; assert len(n) == 7, p['id']
            film(plain(p['line'][0]), n[0])
            for x, mood in zip(p['x'], n[1:5]): talk(plain(x[1]), mood)
            talk(plain(p['g'][0]), n[5]); talk(pretty(p['r'][1][0]), n[6])
        for (_, text), mood in zip(s['talk'], notes['D'][str(si + 1)]): talk(text, mood)
        for c in s['choose']: talk(c['q'].replace('___', c['a']), 'natural, friendly')
        talk(s['write'][1], notes['W'][str(si + 1)][0])
    for text, (note,) in notes['A'].items(): film(text, note)
    return jobs

def record(job, items):
    """Gọi Gemini một lần cho cả lượt; giữ bản thu gốc để cắt lại mà không tốn thêm lượt."""
    raw = RAW / f'{job}-{MODEL}-{name(json.dumps(items))}.wav'
    if raw.exists(): return raw
    turns = [t for _, ts in items for t in ts]
    if MODEL.startswith('gemini-3.8'):
        parts = [{'text': text + ' <long pause>', 'speech_metadata': {'speaker': v, 'style': BASE + mood}} for v, mood, text in turns]
    else:   # các bản cũ nhận cảm xúc bằng thẻ [ ] trong lời
        parts = [{'text': f'Read these separate lines aloud. {BASE}follow the note in [brackets] before each line, and never read the notes aloud. '
                          'The lines are unrelated: leave two full seconds of silence after every line.\n\n'
                          + '\n'.join(f'{v}: [{mood}] {text} [long pause]' for v, mood, text in turns)}]
    config = lambda v: {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': v}}}
    voices = [{'speaker': v, **config(v)} for v in sorted({t[0] for t in turns})]
    body = {'contents': [{'role': 'user', 'parts': parts}],
            'generationConfig': {'responseModalities': ['AUDIO'], 'speechConfig': {'multiSpeakerVoiceConfig': {'speakerVoiceConfigs': voices}} if len(voices) > 1 else config(turns[0][0])}}
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent', json.dumps(body).encode(),
                                 {'content-type': 'application/json', 'x-goog-api-key': os.environ.get('GEMINI_API_KEY', '')})
    try: d = json.load(urllib.request.urlopen(req, timeout=560))
    except urllib.error.HTTPError as e: raise RuntimeError(f'{job}: HTTP {e.code} {e.read().decode()[:600]}')
    cand = d['candidates'][0]
    data = b''.join(base64.b64decode(p['inlineData']['data']) for p in cand.get('content', {}).get('parts', []) if 'inlineData' in p)
    print(job, cand.get('finishReason'), d.get('usageMetadata', {}).get('candidatesTokenCount'), 'token')
    RAW.mkdir(parents=True, exist_ok=True)
    raw.write_bytes(data)
    return raw

def load(raw):
    b = raw.read_bytes()
    if b[:4] == b'RIFF':
        with wave.open(io.BytesIO(b)) as w: return np.frombuffer(w.readframes(w.getnframes()), np.int16), w.getframerate()
    return np.frombuffer(b[:len(b) // 2 * 2], np.int16), 24000

def split(pcm, rate, texts):
    """Cắt bản thu thành từng lời. Thường quãng lặng giữa hai lời dài hơn hẳn quãng nghỉ trong lời; nếu không rõ thì căn từng từ."""
    hop = rate // 100
    level = np.sqrt((pcm[:len(pcm) // hop * hop].astype(np.float32).reshape(-1, hop) ** 2).mean(1))
    on = np.flatnonzero(level > 0.02 * level.max())
    gaps = sorted(((b - a, a) for a, b in zip(on, on[1:])), reverse=True)
    n = len(texts) - 1
    if gaps[n - 1][0] > 1.25 * gaps[n][0] and gaps[n - 1][0] > 60: cuts = [0, *sorted(int(a + g // 2) for g, a in gaps[:n]), len(level)]
    else:
        for beam in ({}, dict(beam=1e-100, wbeam=1e-80, pbeam=1e-100)):
            cuts = align(pcm, rate, texts, level, beam)
            if cuts: break
        else: raise ValueError('lời trong bản thu không khớp với bài')
    out = []
    for a, b in zip(cuts, cuts[1:]):
        on = np.flatnonzero(level[a:b] > 0.02 * level[a:b].max()) + a
        out.append(pcm[max(a, on[0] - 8) * hop:min(b, on[-1] + 15) * hop])
    return out

def align(pcm, rate, texts, level, beam):
    """Căn từng từ với bản thu; trả về các điểm cắt, hoặc None nếu bản thu thiếu hay thừa lời."""
    p16 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', '-', '-ar', '16000', '-f', 's16le', '-'], input=pcm.tobytes(), capture_output=True, check=True).stdout
    dec = Decoder(samprate=16000, lm=None, loglevel='FATAL', **beam)
    words, owner = [], []
    for i, t in enumerate(texts):
        for w in re.sub(r"[^a-z0-9' ]", ' ', t.lower().replace('a.m.', 'a m')).split():
            w = NUMBERS.get(w, w.strip("'"))
            if w and dec.lookup_word(w): words.append(w); owner.append(i)
    dec.set_align_text(' '.join(words)); dec.start_utt(); dec.process_raw(p16, full_utt=True); dec.end_utt()
    seg = [x for x in dec.seg() or [] if x.word[0] not in '<[']
    if len(seg) != len(words): return None
    calm = np.convolve(level, np.ones(30) / 30, 'same')   # mức âm trung bình trong 0,3 giây quanh mỗi điểm
    cuts = [0]
    for k in range(1, len(seg)):
        if owner[k] == owner[k - 1]: continue
        a, b = max(cuts[-1] + 20, seg[k - 1].start_frame - 30), min(seg[k].end_frame + 30, len(level) - 1)
        quiet = calm[a:b] < 0.04 * level.max()
        if not quiet.any(): return None
        runs = np.split(np.arange(a, b)[quiet], np.flatnonzero(np.diff(np.flatnonzero(quiet)) > 1) + 1)
        longest = max(runs, key=len); cuts.append(int(longest[len(longest) // 2]))
    return cuts + [len(level)]

def save(text, pcm, rate):
    """Bỏ đoạn rè hoặc im trước và sau lời, giảm tiếng rè nền, cân độ to rồi lưu mp3."""
    hop = rate // 50
    level = np.sqrt((pcm[:len(pcm) // hop * hop].astype(np.float32).reshape(-1, hop) ** 2).mean(1))
    on = np.flatnonzero(level > 0.12 * level.max())
    pcm = pcm[max(0, on[0] - 9) * hop:(on[-1] + 16) * hop].astype(np.float32)
    fade = np.linspace(0, 1, rate // 60); pcm[:len(fade)] *= fade; pcm[-len(fade):] *= fade[::-1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', '-', '-af', 'afftdn=nr=14:nf=-38:tn=1,loudnorm=I=-18:TP=-2', '-ar', '24000', '-b:a', '56k',
                    str(LEARN / f'audio/{name(text)}.mp3')], input=pcm.astype(np.int16).tobytes(), check=True)

def main():
    lesson_id, only = sys.argv[1], sys.argv[2:]
    index = LEARN / 'data/voices.json'
    done = json.loads(index.read_text('utf-8')) if index.exists() else {}
    (LEARN / 'audio').mkdir(exist_ok=True)
    whole = {job: left for job, items in plan(lesson_id).items() if (not only or job in only) and (left := [i for i in items if i[0] not in done])}
    todo = {f'{job}-{k // PER_CALL + 1}': items[k:k + PER_CALL] for job, items in whole.items() for k in range(0, len(items), PER_CALL)}
    with ThreadPoolExecutor(3) as pool: calls = {job: pool.submit(record, job, items) for job, items in todo.items()}
    for job, items in todo.items():
        try: pcm, rate = load(calls[job].result())
        except Exception as e: print(f'BỎ QUA {job}: {e}'); continue
        turns = [x[2] for _, ts in items for x in ts]
        try: clips = iter(split(pcm, rate, turns))
        except ValueError as e: print(f'BỎ QUA {job}: {e}'); continue
        for text, ts in items:
            gap = np.zeros(rate // 4, np.int16)
            clip = [next(clips) for _ in ts]
            pcm1 = np.concatenate([c for i, k in enumerate(clip) for c in ((gap, k) if i else (k,))])
            save(text, pcm1, rate)
            done[text] = name(text)
        index.write_text(json.dumps(done, ensure_ascii=False, indent=0) + '\n', 'utf-8')
        print(f'{job}: {len(items)} câu, {len(pcm) / rate:.0f}s âm thanh')

if __name__ == '__main__': main()
