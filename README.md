# Historias de la Pampa · Audioguía patrimonial (v1.2.0)

**Escucha el pasado, descubre el territorio.**

Plataforma web gratuita, multilingüe (es-CL, en, pt-BR, fr-FR) e instalable (PWA) sobre el patrimonio ferroviario, salitrero, minero e histórico de la comuna de Sierra Gorda, Región de Antofagasta, Chile.

Una iniciativa de **Phaxsi Warmi** · Creación y dirección: **Millaray Torres Barraza**.

> Iniciativa independiente, educativa y de difusión patrimonial. No representa oficialmente a ninguna institución pública o privada. La plataforma es informativa y no constituye autorización de ingreso a ningún lugar.

## Contenido

| Ruta | Para qué sirve |
|---|---|
| `index.html`, `styles.css`, `app.js` | Aplicación (sin frameworks ni servidores). |
| `manifest.json`, `sw.js`, `.nojekyll` | Instalación como app, modo sin conexión y compatibilidad con GitHub Pages. |
| `qr.html` | Generador del código QR único (PNG/SVG) y del letrero A4. Funciona sin conexión. |
| `data/places.json` | Lugares: categoría, coordenadas, acceso, accesibilidad, fuentes, datos técnicos. |
| `data/routes.json`, `data/sources.json`, `data/gallery.json` | Rutas, fuentes históricas y galería. |
| `i18n/ui/*.json` | Textos de interfaz en 4 idiomas. |
| `i18n/content/*.json` | Fichas escritas y líneas de tiempo en 4 idiomas. |
| `i18n/narration/*.json` | Guiones narrativos de las audioguías (sin fuentes), 4 idiomas. |
| `assets/logos/` | Logotipos (originales intactos en `originales/` y copias optimizadas). |
| `assets/icons/`, `favicon.*` | Ícono simplificado de la app (no reemplaza el logotipo). |
| `assets/illustrations/` | Ilustraciones originales en SVG (identificadas como ilustraciones). |
| `assets/photos/<lugar>/` | Fotografías por lugar (`principal.jpg`, `foto-01.jpg`…) y `creditos.txt`. Detección automática; ver `MANUAL-FOTOGRAFIAS.html`. |
| `audio/` | Carpeta preparada para audios futuros. |
| `maps/` | Mapa esquemático propio (SVG) para consulta e impresión. |
| `fonts/`, `vendor/` | Tipografías y bibliotecas libres alojadas localmente. |
| `material-difusion/` | Propuesta de letrero (sin QR hasta tener la URL definitiva). |
| `INSTRUCCIONES.html` | Guía paso a paso en español (publicación, instalación, edición). |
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

Se reproducen con la síntesis de voz del dispositivo (Web Speech API), eligiendo automáticamente la mejor voz disponible para cada idioma. En esta versión **no hay archivos MP3**: el entorno de desarrollo no tenía acceso a voces neuronales gratuitas descargables, y las voces sintéticas locales disponibles eran demasiado robóticas. El reproductor ya admite archivos MP3/OGG por lugar e idioma (`"audio"` en `data/places.json`).

## Actualizar

Tras cualquier cambio, incrementar `VERSION` en `sw.js` para que los dispositivos instalados reciban la nueva versión.
