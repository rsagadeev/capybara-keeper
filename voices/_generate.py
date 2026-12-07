#!/usr/bin/env python3
"""Generate the v0.9.20 shimmer plush-voice library. Never prints the API key."""
import json, os, ssl, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path('/workspace/capybara-pet/voices')
TMP = Path('/tmp/voice-raw')
TMP.mkdir(parents=True, exist_ok=True)
KEY = os.environ.get('OPENAI_API_KEY') or ''
if not KEY:
    sys.exit('OPENAI_API_KEY is missing')

INSTR = (
    'You are a sparkly cartoon plush toy — bright, playful, bouncy and smiling, '
    'like a cheerful stuffed capybara in a children’s show. Cute and soft, gentle enough '
    'for a five-year-old. Not a robot, not a formal assistant. Speak clear, happy {lang}.'
)
SEMITONES = 2
PITCH = 2 ** (SEMITONES / 12)

# Rephrased / full catalog
TO = {
    'ru': {'mom': 'маме', 'dad': 'папе', 'both': 'обоим родителям'},
    'en': {'mom': 'Mom', 'dad': 'Dad', 'both': 'Mom & Dad'},
}

REPHRASE = {
    'ru': {
        'testVoice': 'Привет! Я твоя капибара. Я позову тебя, когда пора будет заканчивать.',
        'greetVoice': 'Привет! Можешь поиграть в телефон. Когда время выйдет — я позову тебя, и у меня будет задание!',
        'redeemVoice': 'Ура! Награда твоя!',
        'mission-early': 'Заканчиваем пораньше — я очень рада!',
        'handover-generic': 'Капа уснула. Отдай телефон!',
    },
    'en': {
        'testVoice': "Hi! I'm your capybara. I'll call you when it's time to finish.",
        'greetVoice': "Hi! You can play on the phone. When time's up, I'll call you — and I'll have a mission for you!",
        'redeemVoice': 'Hooray! The reward is yours!',
        'mission-early': "Finishing early — I'm so happy!",
        'handover-generic': 'Capy fell asleep. Give the phone back!',
    },
}

CORE = {
    'ru': {
        'giggle': 'Хи-хи!',
        'hintVoice': 'Закрывай меня и играй, я подожду',
        'tapWait': 'Я тут! Иди играй, я позову, когда пора.',
        'thanksVoice': 'Спасибо, что поиграл со мной! Ты настоящий друг. Вот тебе звёздочка!',
        'makeover-say': 'Расскажи, как мне выглядеть!',
        'makeover-refused': 'Давай придумаем что-то другое!',
        'remindTitle': 'Ух ты, как быстро пролетело время!',
        'handover': 'Капа уснула. Отдай телефон {to}!',
    },
    'en': {
        'giggle': 'Hee-hee!',
        'hintVoice': "Close me and go play, I'll wait",
        'tapWait': "I'm here! Go play — I'll call when it's time.",
        'thanksVoice': 'Thank you for playing with me! You are a true friend. Here is a star for you!',
        'makeover-say': 'Tell me how I should look!',
        'makeover-refused': "Let's think of something else!",
        'remindTitle': 'Wow, time flew by!',
        'handover': 'Capy fell asleep. Give the phone to {to}!',
    },
}

