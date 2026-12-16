# Historias de la Pampa · Audioguía patrimonial (v2.2.0)

**Escucha el pasado, descubre el territorio.**

Plataforma web gratuita, multilingüe (es-CL, en, pt-BR, fr-FR) e instalable (PWA) sobre el patrimonio ferroviario, salitrero, minero e histórico de la comuna de Sierra Gorda, Región de Antofagasta, Chile.

Una iniciativa de **Phaxsi Warmi** · Creación y dirección: **Millaray Torres Barraza**.

**Dirección oficial:** https://historiasdelapampa.cl (GitHub Pages con dominio propio, registrado en NIC Chile y gestionado en Cloudflare). El archivo `CNAME` del repositorio une el sitio con el dominio: no se borra ni se edita. Los paquetes de actualización no lo incluyen, para no modificarlo.

> Iniciativa independiente, educativa y de difusión patrimonial. No representa oficialmente a ninguna institución pública o privada. La plataforma es informativa y no constituye autorización de ingreso a ningún lugar.

## Contenido

| Ruta | Para qué sirve |
|---|---|
| `index.html`, `styles.css`, `app.js` | Aplicación (sin frameworks ni servidores). `styles.css` contiene el sistema de diseño (colores, tipografías, radios y sombras como variables). |
| `stamps.js` | Generador de los sellos originales del Pasaporte de la Pampa. |
| `admin.html`, `admin/` | Panel de administración (ver `MANUAL-ADMINISTRACION.html`). |
| `manifest.json`, `sw.js`, `.nojekyll` | Instalación como app, modo sin conexión y compatibilidad con GitHub Pages. |
| `404.html` | Lleva cualquier dirección inexistente al inicio de la audioguía. |
| `assets/audio/` | 152 audioguías narradas (MP3) y los tiempos de sus párrafos (.json). |
| `generador-audioguias/` | Generador de audioguías con las voces aprobadas, el diccionario de pronunciación y las versiones fijas de los programas (ver su `LEEME.md`). |
| `.github/workflows/audioguias.yml` | Automatización gratuita de GitHub: al cambiar una narración, regenera solo esa audioguía. |
| `data/places.json` | Lugares: categoría, coordenadas, acceso, accesibilidad, fuentes, datos técnicos. |
| `data/routes.json`, `data/sources.json`, `data/gallery.json` | Rutas, fuentes históricas y galería. |
| `data/config.json` | Portada, GPS del pasaporte, formulario de Memorias. |
| `data/passport.json` | Personalización de sellos y puntos de validación seguros. |
| `data/memorias.json`, `data/documents.json`, `data/activities.json` | Aportes aprobados de la comunidad, documentos históricos y preguntas propias. |
| `i18n/ui/*.json` | Textos de interfaz en 4 idiomas. |
| `i18n/content/*.json` | Fichas escritas y líneas de tiempo en 4 idiomas. |
| `i18n/narration/*.json` | Guiones narrativos de las audioguías (sin fuentes), 4 idiomas. |
| `assets/logos/` | Logotipos: `hdlp-logo-400/800/full.webp` (copias optimizadas del logotipo principal), `hdlp-og-1200x630.jpg` (imagen para compartir), originales intactos en `originales/` (las versiones anteriores, solo como archivo, en `originales/anteriores/`). |
| `assets/icons/`, `favicon.*` | Íconos de instalación creados a partir del logotipo cuadrado oficial: 192 y 512 px, versión «maskable» con margen de seguridad, Apple Touch Icon de 180 px y favicon. |
| `assets/illustrations/` | Ilustraciones originales en SVG (identificadas como ilustraciones). |
| `assets/photos/<lugar>/` | Fotografías por lugar (`principal.jpg`, `foto-01.jpg`…) y `creditos.txt`. Detección automática; ver `MANUAL-FOTOGRAFIAS.html`. |
| `assets/photos/_portada/` | Fotografía de portada del inicio. |
| `assets/audio/<lugar>/` | Narraciones profesionales MP3 por idioma (`es.mp3`, `en.mp3`, `pt.mp3`, `fr.mp3`). |
| `assets/textures/` | Texturas de curvas de nivel del sistema de diseño. |
| `audio/` | Ubicación anterior de audios (sigue siendo compatible). |
| `maps/` | Mapa esquemático propio (SVG) para consulta e impresión. |
| `fonts/`, `vendor/` | Tipografías y bibliotecas libres alojadas localmente. |
| `INSTRUCCIONES.html` | Guía paso a paso en español (publicación, instalación, edición, actualización a v2.0). |
| `MANUAL-ADMINISTRACION.html` | Manual del panel de administración. |
| `MANUAL-FOTOGRAFIAS.html`, `TABLA-FOTOGRAFIAS.csv` | Fotografías por lugar en GitHub. |
| `INVENTARIO.md` | Estado de investigación y verificación de cada lugar. |
| `AVANCES.md` | Registro de avances y próximas etapas. |
| `LICENCIAS.md` | Licencias y atribuciones. |

## Probar localmente

```
python -m http.server 8000
```
y abrir `http://localhost:8000`. (Abrir `index.html` con doble clic no funciona por las restricciones de seguridad del navegador.)

## Publicar

Ver `INSTRUCCIONES.html`. Resumen: crear repositorio público en GitHub → subir el contenido de esta carpeta → Settings → Pages → Deploy from branch → `main` / root.

## Audioguías

Si existe una narración profesional `assets/audio/<lugar>/<idioma>.mp3`, se reproduce esa (con duración real, descarga y uso sin conexión). Si no, se usa la síntesis de voz del dispositivo (Web Speech API), eligiendo la mejor voz disponible. Los MP3 se suben desde el panel de administración y reemplazan las voces automáticas de a poco.

## Administración

`admin.html` permite agregar, editar y eliminar lugares, textos, traducciones, coordenadas, fotografías, portada, audios, rutas, categorías, sellos, puntos de validación, memorias, documentos, actividades y fuentes. Guarda directamente en este repositorio con una llave personal de GitHub (permiso *Contents* limitado al repositorio). Ver `MANUAL-ADMINISTRACION.html`.

## Actualizar

Los cambios de contenido (datos, textos, fotos, audios) no requieren tocar `sw.js`. Tras cambiar el código (`app.js`, `styles.css`, `index.html`), incrementar `VERSION` en `sw.js` para que los dispositivos instalados reciban la nueva versión.
