# Carpeta de audios

Esta versión no incluye archivos de audio: las audioguías se reproducen con la voz del dispositivo (síntesis de voz).

Para incorporar audios (MP3 u OGG) con licencia de uso público:
1. Guárdalos como `audio/<idioma>/<id-del-lugar>.mp3` (ejemplo: `audio/es/chacabuco.mp3`).
2. En `data/places.json`, agrega al lugar: `"audio": { "es": "audio/es/chacabuco.mp3" }`.
3. Cambia la versión en `sw.js`.
El reproductor mostrará la duración real y un botón de descarga.

> **Desde la versión 2.0** la forma recomendada es `assets/audio/<lugar>/<idioma>.mp3`
> (por ejemplo `assets/audio/chacabuco/es.mp3`), que la aplicación detecta automáticamente
> sin editar ningún archivo. La forma anterior (esta carpeta + `data/places.json`) sigue funcionando.
