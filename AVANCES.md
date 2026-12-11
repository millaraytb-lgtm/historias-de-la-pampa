# Registro de avances – Historias de la Pampa

## Versión 1.2.0 · 10 de diciembre de 2026
- Fotografías reales por lugar: 38 carpetas en `assets/photos/` con `creditos.txt`. Detección automática en GitHub Pages con una sola consulta pública a la API de GitHub (sin claves), revisión cada 10 min y botón «Buscar fotografías nuevas».
- Las fotos aparecen en tarjetas, fichas, galería de cada lugar, Galería histórica (filtro actuales/históricas), mapa, rutas, favoritos y reproductor. Sin fotos se mantiene la ilustración.
- Visor ampliado con deslizamiento, flechas, teclado, contador, créditos, descripciones y etiqueta de época.
- Descargas sin conexión: todo, todas las fotos, por lugar, por categoría, por ruta, solo información histórica; actualización incremental; eliminación; progreso con porcentaje y archivos; aviso de espacio y de persistencia.
- Cada versión de una foto tiene su propia dirección (`?v=`), lo que evita mostrar fotos antiguas; el service worker (`hdlp-v1.2.0`) conserva las descargas al actualizarse.
- Manual `MANUAL-FOTOGRAFIAS.html` y tabla `TABLA-FOTOGRAFIAS.csv`.

## Versión 1.1.0 · 10 de diciembre de 2026
- Guiones narrativos independientes para las 38 fichas en 4 idiomas (152 narraciones), sin referencias, fuentes ni notas de investigación. Carpeta nueva: `i18n/narration/`.
- Investigación ampliada con Municipalidad de Sierra Gorda, Estudio de Patrimonio del PRC, MUVIFE, Álbum del Desierto y libro patrimonial de Caracoles (2022). Correcciones de decretos y fechas (ver `INVENTARIO.md`).
- Nueva ficha: carro medio cajón C5Bt-18. Las oficinas antes «en construcción» ahora tienen datos de 1918/1921 y coordenadas de referencia.
- Ficha de visita ampliada (estado, autorización, caminos, estacionamiento, baños, silla de ruedas, movilidad reducida, discapacidad sensorial, distancias, ubicación en la comuna) e indicadores 🟢🟡🔴⚪.
- Reproductor: pronunciación de números y abreviaturas, aviso para instalar voces naturales, duración estimada desde el guion; se corrigieron los círculos que mostraban «0».
- Galería: espacios de fotografía por lugar y soporte de fotos propias con créditos.
- Service worker `hdlp-v1.1.0`.

## Versión 1.0.0 · 10 de diciembre de 2026

### Etapa 1 – Identidad y estructura ✅
- Logotipos oficiales incorporados sin modificaciones (ya tenían fondo transparente; solo se recortó el margen vacío en las copias optimizadas).
- Paleta, tipografías, ilustraciones originales, ícono simplificado y favicon.
- Pantalla de bienvenida animada, selector de idioma con memoria, navegación (barra lateral en escritorio, menú inferior + menú complementario en móvil), buscador.

### Etapa 2 – Investigación patrimonial 🟡 (primera ronda)
- 37 fichas en el inventario; 38 fuentes registradas.
- Locomotoras identificadas: 3501, 3511, 3518, 3525, 3573, 3223 (en Baquedano según el inventario de 2000) y 3530 (desguazada).
- Oficinas salitreras: confirmadas en la comuna Chacabuco y Lastenia Salinas; resto pendiente de verificación territorial (ver `INVENTARIO.md`).

### Etapa 3 – Contenidos 🟡
- Fichas completas en 4 idiomas para Baquedano, casa de máquinas, maestranza, tornamesa, locomotoras, Chacabuco, Pampa Unión, Pique Chela, Sierra Gorda, Caracoles y su mausoleo.
- Líneas de tiempo para Baquedano, casa de máquinas, maestranza, locomotora 3511, Chacabuco, Pampa Unión, Sierra Gorda, Caracoles y mausoleo.
- Sin fotografías (no había material con licencia verificable descargable en el entorno de trabajo).

### Etapa 4 – Audioguías 🟡
- Guiones = transcripciones (narración generada desde los textos verificados), en 4 idiomas.
- Reproductor completo con síntesis de voz del dispositivo y soporte listo para MP3/OGG.
- Pendiente: archivos de audio con voces naturales.

### Etapa 5 – Funcionalidades turísticas ✅
- Mapa Leaflet + OpenStreetMap con marcadores por categoría, filtros, geolocalización opcional y distancias en línea recta; mapa esquemático sin conexión.
- 6 rutas patrimoniales (una virtual); filtros de accesibilidad; favoritos, visitados, escuchados, rutas guardadas; descargas sin conexión con selección e IndexedDB.

### Etapa 6 – Publicación ✅
- PWA instalable, `sw.js`, `.nojekyll`, rutas relativas, generador de QR (PNG/SVG) y letrero A4, instrucciones.

## Próximos pasos sugeridos
1. Visita de terreno: fotos propias, condiciones de acceso, horarios, valores y accesibilidad (llenar `visit`, `a11y`, `filters`).
2. Confirmar con el Consejo de Monumentos Nacionales los decretos de Francisco Puelma, Pampa Unión y las demás oficinas.
3. Verificar inventario actual de locomotoras y coches en Baquedano (números, fabricantes, años).
4. Verificar territorialmente las oficinas del listado preliminar y las candidatas nuevas.
5. Contrastar la imagen del mausoleo del logotipo con fotografías actuales del cementerio de Caracoles.
6. Fichas individuales de los edificios de Chacabuco (teatro, pulpería, plaza, viviendas) con fuentes.
7. Audios MP3 con voces naturales con licencia de uso público, cuando se disponga de una herramienta gratuita adecuada.

## Cómo continuar en una nueva conversación
Adjunta el ZIP actual y este archivo, e indica la etapa o el lugar que quieres trabajar. Se mantendrá la misma estructura de archivos e identidad visual.