GAMES = {
    'ru': {
        'feed': {
            'ask': 'Я проголодалась! Покорми меня!',
            'how': 'Перетащи еду мне в ротик',
            'idle': 'Возьми морковку и поднеси к моему ротику',
            'thanks': 'Ой, как вкусно! Я наелась! Спасибо! Теперь я хочу спать. Спокойной ночи! Отдай телефон {to}.',
            'thanksGeneric': 'Ой, как вкусно! Я наелась! Спасибо! Теперь я хочу спать. Спокойной ночи! Отдай телефон.',
            'remind': 'Скоро нам пора заканчивать. Но сначала я проголодалась — покормишь меня?',
            'steps': ['Ням-ням! Вкусно!', 'Ещё кусочек, пожалуйста!', 'Как вкусно!', 'Я почти наелась!'],
        },
        'ball': {
            'ask': 'Давай поиграем в мяч!',
            'how': 'Брось мне мяч: проведи пальчиком по мячу вверх',
            'idle': 'Смахни мячик вверх — брось его мне!',
            'thanks': 'Ура, как весело мы поиграли! Я так устала и хочу спать. Спасибо! Спокойной ночи! Отдай телефон {to}.',
            'thanksGeneric': 'Ура, как весело мы поиграли! Я так устала и хочу спать. Спасибо! Спокойной ночи! Отдай телефон.',
            'remind': 'Скоро нам пора заканчивать. Но сначала давай поиграем в мяч!',
            'steps': ['Лови! Я поймала!', 'Ещё разочек!', 'Уф, я немного устала…', 'Ох, как хочется спать…'],
        },
        'bath': {
            'ask': 'Я хочу купаться! Помоги мне помыться!',
            'how': 'Води пальчиком по мне — будут пузырьки!',
            'idle': 'Потри меня пальчиком — вот будет пенка!',
            'thanks': 'Какая я чистая и пушистая! Спасибо! Теперь я хочу спать. Спокойной ночи! Отдай телефон {to}.',
            'thanksGeneric': 'Какая я чистая и пушистая! Спасибо! Теперь я хочу спать. Спокойной ночи! Отдай телефон.',
            'remind': 'Скоро нам пора заканчивать. Но сначала помоги мне искупаться!',
            'steps': ['Пузырьки! Щекотно!', 'Ещё пенки!', 'А теперь вытрем меня полотенцем!', 'Я почти сухая!'],
        },
        'brush': {
            'ask': 'Расчеши мою шёрстку, пожалуйста!',
            'how': 'Води щёткой по мне — вот так',
            'idle': 'Проведи пальчиком по моей шёрстке',
            'thanks': 'Какая я теперь пушистая и мягкая! Спасибо! Я хочу спать. Спокойной ночи! Отдай телефон {to}.',
            'thanksGeneric': 'Какая я теперь пушистая и мягкая! Спасибо! Я хочу спать. Спокойной ночи! Отдай телефон.',
            'remind': 'Скоро нам пора заканчивать. Но сначала расчеши мою шёрстку!',
            'steps': ['Как приятно!', 'Ещё, ещё!', 'Какая я мягкая…', 'Ммм, мне так хорошо…'],
        },
    },
    'en': {
        'feed': {
            'ask': "I'm hungry! Feed me!",
            'how': 'Drag the food to my mouth',
            'idle': 'Pick up the carrot and bring it to my mouth',
            'thanks': "Oh, so yummy! I'm full! Thank you! Now I'm sleepy. Good night! Give the phone to {to}.",
            'thanksGeneric': "Oh, so yummy! I'm full! Thank you! Now I'm sleepy. Good night! Give the phone back.",
            'remind': "We need to finish soon. But first I'm hungry — will you feed me?",
            'steps': ['Yum-yum! Tasty!', 'One more bite, please!', 'So yummy!', "I'm almost full!"],
        },
        'ball': {
            'ask': "Let's play ball!",
            'how': 'Throw me the ball: swipe it up with your finger',
            'idle': 'Swipe the ball up — throw it to me!',
            'thanks': "Yay, what a fun game! I'm so tired and sleepy. Thank you! Good night! Give the phone to {to}.",
            'thanksGeneric': "Yay, what a fun game! I'm so tired and sleepy. Thank you! Good night! Give the phone back.",
            'remind': "We need to finish soon. But first let's play ball!",
            'steps': ['Catch! I got it!', 'One more time!', "Phew, I'm a bit tired…", "I'm so sleepy…" if False else "Oh, I'm so sleepy…"],
        },
        'bath': {
            'ask': 'I want a bath! Help me wash!',
            'how': 'Rub me with your finger — bubbles!',
            'idle': 'Rub me with your finger — make some foam!',
            'thanks': "I'm so clean and fluffy! Thank you! Now I'm sleepy. Good night! Give the phone to {to}.",
            'thanksGeneric': "I'm so clean and fluffy! Thank you! Now I'm sleepy. Good night! Give the phone back.",
            'remind': 'We need to finish soon. But first help me take a bath!',
            'steps': ['Bubbles! It tickles!', 'More foam!', "Now let's dry me with the towel!", "I'm almost dry!"],
        },
        'brush': {
            'ask': 'Please brush my fur!',
            'how': 'Brush me with your finger — like this',
            'idle': 'Stroke my fur with your finger',
            'thanks': "I'm so fluffy and soft now! Thank you! I'm sleepy. Good night! Give the phone to {to}.",
            'thanksGeneric': "I'm so fluffy and soft now! Thank you! I'm sleepy. Good night! Give the phone back.",
            'remind': 'We need to finish soon. But first brush my fur!',
            'steps': ['That feels nice!', 'More, more!', "I'm so soft…", 'Mmm, I feel so good…'],
        },
    },
}

def catalog():
    items = []
    for lang in ('ru', 'en'):
        spoken = 'Russian' if lang == 'ru' else 'English'
        def add(key, text):
            items.append({'lang': lang, 'key': key, 'text': text, 'spoken': spoken})
        r, c = REPHRASE[lang], CORE[lang]
        add('testVoice', r['testVoice'])
        add('greetVoice', r['greetVoice'])
        add('giggle', c['giggle'])
        add('hintVoice', c['hintVoice'])
        add('tapWait', c['tapWait'])
        add('thanksVoice', c['thanksVoice'])
        add('redeemVoice', r['redeemVoice'])
        add('makeover-say', c['makeover-say'])
        add('makeover-refused', c['makeover-refused'])
        add('mission-early', r['mission-early'])
        add('handover-generic', r['handover-generic'])
        for tk, tv in TO[lang].items():
            add(f'handover-{tk}', c['handover'].replace('{to}', tv))
        for gid, g in GAMES[lang].items():
            add(f'games-{gid}-ask', g['ask'])
            add(f'games-{gid}-how', g['how'])
            add(f'games-{gid}-idle', g['idle'])
            for i, st in enumerate(g['steps'], 1):
                add(f'games-{gid}-step{i}', st)
            add(f'remind-{gid}', c['remindTitle'] + ' ' + g['remind'])
            add(f'games-{gid}-thanks-generic', g['thanksGeneric'])
            for tk, tv in TO[lang].items():
                add(f'games-{gid}-thanks-{tk}', g['thanks'].replace('{to}', tv))
    return items

