# Generador ZPL

Editor en el navegador para crear una etiqueta ZPL de tamaño fijo: **100 × 100 mm, 203 dpi (800 × 800 puntos)**. La página utiliza Bootstrap 5.3 desde CDN; ábrela con conexión a internet para cargar sus estilos.

## Opciones

- **Texto:** conserva los espacios y los saltos de línea, con un máximo de 40 líneas. «Ajustar automáticamente y centrar» maximiza el tamaño de la fuente sin que el bloque exceda el lienzo. Al desactivarlo, se puede escoger un tamaño de 8 a 160 puntos y una de nueve posiciones: cuatro esquinas, cuatro centros de lado y centro.
- **Imagen:** acepta imágenes decodificables por el navegador, por ejemplo PNG, JPG, WebP, GIF, SVG y BMP. Otros formatos también funcionarán si el navegador puede abrirlos. El límite es 10 MB. La imagen se centra, conserva su proporción y se convierte a blanco y negro para generar el gráfico ZPL. Para exportar este modo, completa la descripción accesible.
- **Tipografía:** el selector incluye DejaVu Sans, DejaVu Serif y DejaVu Sans Mono, servidas localmente desde `fonts/`. El listado es intencionalmente hardcodeado; el aviso de licencia está en `fonts/COPYRIGHT-DejaVu.txt`.
- **Salida:** el control de cantidad añade `^PQ` al ZPL. «Invertir colores» invierte el lienzo completo en ambos modos.

El texto y las imágenes se rasterizan para que la tipografía elegida coincida con la impresión. El mapa de bits se comprime en formato Z64 dentro de `^GFA`; la interfaz muestra el tamaño anterior y posterior a la compresión. Las Zebra ZD420 y ZD421 admiten ZPL; no eran los modelos a los que apuntaba la advertencia genérica sobre equipos antiguos. Confirma la compatibilidad con el firmware instalado y prueba una etiqueta antes de imprimir en lote. El código se puede copiar o descargar como `etiqueta-text.zpl` o `etiqueta-image.zpl`.

## Publicar en GitHub Pages

El workflow `.github/workflows/deploy-pages.yml` publica los archivos estáticos cuando se actualiza `main` o `master`, o al ejecutarlo manualmente desde Actions. En los ajustes del repositorio, selecciona **Pages → Build and deployment → GitHub Actions**. La URL publicada aparecerá en el resultado del workflow.

## Archivos

- `index.html`: estructura y controles accesibles.
- `styles.css`: tema oscuro y diseño adaptable.
- `app.js`: controles, tipografías, vista previa e interacción.
- `zpl.js`: empaquetado del mapa de bits, compresión Z64, CRC y estructura ZPL.
- `fonts/`: tipografías DejaVu y su aviso de licencia.

## Organización del JavaScript

`app.js` separa la conversión de texto y la de imagen:

- `textLayout()` calcula tamaño, alineación y coordenadas compartidas por la vista previa y el ZPL. En modo automático, busca por medición de texto la fuente más grande que cabe en el área imprimible.
- `drawTextPreview()` usa la fuente local seleccionada. `printableCanvasPixels()` umbraliza el lienzo y aplica la inversión antes de imprimir.
- `imageBitmap()` adapta la proporción de las imágenes y las convierte a monocromo.
- `updateDesign()` sincroniza controles y vista previa; `generateZpl()` pide al codificador comprimido el ZPL y descarta resultados de ediciones anteriores.
- `loadImage()` valida el archivo y usa una versión de carga para evitar que una selección anterior reemplace la más reciente.
- `zpl.js` convierte los píxeles en bytes, los comprime con zlib/deflate, los codifica como Z64 y calcula el CRC-16 requerido por Zebra.

Para añadir una tipografía, copia el archivo `.ttf` o `.otf` y su licencia a `fonts/`, registra su `@font-face` en `styles.css`, agrega la opción a `index.html` y su nombre permitido en `FONT_FAMILIES` dentro de `app.js`. Se debe generar el ZPL de nuevo para que la fuente quede rasterizada en la etiqueta.

## Accesibilidad y límites

La interfaz incluye etiquetas explícitas, controles operables por teclado, enlace para saltar al contenido, foco visible, anuncios de estado y texto alternativo actualizado para la vista previa. Para imágenes se solicita una descripción accesible. La conversión a blanco y negro usa un umbral fijo y los GIF animados utilizan su primer fotograma. Revisa la etiqueta en la impresora antes de imprimir en lote.

El soporte de SVG, BMP y formatos adicionales depende de la implementación de imágenes del navegador. Los recursos SVG externos pueden ser bloqueados al convertirlos por seguridad; en ese caso, usa una copia local rasterizada.
