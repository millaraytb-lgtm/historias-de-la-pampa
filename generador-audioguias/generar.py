#!/usr/bin/env python3
"""Generador de audioguías de Historias de la Pampa.

Crea assets/audio/<lugar>/<idioma>.mp3 y <idioma>.json (inicio de cada párrafo, para resaltar el texto)
a partir de las narraciones en i18n/narration/<idioma>.json, con las voces y ajustes de config.json
y la pronunciación de pronunciacion.json.

Solo regenera lo necesario: cada .json guarda una «huella» del texto, la voz y la pronunciación usada.
Si la huella no cambió, la audioguía se deja tal cual. Nunca reemplaza audios grabados por personas
(un MP3 sin su .json de generación, o distinto del que se generó, se considera grabación propia).

Uso:
  python generador-audioguias/generar.py                 # genera solo las audioguías nuevas o con texto modificado
  python generador-audioguias/generar.py --lugar baquedano --idioma es   # rehace una audioguía
  python generador-audioguias/generar.py --lista         # muestra qué haría, sin generar nada
  python generador-audioguias/generar.py --todo          # rehace todas las sintéticas (no toca grabaciones propias)
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, urllib.request, warnings

warnings.filterwarnings('ignore')
AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
CFG = json.load(open(os.path.join(AQUI, 'config.json'), encoding='utf-8'))
PRON = json.load(open(os.path.join(AQUI, 'pronunciacion.json'), encoding='utf-8'))
NOMBRES = sorted(PRON['nombres_en_espanol'], key=len, reverse=True)
FONEMAS = PRON.get('fonemas', {})
# Sonidos del español adaptados para voces de otros idiomas (se conserva el acento correcto)
ADAPTAR = {'en-us': {'ɣ': 'ɡ', 'β': 'b', 'x': 'h'}, 'en-gb': {'ɣ': 'ɡ', 'β': 'b', 'x': 'h'},
           'fr-fr': {'ɣ': 'ɡ', 'β': 'b', 'ð': 'd', 'x': 'ʁ'}, 'pt-br': {'ɣ': 'ɡ', 'β': 'b', 'ð': 'd'}}


# ---------------------------------------------------------------- modelos
def modelo(nombre, carpeta):
    os.makedirs(carpeta, exist_ok=True)
    ruta = os.path.join(carpeta, nombre)
    info = CFG['modelos'][nombre]
    def ok():
        if not os.path.exists(ruta): return False
        h = hashlib.sha256()
        with open(ruta, 'rb') as f:
            for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
        return h.hexdigest() == info['sha256']
    if not ok():
        print(f'  descargando {nombre}…', flush=True)
        tmp = ruta + '.part'
        with urllib.request.urlopen(info['url']) as r, open(tmp, 'wb') as f: shutil.copyfileobj(r, f)
        os.replace(tmp, ruta)
        if not ok(): sys.exit(f'ERROR: {nombre} no coincide con su huella sha256; no se usará.')
    return ruta


class Motores:
    def __init__(self, carpeta):
        self.carpeta = carpeta; self._kokoro = None; self._piper = {}; self._tok = None
    @property
    def tok(self):
        if self._tok is None:
            from kokoro_onnx.tokenizer import Tokenizer
            self._tok = Tokenizer()
        return self._tok
    def kokoro(self):
        if self._kokoro is None:
            from kokoro_onnx import Kokoro
            self._kokoro = Kokoro(modelo('kokoro-v1.0.onnx', self.carpeta), modelo('voices-v1.0.bin', self.carpeta))
        return self._kokoro
    def piper(self, nombre):
        if nombre not in self._piper:
            from piper import PiperVoice
            modelo(nombre + '.onnx.json', self.carpeta)
            self._piper[nombre] = PiperVoice.load(modelo(nombre + '.onnx', self.carpeta))
        return self._piper[nombre]


# ---------------------------------------------------------------- texto y pronunciación
def oraciones(parrafo):
    return [s for s in re.split(r'(?<=[.!?…])\s+', parrafo.strip()) if s]

def anios_en(texto):
    """1910 → nineteen ten (la voz inglesa lee los años como cifras)."""
    uno = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
    dec = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
    w = lambda k: uno[k] if k < 20 else dec[k // 10] + ('-' + uno[k % 10] if k % 10 else '')
    def f(m):
        a, b = divmod(int(m.group(0)), 100)
        return w(a) + (' hundred' if b == 0 else (' oh ' + uno[b] if b < 10 else ' ' + w(b)))
    return re.sub(r'\b1[1-9]\d\d\b', f, texto)

def fonemas_es(texto, mot):
    """Pronunciación española de un texto, respetando las entradas de «fonemas»."""
    if not FONEMAS: return mot.tok.phonemize(texto, 'es-419')
    patron = re.compile('(' + '|'.join(re.escape(k) for k in sorted(FONEMAS, key=len, reverse=True)) + ')')
    partes = []
    for p in patron.split(texto):
        if not p: continue
        partes.append(FONEMAS[p] if p in FONEMAS else (mot.tok.phonemize(p, 'es-419') if p.strip() else p))
    return re.sub(r'\s+', ' ', ' '.join(x.strip() for x in partes)).strip()

def usados(texto):
    """Entradas del diccionario presentes en el texto (forman parte de la huella)."""
    return {'nombres': [n for n in NOMBRES if n in texto], 'fonemas': {k: v for k, v in FONEMAS.items() if k in texto}}

def preparar_piper_es(oracion):
    for k, v in sorted(FONEMAS.items(), key=lambda kv: -len(kv[0])):
        oracion = re.sub(re.escape(k) + r'([,;:.]?)', lambda m: '[[ ' + v + (m.group(1) or '') + ' ]]', oracion)
    return oracion

def fonemas_kokoro(oracion, lang, mot):
    if lang.startswith('en'): oracion = anios_en(oracion)
    claves = sorted(set(NOMBRES) | set(FONEMAS), key=len, reverse=True)
    patron = re.compile('(' + '|'.join(re.escape(n) for n in claves) + ')')
    salida, elision = [], ''
    ELIDE = {'d': 'd', 'l': 'l', 'qu': 'k', 'n': 'n', 'j': 'ʒ', 's': 's', 'c': 's', 'jusqu': 'ʒysk', 'lorsqu': 'lɔʁsk', 'puisqu': 'pɥisk'}
    for parte in patron.split(oracion):
        if not parte: continue
        if parte in NOMBRES or parte in FONEMAS:
            p = fonemas_es(parte, mot)
            for a, b in ADAPTAR.get(lang, {}).items(): p = p.replace(a, b)
            salida.append(' ' + elision + p.strip(' .') + ' '); elision = ''
            continue
        # francés: «d'Antofagasta», «l'Atacama»… la consonante elidida se une al nombre
        m = re.search(r"(?i)\b(jusqu|lorsqu|puisqu|qu|[dlnjsc])['’]$", parte) if lang.startswith('fr') else None
        if m:
            elision = ELIDE[m.group(1).lower()]; parte = parte[:m.start()]
            if not parte: continue
        if parte.strip(' ,;:'):
            p = mot.tok.phonemize(parte, lang)
            salida.append((' ' if parte[0] == ' ' else '') + p.strip() + (' ' if parte[-1] == ' ' else ''))
        else:
            salida.append(parte)
    s = re.sub(r'\s+', ' ', ''.join(salida)).strip()
    return re.sub(r'\s+([,.;:!?])', r'\1', s)


# ---------------------------------------------------------------- síntesis
def sintetizar(parrafos, voz, mot):
    import numpy as np
    pz = CFG['pausas']
    audio, inicios, sr, t = [], [], None, 0.0
    def poner(a):
        nonlocal t; audio.append(a); t += len(a) / sr
    for i, par in enumerate(parrafos):
        for j, o in enumerate(oraciones(par)):
            if voz['motor'] == 'piper':
                from piper import SynthesisConfig
                v = mot.piper(voz['modelo'])
                trozos = list(v.synthesize(preparar_piper_es(o), syn_config=SynthesisConfig(length_scale=1 / voz['velocidad'])))
                a = np.concatenate([c.audio_float_array for c in trozos]).astype(np.float32); sr0 = v.config.sample_rate
            else:
                lang = voz['idioma_espeak']
                a, sr0 = mot.kokoro().create(fonemas_kokoro(o, lang, mot), voice=voz['modelo'], speed=voz['velocidad'], lang=lang, is_phonemes=True)
                a = a.astype(np.float32)
            if len(o) > 25 and len(o) / (len(a) / sr0) > 24:  # control: ninguna oración puede leerse tan rápido
                raise RuntimeError(f'La oración parece incompleta en el audio, revisar: «{o[:80]}»')
            if sr is None:
                sr = sr0; poner(np.zeros(int(sr * pz['inicio']), np.float32))
            if j == 0: inicios.append(round(t, 2))
            poner(a); poner(np.zeros(int(sr * pz['entre_oraciones']), np.float32))
        resto = pz['entre_parrafos'] - pz['entre_oraciones'] if i < len(parrafos) - 1 else pz['final']
        poner(np.zeros(int(sr * max(0, resto)), np.float32))
    return np.concatenate(audio), sr, inicios

def a_mp3(wav, mp3, titulo, comentario):
    au = CFG['audio']
    base = f"loudnorm=I={au['volumen_lufs']}:TP={au['pico_dbtp']}:LRA={au['rango_lra']}"
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', wav, '-af', base + ':print_format=json', '-f', 'null', '-'], capture_output=True, text=True)
    m = json.loads(r.stderr[r.stderr.rindex('{'):r.stderr.rindex('}') + 1])
    af = (base + f":measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
          f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample={au['frecuencia_hz']},alimiter=limit={10 ** ((au['pico_dbtp'] - 0.5) / 20):.3f}:level=false")
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', wav, '-af', af, '-ac', str(au['canales']),
                    '-ar', str(au['frecuencia_hz']), '-c:a', 'libmp3lame', '-b:a', f"{au['mp3_kbps']}k",
                    '-metadata', f'title={titulo}', '-metadata', 'artist=Historias de la Pampa', '-metadata', f'comment={comentario}', mp3], check=True)


def md5(ruta):
    h = hashlib.md5()
    with open(ruta, 'rb') as f: h.update(f.read())
    return h.hexdigest()

def huella(parrafos, voz):
    texto = '\n'.join(parrafos)
    datos = {'texto': texto, 'voz': voz, 'pausas': CFG['pausas'], 'audio': CFG['audio'], 'proceso': CFG['version_proceso'], 'pron': usados(texto)}
    return hashlib.sha256(json.dumps(datos, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]


def main():
    ap = argparse.ArgumentParser(description='Genera las audioguías de Historias de la Pampa.')
    ap.add_argument('--lugar', action='append', help='identificador del lugar (se puede repetir o separar con comas)')
    ap.add_argument('--idioma', action='append', help='es, en, pt o fr (se puede repetir o separar con comas)')
    ap.add_argument('--todo', action='store_true', help='rehace todas las audioguías sintéticas')
    ap.add_argument('--lista', action='store_true', help='solo muestra qué se haría')
    ap.add_argument('--modelos', default=os.path.join(AQUI, 'modelos'), help='carpeta para guardar los modelos de voz')
    a = ap.parse_args()
    lugares = {x for v in (a.lugar or []) for x in v.split(',') if x}
    idiomas = [x for v in (a.idioma or []) for x in v.split(',') if x] or list(CFG['voces'])
    forzar = a.todo or bool(lugares)
    mot = Motores(a.modelos)
    hechos, saltados, propios = [], 0, []
    for lang in idiomas:
        voz = CFG['voces'][lang]
        narr = json.load(open(os.path.join(RAIZ, 'i18n', 'narration', f'{lang}.json'), encoding='utf-8'))
        for lugar, parrafos in narr.items():
            if lugares and lugar not in lugares: continue
            if not parrafos: continue
            carpeta = os.path.join(RAIZ, 'assets', 'audio', lugar)
            mp3, js = os.path.join(carpeta, f'{lang}.mp3'), os.path.join(carpeta, f'{lang}.json')
            hu = huella(parrafos, voz)
            previo = json.load(open(js, encoding='utf-8')) if os.path.exists(js) else None
            if os.path.exists(mp3):
                if not previo or previo.get('fuente') != 'sintetica' or previo.get('mp3') != md5(mp3):
                    propios.append(f'{lugar}/{lang}')  # grabación propia: no se toca
                    if previo and previo.get('fuente') == 'sintetica' and not a.lista: os.remove(js)  # tiempos de otro audio
                    continue
                if previo.get('huella') == hu and not forzar:
                    saltados += 1; continue
            if a.lista:
                hechos.append(f'{lugar}/{lang}'); continue
            os.makedirs(carpeta, exist_ok=True)
            audio, sr, inicios = sintetizar(parrafos, voz, mot)
            import soundfile as sf
            with tempfile.TemporaryDirectory() as tmp:
                wav = os.path.join(tmp, 'a.wav'); sf.write(wav, audio, sr)
                a_mp3(wav, mp3, f'{lugar} ({lang})', f"Historias de la Pampa – {voz['descripcion']} – {voz['licencia']}")
            dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3], capture_output=True, text=True).stdout)
            json.dump({'v': 1, 'fuente': 'sintetica', 'voz': voz['descripcion'], 'licencia': voz['licencia'], 'huella': hu,
                       'mp3': md5(mp3), 'duracion': round(dur, 2), 'parrafos': inicios},
                      open(js, 'w', encoding='utf-8'), ensure_ascii=False)
            hechos.append(f'{lugar}/{lang}')
            print(f'  ✓ {lugar}/{lang}  {dur:.0f} s  {os.path.getsize(mp3) // 1024} KB', flush=True)
    print(f"\n{'Por generar' if a.lista else 'Generadas'}: {len(hechos)} · sin cambios: {saltados} · grabaciones propias respetadas: {len(propios)}")
    if a.lista and hechos: print('  ' + '\n  '.join(hechos))
    if propios: print('  Grabaciones propias: ' + ', '.join(propios))
    with open(os.environ.get('GITHUB_OUTPUT', os.devnull), 'a') as f: f.write(f"generadas={len(hechos)}\nlista={' '.join(hechos)[:900]}\n")


if __name__ == '__main__':
    main()
