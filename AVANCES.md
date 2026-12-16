# Registro de avances – Historias de la Pampa

## Versión 2.2.0 · 16 de diciembre de 2026 — revisión histórica de los 38 lugares

- Reescritura de las 38 fichas y audioguías a partir de fuentes institucionales y especializadas (MUVIFE, Consejo de Monumentos Nacionales, Memoria Chilena, Biblioteca Nacional Digital, BCN, INE, Estudios Atacameños, Chungara, Diálogo Andino, Óscar Bermúdez 1967, «El Abecé» 1923).
- Se eliminaron las secciones y expresiones provisionales; los antecedentes sin respaldo suficiente pasan a un registro interno fuera de la plataforma.
- Fundación de localidades diferenciada de la creación de la comuna (D.F.L. 1-2868 de 1980). Población comunal según el Censo 2024 del INE.
- Coherencia técnica: tipo W (Baldwin y Borsig), tipo Q (Henschel), petróleo bunker, ténderes Vanderbilt; ficha técnica con combustible.
- Nombres de fichas: «Oficina Salitrera Araucana», «Oficina Salitrera Agustín Edwards», «Estación Chela y oficina Concepción», «Estanques de agua ferroviarios», «Sala de fuerza y campamentos ferroviarios» (identificadores sin cambios).
- Textos de interfaz sin expresiones provisionales; la ficha omite los datos vacíos en lugar de mostrar «Información no verificada».
- 14 fuentes nuevas en la bibliografía.
- «Acerca del proyecto»: el apartado «Cómo se construyó» se reemplaza por «De una idea a un sueño hecho realidad», con el texto de su creadora.
- Traducciones completas al inglés, portugués y francés; audioguías regeneradas en los cuatro idiomas.

## Versión 2.1.0 · 16 de diciembre de 2026 — audioguías narradas
Incluye todo lo de la versión 2.0.1 (dominio oficial, instalación, nueva identidad visual), que no llegó a publicarse por separado.