def tts(text, spoken_lang):
    body = json.dumps({
        'model': 'gpt-4o-mini-tts',
        'voice': 'shimmer',
        'input': text,
        'instructions': INSTR.format(lang=spoken_lang),
        'response_format': 'mp3',
    }).encode()
    req = urllib.request.Request(
        'https://api.openai.com/v1/audio/speech',
        data=body,
        headers={'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'},
        method='POST',
    )
    last_err = None
    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, context=ssl.create_default_context(), timeout=120) as resp:
                data = resp.read()
                if not data or len(data) < 200:
                    raise RuntimeError('short body %d' % len(data or b''))
                return data
        except urllib.error.HTTPError as e:
            err = e.read().decode('utf-8', 'replace').replace(KEY, '[redacted]')
            last_err = f'HTTP {e.code}: {err[:300]}'
            if e.code in (429, 500, 502, 503) and attempt < 5:
                time.sleep(2 ** attempt)
                continue
            raise SystemExit(last_err)
        except Exception as e:
            last_err = str(e).replace(KEY, '[redacted]')
            time.sleep(1 + attempt)
    raise SystemExit('tts failed: ' + (last_err or ''))

def process(raw_path, final_path):
    af = f'rubberband=pitch={PITCH:.6f}:tempo=1:formant=preserved'
    r = subprocess.run(
        ['ffmpeg', '-y', '-i', str(raw_path), '-af', af, '-ac', '1', '-ar', '24000',
         '-c:a', 'libmp3lame', '-b:a', '32k', str(final_path)],
        capture_output=True, text=True,
    )
    if r.returncode != 0:
        raise RuntimeError('ffmpeg: ' + (r.stderr or '')[-400:])

def dur(path):
    r = subprocess.run(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(path)],
        capture_output=True, text=True,
    )
    try:
        return float(r.stdout.strip())
    except Exception:
        return 0.0

def one(item, force=False):
    dest_dir = ROOT / item['lang']
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / (item['key'] + '.mp3')
    if dest.exists() and dest.stat().st_size > 200 and not force:
        return {'key': item['lang'] + '/' + item['key'], 'status': 'skipped', 'bytes': dest.stat().st_size, 'duration_s': dur(dest), 'text': item['text']}
    raw = TMP / f"{item['lang']}-{item['key']}.mp3"
    data = tts(item['text'], item['spoken'])
    raw.write_bytes(data)
    process(raw, dest)
    return {'key': item['lang'] + '/' + item['key'], 'status': 'ok', 'bytes': dest.stat().st_size, 'raw_bytes': len(data), 'duration_s': round(dur(dest), 2), 'text': item['text']}

def main():
    items = catalog()
    (ROOT / 'catalog.json').write_text(json.dumps(items, ensure_ascii=False, indent=2))
    print('clips', len(items), flush=True)
    results = []
    workers = 2
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(one, it): it for it in items}
        done = 0
        for fut in as_completed(futs):
            it = futs[fut]
            try:
                r = fut.result()
            except Exception as e:
                print('FAIL', it['lang'], it['key'], str(e)[:200], flush=True)
                raise
            results.append(r)
            done += 1
            if done % 10 == 0 or r['status'] == 'ok':
                print(f"  {done}/{len(items)} {r['key']} {r['status']} {r.get('duration_s')}s", flush=True)
    made = [r for r in results if r['status'] == 'ok']
    skipped = [r for r in results if r['status'] == 'skipped']
    total_dur = sum(r.get('duration_s') or 0 for r in results)
    total_bytes = sum((ROOT / (r['key'] + '.mp3')).stat().st_size for r in results)
    spend = {  # OpenAI estimate ~$0.015 / minute of audio
        'new_clips': len(made),
        'skipped': len(skipped),
        'total_clips': len(results),
        'total_duration_s': round(total_dur, 2),
        'total_bytes': total_bytes,
        'estimated_usd': round((sum(r.get('duration_s') or 0 for r in made) / 60) * 0.015, 4),
        'estimated_usd_if_all_new': round((total_dur / 60) * 0.015, 4),
        'note': 'gpt-4o-mini-tts billed at about $0.015 per minute of audio (text tokens are negligible)',
    }
    files = [it['lang'] + '/' + it['key'] + '.mp3' for it in items]
    (ROOT / 'manifest.json').write_text(json.dumps({'version': 'v0.9.20', 'voice': 'shimmer', 'semitones': 2, 'files': files, 'count': len(files)}, ensure_ascii=False, indent=2))
    (ROOT / 'spend.json').write_text(json.dumps(spend, indent=2))
    print('DONE', json.dumps(spend), flush=True)

if __name__ == '__main__':
    main()
