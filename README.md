# Generador ZPL

Editor en el navegador para crear una etiqueta ZPL de tamaño fijo: **100 × 100 mm, 203 dpi (800 × 800 puntos)**. La página utiliza Bootstrap 5.3 desde CDN; ábrela con conexión a internet para cargar sus estilos.

## Opciones

- **Texto:** conserva los espacios y los saltos de línea, con un máximo de 40 líneas. «Ajustar automáticamente y centrar» maximiza el tamaño de la fuente sin que el bloque exceda el lienzo. Al desactivarlo, se puede escoger un tamaño de 8 a 160 puntos y una de nueve posiciones: cuatro esquinas, cuatro centros de lado y centro.
- **Imagen:** acepta imágenes decodificables por el navegador, por ejemplo PNG, JPG, WebP, GIF, SVG y BMP. Otros formatos también funcionarán si el navegador puede abrirlos. El límite es 10 MB. La imagen se centra, conserva su proporción y se convierte a blanco y negro para generar el gráfico ZPL. Para exportar este modo, completa la descripción accesible.
- **Tipografía:** el selector incluye automáticamente las fuentes `.ttf`, `.otf`, `.woff` y `.woff2` de `fonts/`. El manifiesto se genera al publicar y el script para generarlo localmente es `scripts/generate-font-manifest.py`. Revisa y conserva las licencias de cada tipografía.
- **Salida:** el control de cantidad añade `^PQ` al ZPL. «Invertir colores» invierte el lienzo completo en ambos modos.

El texto y las imágenes se rasterizan para que la tipografía elegida coincida con la impresión. El mapa de bits se comprime en formato Z64 dentro de `^GFA`; la interfaz muestra el tamaño anterior y posterior a la compresión. Las Zebra ZD420 y ZD421 admiten ZPL; no eran los modelos a los que apuntaba la advertencia genérica sobre equipos antiguos. Confirma la compatibilidad con el firmware instalado y prueba una etiqueta antes de imprimir en lote. El código se puede copiar o descargar como `etiqueta-text.zpl` o `etiqueta-image.zpl`.

## Publicar en GitHub Pages

El workflow `.github/workflows/deploy-pages.yml` publica los archivos estáticos cuando se actualiza `main` o `master`, o al ejecutarlo manualmente desde Actions. En los ajustes del repositorio, selecciona **Pages → Build and deployment → GitHub Actions**. La URL publicada aparecerá en el resultado del workflow.

## Archivos

- `index.html`: estructura y controles accesibles.
- `styles.css`: tema oscuro y diseño adaptable.
- `app.js`: punto de entrada de la aplicación.
- `js/app.js`: coordinación de la interfaz y sus eventos.
- `js/dom.js`, `js/constants.js`: referencias del DOM y constantes compartidas.
- `js/fonts.js`: carga del manifiesto y registro de tipografías locales.
- `js/text.js`, `js/images.js`: cálculo/representación de texto e imágenes.
- `zpl.js`: empaquetado del mapa de bits, compresión Z64, CRC y estructura ZPL.
- `fonts/`: tipografías, licencias y manifiesto generado.

## Organización del JavaScript

`js/app.js` coordina la aplicación; `js/text.js`, `js/images.js` y `js/fonts.js` mantienen separadas las operaciones de cada área. `zpl.js` es un módulo independiente: convierte los píxeles en bytes, los comprime con zlib/deflate, los codifica como Z64 y calcula el CRC-16 requerido por Zebra.

Para añadir una tipografía, copia su archivo `.ttf`, `.otf`, `.woff` o `.woff2` y la licencia correspondiente a `fonts/`. El nombre del archivo se usa como nombre de la opción. Ejecuta `python3 scripts/generate-font-manifest.py` para actualizar `fonts/fonts.json`; el workflow de GitHub Pages lo ejecuta automáticamente al publicar. No hace falta editar el HTML, CSS ni JavaScript. Al seleccionar la fuente, se carga desde `fonts/` y se rasteriza en el ZPL. Para probar localmente, sirve el proyecto por HTTP (por ejemplo, `python3 -m http.server`); los módulos ES no funcionan si se abre `index.html` directamente como `file://`.

## Accesibilidad y límites

La interfaz incluye etiquetas explícitas, controles operables por teclado, enlace para saltar al contenido, foco visible, anuncios de estado y texto alternativo actualizado para la vista previa. Para imágenes se solicita una descripción accesible. La conversión a blanco y negro usa un umbral fijo y los GIF animados utilizan su primer fotograma. Revisa la etiqueta en la impresora antes de imprimir en lote.

El soporte de SVG, BMP y formatos adicionales depende de la implementación de imágenes del navegador. Los recursos SVG externos pueden ser bloqueados al convertirlos por seguridad; en ese caso, usa una copia local rasterizada.
