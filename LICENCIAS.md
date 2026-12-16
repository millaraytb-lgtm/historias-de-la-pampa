# Licencias y atribuciones

## Marca y logotipos
- **Logotipo de Historias de la Pampa** y **logotipo de Phaxsi Warmi**: propiedad de Phaxsi Warmi / Millaray Torres Barraza. Todos los derechos reservados. Se incluyen sin modificaciones (`assets/logos/originales/`) y en copias redimensionadas sin alteraciones de diseño, color ni tipografía.
- **Íconos de instalación y favicon** (`assets/icons/`, `favicon.*`): tamaños derivados del logotipo cuadrado oficial, sin modificar su diseño (solo escalado y, en la versión «maskable» y Apple, un fondo café para el margen de seguridad).

## Ilustraciones
- `assets/illustrations/*.svg`: ilustraciones originales creadas para Historias de la Pampa (2026). Se muestran siempre identificadas como «ilustración artística – no es una fotografía histórica».

## Código de la aplicación
- `index.html`, `styles.css`, `app.js`, `sw.js`, `404.html`: creados para Historias de la Pampa – Phaxsi Warmi.

## Bibliotecas y recursos de terceros (alojados localmente)
| Recurso | Licencia | Ubicación |
|---|---|---|
| Leaflet 1.9.4 | BSD 2-Clause | `vendor/leaflet/` |
| Playfair Display (The Playfair Display Project Authors) | SIL Open Font License 1.1 | `fonts/` |
| Inter (The Inter Project Authors) | SIL Open Font License 1.1 | `fonts/` (`LICENSE-Inter-OFL.txt`) |

## Cartografía
- Mapa base: © colaboradores de **OpenStreetMap**, datos bajo licencia **ODbL** (https://www.openstreetmap.org/copyright). Las teselas se cargan desde `tile.openstreetmap.org` solo con conexión y no se descargan masivamente, conforme a su política de uso.
- `maps/mapa-esquematico-sierra-gorda.svg`: mapa esquemático propio generado a partir de las coordenadas citadas en `data/sources.json`.

## Fuentes históricas
- Todas las fuentes consultadas, con autor, año, enlace y fecha de consulta, están en `data/sources.json` y en la sección «Fuentes históricas» de la plataforma. Los textos son redacciones propias basadas en esas fuentes; no reproducen fragmentos extensos.

## Fotografías
- El paquete no incluye fotografías: se agregan en `assets/photos/<lugar>/`.
- Los créditos se registran en `assets/photos/<lugar>/creditos.txt` (`archivo | autor | fuente | licencia | época | descripción`).
- Solo las fotografías marcadas como `propia` se muestran como «Fotografía: Millaray Torres Barraza | Phaxsi Warmi». Las fotografías de otras personas muestran su autor, procedencia y licencia y nunca se atribuyen automáticamente a Phaxsi Warmi. Si falta el registro aparece «Crédito fotográfico pendiente de registrar».
- No se usan imágenes generadas artificialmente como fotografías de los lugares.

## Versión 2.0
- Sistema de diseño, texturas de curvas de nivel (`assets/textures/`) y sellos del Pasaporte de la Pampa (`stamps.js`): diseños originales del proyecto.
- Los aportes de la comunidad (Memorias) se publican solo con autorización expresa de su autor o autora, con su nombre, año, lugar y licencia o permiso indicado.
- Las preguntas de las actividades se generan con la información verificada de las fichas, cuyas fuentes figuran en cada ficha.

## Voces de las audioguías (v2.1)

- **Español:** voz «Claude» de Piper, `es_MX-claude-high` (rhasspy/piper-voices), con licencia Apache 2.0.
- **Inglés, portugués y francés:** modelo Kokoro-82M (hexgrad) y sus voces `af_heart`, `pf_dora` y `ff_siwis`, con licencia Apache 2.0. Se ejecuta con la biblioteca kokoro-onnx (MIT).
- **Generación:** el programa Piper (piper-tts, GPL-3.0) y la pronunciación con eSpeak NG (espeakng-loader) se usan solo como herramientas para generar los MP3. Ninguno de los dos forma parte de la plataforma publicada.
- **Audios:** los MP3 generados son obra del proyecto Historias de la Pampa – Phaxsi Warmi. Son narraciones con voz sintética y la aplicación lo indica al reproducirlas.
- **Créditos visibles:** «Acerca del proyecto», en los cuatro idiomas.
