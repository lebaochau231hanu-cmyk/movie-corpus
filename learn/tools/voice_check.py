#!/usr/bin/env python3
"""Nhờ Gemini chép lại các tệp trong learn/audio rồi so với câu gốc.

    GEMINI_API_KEY=... python3 learn/tools/voice_check.py

Nối 30 câu thành một bản thu (gửi rời từng câu thì Gemini hay lẫn câu nọ với câu kia) rồi in các
câu nghe khác lời. Tên riêng Việt Nam và giờ giấc thường bị chép khác, không phải lỗi. Câu đọc sai
thật thì xóa khỏi data/voices.json rồi chạy lại voice.py. Cần numpy và ffmpeg.
"""
import base64, json, os, re, subprocess, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np

LEARN = Path(__file__).resolve().parent.parent
MODEL = os.environ.get('ASR_MODEL', 'gemini-3.5-flash-lite')
RATE = 24000
words = lambda s: re.sub(r"[^a-z0-9' ]", ' ', s.lower().replace('’', "'").replace('\n', ' ')).split()

def check(batch):
    pcm = []
    for _, f in batch:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(LEARN / f'audio/{f}.mp3'), '-ar', str(RATE), '-ac', '1', '-f', 's16le', '-'], capture_output=True, check=True).stdout
        pcm += [np.frombuffer(raw, np.int16), np.zeros(RATE * 3 // 2, np.int16)]
    mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '64k', '-f', 'mp3', '-'], input=np.concatenate(pcm).tobytes(), capture_output=True, check=True).stdout
    body = {'contents': [{'role': 'user', 'parts': [
        {'text': 'Transcribe this recording verbatim from start to end, in order, one utterance per line. Include repeated, garbled, cut-off or unexpected words exactly as heard. Output only the transcript.'},
        {'inlineData': {'mimeType': 'audio/mp3', 'data': base64.b64encode(mp3).decode()}}]}], 'generationConfig': {'temperature': 0}}
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent', json.dumps(body).encode(),
                                 {'content-type': 'application/json', 'x-goog-api-key': os.environ.get('GEMINI_API_KEY', '')})
    try: d = json.load(urllib.request.urlopen(req, timeout=110))
    except urllib.error.HTTPError as e: return [f'BỎ QUA {len(batch)} câu từ "{batch[0][0]}": HTTP {e.code}']
    heard = words(d['candidates'][0]['content']['parts'][0]['text'])
    want, owner = [], []
    for i, (t, _) in enumerate(batch): w = words(t); want += w; owner += [i] * len(w)
    out = []
    for op, i, j, k, l in SequenceMatcher(None, want, heard, False).get_opcodes():
        if op == 'equal': continue
        who = sorted({owner[x] for x in range(i, j)} or {owner[min(i, len(owner) - 1)]})
        out.append(f'{" // ".join(batch[x][0] for x in who)}\n      lời: "{" ".join(want[i:j])}"  nghe ra: "{" ".join(heard[k:l])}"')
    return out

items = list(json.loads((LEARN / 'data/voices.json').read_text('utf-8')).items())
batches = [items[i:i + 30] for i in range(0, len(items), 30)]
with ThreadPoolExecutor(4) as pool: found = [x for r in pool.map(check, batches) for x in r]
print('\n'.join(found)); print(f'{len(items)} câu, {len(found)} chỗ nghe khác')
