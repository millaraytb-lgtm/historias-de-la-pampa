# Generador de audioguías – Historias de la Pampa

Esta carpeta guarda todo lo necesario para crear las audioguías con **las mismas voces y la misma configuración** aprobadas el 16-12-2026.

| Idioma | Voz | Sistema | Velocidad | Licencia |
|---|---|---|---|---|
| Español | Claude (español de México) | Piper | normal (1,0) | Apache 2.0 |
| Inglés | Heart (EE. UU.) | Kokoro-82M | moderada (0,9) | Apache 2.0 |
| Portugués | Dora (Brasil) | Kokoro-82M | moderada (0,9) | Apache 2.0 |
| Francés | Siwis (Francia) | Kokoro-82M | moderada (0,9) | Apache 2.0 |

Todo es gratuito: no se usan servicios pagados, claves ni tarjetas.

## Qué produce

Por cada lugar e idioma, en `assets/audio/<lugar>/`:

- `<idioma>.mp3`: la audioguía (MP3 mono, 64 kb/s, volumen uniforme de −16 LUFS).
- `<idioma>.json`: el segundo en que empieza cada párrafo, para resaltar el texto mientras se escucha. También guarda una «huella» del texto y de la voz.

## Forma normal de uso: automática, en GitHub

1. Cambia el texto de una narración en el panel (`admin.html` → Lugares → narración) y guarda.
2. GitHub ejecuta el flujo **«Audioguías»** (pestaña **Actions**). Regenera solo la audioguía de ese lugar e idioma, la guarda y vuelve a publicar el sitio. Tarda de 5 a 15 minutos.
3. Un lugar nuevo con narración también recibe sus audioguías automáticamente.

Para rehacer una audioguía a mano: **Actions → Audioguías → Run workflow**, escribe el identificador del lugar (por ejemplo `baquedano`) y, si quieres, el idioma (`es`, `en`, `pt` o `fr`).

## Reglas que el generador respeta

- **Grabaciones propias:** si subes un MP3 grabado por una persona, el generador nunca lo reemplaza.
- **Sin cambios, sin trabajo:** si el texto no cambió, la audioguía no se toca.
- **Pronunciación:** al agregar un nombre a `pronunciacion.json`, solo se rehacen las audioguías que lo contienen.
- **Modelos de voz verificados:** se descargan de sus fuentes oficiales y se comprueba su huella SHA-256 antes de usarlos.

## Pronunciación (`pronunciacion.json`)

- `nombres_en_espanol`: nombres que se leen con pronunciación española también en inglés, portugués y francés, por ejemplo «Baquedano», «Pique Chela» o «Lastenia Salinas». Agrega aquí los nombres nuevos.
- `fonemas`: pronunciación exacta en alfabeto fonético para nombres que la voz lee mal, por ejemplo `"Brač": "bɾˈatʃ"`.

## Uso en un computador (opcional)

Requiere Python 3.13 y ffmpeg.

```
pip install -r generador-audioguias/requirements.txt
python generador-audioguias/generar.py --lista                         # ver qué falta
python generador-audioguias/generar.py                                 # generar lo nuevo o modificado
python generador-audioguias/generar.py --lugar baquedano --idioma es   # rehacer una audioguía
```

La primera vez descarga los modelos de voz (unos 420 MB) en `generador-audioguias/modelos/`. Esa carpeta no se sube al repositorio.

## Licencias

- **Programas:** Kokoro-82M (modelo y voces) y kokoro-onnx tienen licencia Apache 2.0, igual que la voz Claude de Piper. El programa Piper (piper-tts) es GPL-3.0; se usa como herramienta y no se incluye en la plataforma.
- **Audios:** los audios generados pertenecen al proyecto, se pueden usar libremente y se acreditan en «Acerca del proyecto».
