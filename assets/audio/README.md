# Audioguías narradas (MP3)

Cada lugar tiene su carpeta: `assets/audio/<lugar>/`. Dentro hay, por idioma:

- `es.mp3`, `en.mp3`, `pt.mp3` y `fr.mp3`: la audioguía narrada.
- `es.json`, `en.json`, `pt.json` y `fr.json`: el inicio de cada párrafo, para resaltar el texto mientras se escucha.

Las audioguías actuales se crearon con voces sintéticas gratuitas y de licencia abierta: Claude, de Piper, en español, y Heart, Dora y Siwis, de Kokoro-82M, en los demás idiomas. La carpeta `generador-audioguias/` explica cómo se generan y se actualizan; normalmente lo hace GitHub de forma automática cuando cambia el texto de una narración.

Si subes una grabación propia (`admin.html` → Audioguías), la aplicación la usa y el generador no la reemplaza. Formato recomendado: MP3 de 64 a 128 kb/s y menos de 8 MB.