**Audioguías narradas en 4 idiomas**
- **152 audioguías** (38 lugares × 4 idiomas), generadas con las voces aprobadas: Claude (Piper) en español, y Heart, Dora y Siwis (Kokoro-82M) en inglés, portugués y francés. Todas son gratuitas y de licencia Apache 2.0.
- **Calidad de audio:** volumen uniforme (−16 LUFS), pausas naturales entre oraciones y párrafos, MP3 mono de 64 kb/s (unos 17 MB por idioma).
- **Pronunciación:** los nombres chilenos se pronuncian en español en los cuatro idiomas, y los años se leen correctamente en inglés. Las contracciones francesas («d'Antofagasta») están corregidas. El diccionario es editable: `generador-audioguias/pronunciacion.json`.
- **Texto sincronizado:** el párrafo que se escucha se resalta con los colores de la plataforma. Tocar un párrafo, o seleccionarlo con el teclado y Enter, salta a ese punto. Se mantienen reproducir, pausar y retroceder o avanzar 15 s.
- **Transparencia:** el reproductor indica «Narración con voz sintética», o «Narración grabada» cuando se suba una grabación propia.
- **Descargas:** los audios se descargan solo en los idiomas elegidos; «Descargar todo» incluye solo los del idioma actual. Funcionan sin conexión, junto con sus tiempos de párrafo.
- **Créditos y licencias:** en «Acerca del proyecto» (4 idiomas) y en `LICENCIAS.md`.

**Actualizar una audioguía sin rehacer todas**
- La carpeta `generador-audioguias/` guarda el generador, las voces, las velocidades, las pausas, el diccionario y las versiones exactas de los programas.
- Cada audioguía guarda una «huella» de su texto. Al cambiar una narración, se regenera solo esa audioguía.
- `.github/workflows/audioguias.yml` hace esto automáticamente en GitHub (gratis en repositorios públicos) y vuelve a publicar el sitio. También se puede ejecutar a mano para un lugar.
- Las grabaciones propias nunca se reemplazan.

**Revisión histórica (antes de narrar)**
- Se verificaron con fuentes las fechas y cifras de los 38 lugares: 1910 y junio de 1975 en Baquedano; D.S. N.º 1639 del 16-12-1983; Chacabuco (1922–1924, Monumento Histórico en 1971, campo de prisioneros entre 1973 y 1975, 150.000 t al año); la planta solar de Las Salinas de 1872 y el decreto 600 de 2018; José Santos Ossa (1866); Caracoles (marzo de 1870); la comuna de Sierra Gorda (DFL 1-2868 de 1980); Pampa Unión (1911–1954); las cifras de producción de 1918 y de población hacia 1921 del Álbum del Desierto.
- **Corrección: locomotora 3511.** Fue declarada inoperativa en 1996, pero volvió a correr una vez en febrero de 2002 (informe de Ian Thomson, 2003). Se agregó la fuente `intsteam2003`.
- **Corrección: Caracoles.** La expedición de 1870 fue «organizada» (no «encabezada») por José Díaz Gana, que según El Mercurio de Antofagasta no viajó en ella.

**Archivos que ya no se usan:** se eliminaron el generador de QR y el material de letreros (`qr.html`, `vendor/qrcode/`, `material-difusion/`).

## Versión 2.0.1 · 15 de diciembre de 2026 — dominio oficial, instalación y nueva identidad visual

**Dominio oficial https://historiasdelapampa.cl**
- Detección automática de fotografías y audios MP3 también en el dominio propio. Antes solo funcionaba en direcciones github.io, así que en la versión 1.2 publicada en el dominio no se detectaban las fotos nuevas.
- Panel de administración: reconoce el repositorio desde el dominio, y «Ver sitio» abre historiasdelapampa.cl.
- Enlaces para compartir: dirección canónica, Open Graph y tarjeta de X/Twitter con direcciones absolutas del dominio (imagen 1200 × 630).
- `manifest.json` con identificador estable, accesos directos (Audioguías, Mapa, Pasaporte) y detección de app instalada. Todas las rutas siguen siendo relativas: funciona igual en el dominio y en el repositorio de pruebas.
- `404.html`: cualquier dirección inexistente vuelve al inicio de la audioguía (conserva la sección tras #).
- Se eliminaron de la plataforma el generador de códigos QR (`qr.html`, `vendor/qrcode/`), la sección de letreros A4 (`material-difusion/`) y todo botón o texto sobre códigos QR. El código QR y el material gráfico se gestionan fuera de la plataforma. En su lugar, Mi espacio y Configuración ofrecen «Compartir Historias de la Pampa», que comparte el enlace del dominio oficial.
- Los paquetes no incluyen `CNAME`, para conservar el del repositorio sin tocarlo (ver INSTRUCCIONES, sección 2.0.1).

**Instalación en la pantalla de inicio**
- Botón «Instalar audioguía» en la bienvenida (con invitación a guardar la app), en el inicio, en el menú, en Mi espacio, en Configuración y en Sin conexión.
- Android, Chrome y Edge: instalación directa con la ventana del sistema cuando el navegador la ofrece. Si no la ofrece, se muestran los pasos manuales.
- iPhone y iPad: hoja con 3 pasos ilustrados (Compartir, Agregar a pantalla de inicio, Agregar, con «Abrir como app web»), incluida la variante de iOS 26. Aviso cuando la página se abre dentro de Instagram, Facebook u otras apps.
- La invitación se oculta cuando la app ya está instalada o abierta como app. En la app instalada se sugiere una vez descargar los contenidos para usar sin conexión.
- Actualizaciones automáticas: la app busca una versión nueva al abrirse y al volver a ella (máximo una vez por hora) y se recarga sola, sin reinstalar.
- Gratuita, opcional, sin cuenta y sin datos personales. Textos en los 4 idiomas.

**Nueva identidad visual**
- Nuevo logotipo principal en la cabecera (celular, tablet y computador), pantalla de bienvenida, «Acerca del proyecto», pasaporte descargable y panel de administración. Copias optimizadas en 400, 800 y 1365 px, sin deformar ni recortar el diseño (solo se quitaron márgenes transparentes).
- Logotipo cuadrado como ícono de instalación: 192 × 192, 512 × 512, versiones «maskable» con margen de seguridad, Apple Touch Icon de 180 × 180 y favicon (16, 32, 48 px e .ico). `manifest.json` actualizado.
- Imagen para compartir en redes (`hdlp-og-1200x630.jpg`) con el nuevo logotipo.
- Caché del service worker actualizada a `hdlp-v2.0.1` para que no siga apareciendo el logotipo anterior.
- Los archivos originales del logotipo anterior quedan solo como archivo en `assets/logos/originales/anteriores/` (no se usan).

**Archivos del logotipo e íconos anteriores que ya no se usan** (se pueden eliminar del repositorio): `assets/logos/historias-de-la-pampa-640.png`, `assets/logos/historias-de-la-pampa-640.webp`, `assets/logos/historias-de-la-pampa-1200.webp`, `assets/logos/originales/Historias_de_la_Pampa__Audiogu_a_Patrimonial.png` (su copia está en `originales/anteriores/`), `assets/icons/icon-180.png`, `assets/icons/icon.svg`, `assets/icons/icon-maskable.svg`, y, por la eliminación de las secciones de QR: `qr.html`, `vendor/qrcode/qrcode.js`, `vendor/qrcode/LICENSE` (si existe) y la carpeta `material-difusion/` completa.

**Íconos ya instalados:** Android actualiza el ícono de la app instalada por sí solo (puede tardar hasta un día). En iPhone/iPad el ícono de la pantalla de inicio no se renueva: hay que eliminar el acceso y volver a «Agregar a pantalla de inicio».

## Versión 2.0.0 · 15 de diciembre de 2026 — Historias de la Pampa 2.0
**Respaldo previo:** la versión 1.2.0 se conservó intacta antes de modificar el proyecto (`historias-de-la-pampa-v1.2.0.zip`).

**Diseño**
- Sistema de diseño centralizado en `styles.css` (paleta Arena, Desierto, Cobre, Cobre profundo, Terracota, Carbón y Noche pampina; Playfair Display + Inter alojadas localmente; texturas de curvas de nivel; separadores ferroviarios). Modo claro, oscuro y alto contraste.
- Inicio compacto con portada fotográfica administrable (`assets/photos/_portada/`), accesos rápidos, «Cerca de ti», lugares imperdibles en composición editorial, rutas, audioguías destacadas y accesos a Pasaporte, Memorias, Actividades y Archivo.
- Barra inferior móvil (Inicio, Explorar, Mapa, Favoritos, Mi espacio) y menú superior horizontal en computadores. Selector de idioma en todas las pantallas.
- Fichas editoriales con columna lateral (visita, sello, ubicación). Lugares sin fotografía: portada tipográfica identificada como tal.

**Audioguías**
- MP3 profesionales por lugar e idioma (`assets/audio/<lugar>/<idioma>.mp3`), detectados automáticamente; si no existen, voz del dispositivo.
- Minirreproductor que aparece solo con una audioguía activa, se puede cerrar y abrir a pantalla completa (transcripción sincronizada, velocidad, idioma, descarga).
- Descarga de MP3 para uso sin conexión (con soporte de reproducción parcial en el service worker).

**Pasaporte de la Pampa**
- Sellos originales y distintos para cada lugar (`stamps.js`), personalizables desde el panel.
- «Estuve aquí» validado por GPS (una sola lectura, sin seguimiento), radio configurable, precisión mínima, sin duplicados, funciona sin conexión.
- «Cerca de ti» al ingresar, solo con autorización previa de ubicación.
- Puntos de validación seguros para lugares restringidos o sin coordenadas.
- Respaldo y recuperación (archivo o código, con verificación de integridad) y descarga del pasaporte como imagen de recuerdo o PDF.

**Memorias, documentos y actividades**
- Memorias de la comunidad (fotografías, testimonios, recuerdos) publicadas solo con aprobación y autorización; recepción gratuita con Google Forms y revisión desde el panel.
- Documentos históricos digitalizados.
- Trivia y memoria con tres niveles, generadas a partir de la información verificada de las fichas, más preguntas propias desde el panel.

**Panel de administración** (`admin.html`)
- Lugares (datos, textos en 4 idiomas, visita, accesibilidad, coordenadas con mapa, narraciones, fuentes), fotografías y portada (optimización automática y créditos), audios MP3, rutas, categorías, pasaporte y GPS, memorias, documentos, actividades, fuentes, traducciones, configuración e historial con reversión. Sin servidores ni bases de datos externas: guarda en GitHub con una llave personal limitada al repositorio.

**Conservado:** 38 lugares y todos sus contenidos, 4 idiomas, 152 narraciones, 50 fuentes, coordenadas verificadas, rutas, galería, descargas sin conexión, favoritos, código QR y dirección web.

**Archivos que ya no se usan** (se pueden eliminar del repositorio): `fonts/source-sans-3-latin-400-normal.woff2`, `fonts/source-sans-3-latin-600-normal.woff2`, `fonts/source-sans-3-latin-700-normal.woff2`, `fonts/LICENSE-SourceSans3-OFL.txt`.

**Pendiente de prueba en dispositivos reales:** GPS en terreno (precisión en cada lugar), voces del dispositivo, reproducción MP3 sin conexión en iPhone, panel con la API real de GitHub.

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
