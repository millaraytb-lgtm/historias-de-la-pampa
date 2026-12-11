# Licencias y atribuciones

## Marca y logotipos
- **Logotipo de Historias de la Pampa** y **logotipo de Phaxsi Warmi**: propiedad de Phaxsi Warmi / Millaray Torres Barraza. Todos los derechos reservados. Se incluyen sin modificaciones (`assets/logos/originales/`) y en copias redimensionadas sin alteraciones de diseño, color ni tipografía.
- **Ícono simplificado de la app y favicon** (`assets/icons/`): adaptación creada para este proyecto, inspirada en el logotipo oficial. No lo reemplaza.

## Ilustraciones
- `assets/illustrations/*.svg`: ilustraciones originales creadas para Historias de la Pampa (2026). Se muestran siempre identificadas como «ilustración artística – no es una fotografía histórica».

## Código de la aplicación
- `index.html`, `styles.css`, `app.js`, `sw.js`, `qr.html`: creados para Historias de la Pampa – Phaxsi Warmi.

## Bibliotecas y recursos de terceros (alojados localmente)
| Recurso | Licencia | Ubicación |
|---|---|---|
| Leaflet 1.9.4 | BSD 2-Clause | `vendor/leaflet/` |
| qrcode-generator 1.4.4 (Kazuhiko Arase) | MIT | `vendor/qrcode/` |
| Playfair Display (The Playfair Display Project Authors) | SIL Open Font License 1.1 | `fonts/` |
| Source Sans 3 (Adobe) | SIL Open Font License 1.1 | `fonts/` |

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
