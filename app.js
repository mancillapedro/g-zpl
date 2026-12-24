"use strict";

/**
 * Generador de una etiqueta fija de 800 × 800 dots.
 * La interfaz, el lienzo y el ZPL comparten las mismas medidas y coordenadas.
 */
const LABEL_DOTS = 800;
/** Margen mínimo de texto alrededor del área imprimible, expresado en dots. */
const TEXT_MARGIN = 24;
/** Límite para evitar texto que no pueda representarse dentro de la etiqueta. */
const MAX_TEXT_LINES = 40;
/** Límite de carga para reducir el uso accidental excesivo de memoria. */
const IMAGE_SIZE_LIMIT = 10 * 1024 * 1024;
const FONT_FAMILIES = new Set(["DejaVu Sans", "DejaVu Serif", "DejaVu Sans Mono","LIBERTARIO"]);
/** Extensiones consultadas cuando el selector de archivos no informa un MIME. */
const IMAGE_EXTENSION_PATTERN = /\.(avif|bmp|gif|jpe?g|png|svg|tiff?|webp)$/i;
const ANCHOR_LABELS = {
  "top-left": "arriba a la izquierda",
  "top-center": "arriba al centro",
  "top-right": "arriba a la derecha",
  "middle-left": "al centro a la izquierda",
  "middle-center": "al centro",
  "middle-right": "al centro a la derecha",
  "bottom-left": "abajo a la izquierda",
  "bottom-center": "abajo al centro",
  "bottom-right": "abajo a la derecha"
};

const elements = {
  textMode: document.getElementById("textMode"),
  imageMode: document.getElementById("imageMode"),
  textSettings: document.getElementById("textSettings"),
  imageSettings: document.getElementById("imageSettings"),
  fontChoice: document.getElementById("fontChoice"),
  labelText: document.getElementById("labelText"),
  textError: document.getElementById("textError"),
  centerText: document.getElementById("centerText"),
  manualTextSettings: document.getElementById("manualTextSettings"),
  textFontSize: document.getElementById("textFontSize"),
  textFontSizeValue: document.getElementById("textFontSizeValue"),
  textAnchor: document.getElementById("textAnchor"),
  imageFile: document.getElementById("imageFile"),
  imageDescription: document.getElementById("imageDescription"),
  imageError: document.getElementById("imageError"),
  imageScale: document.getElementById("imageScale"),
  imageScaleValue: document.getElementById("imageScaleValue"),
  removeImageButton: document.getElementById("removeImageButton"),
  quantity: document.getElementById("quantity"),
  invertColors: document.getElementById("invertColors"),
  canvas: document.getElementById("labelCanvas"),
  previewDescription: document.getElementById("previewDescription"),
  modeSummary: document.getElementById("modeSummary"),
  output: document.getElementById("zplOutput"),
  outputSummary: document.getElementById("outputSummary"),
  outputError: document.getElementById("outputError"),
  status: document.getElementById("statusMessage"),
  copyButton: document.getElementById("copyButton"),
  downloadButton: document.getElementById("downloadButton")
};

const canvasContext = elements.canvas.getContext("2d", { willReadFrequently: true });
let selectedImage = null;
let selectedImageName = "";
let imageLoadVersion = 0;
let designVersion = 0;
let fontLoadVersion = 0;
let loadedFontFamily = "";

/** Devuelve el modo activo según la opción seleccionada en el formulario. */
function currentMode() {
  return elements.imageMode.checked ? "image" : "text";
}

/** Anuncia mensajes de estado en la región accesible de la página. */
function announce(message) {
  elements.status.textContent = message;
}

/** Normaliza la cantidad a los límites admitidos por el control y ^PQ. */
function labelQuantity() {
  const parsed = Number.parseInt(elements.quantity.value, 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(9999, Math.max(1, parsed));
}

/** Deshabilita exportaciones mientras el diseño está vacío o no es válido. */
function markOutputUnavailable(message = "") {
  elements.output.value = "";
  elements.output.removeAttribute("aria-busy");
  elements.outputSummary.textContent = message;
  elements.copyButton.disabled = true;
  elements.downloadButton.disabled = true;
}

/** Muestra errores de carga o compresión tanto visualmente como por lector. */
function showOutputError(message) {
  elements.outputError.textContent = message;
  elements.outputError.hidden = false;
  elements.outputSummary.textContent = "No se pudo generar el archivo.";
  elements.output.removeAttribute("aria-busy");
  elements.copyButton.disabled = true;
  elements.downloadButton.disabled = true;
  announce(message);
}

/** Umbraliza el lienzo e invierte sus píxeles antes de codificarlos para ZPL. */
function printableCanvasPixels() {
  const imageData = canvasContext.getImageData(0, 0, LABEL_DOTS, LABEL_DOTS);
  const invert = elements.invertColors.checked;

  for (let offset = 0; offset < imageData.data.length; offset += 4) {
    const luminance = .299 * imageData.data[offset] +
      .587 * imageData.data[offset + 1] +
      .114 * imageData.data[offset + 2];
    const isBlack = (luminance < 128) !== invert;
    const value = isBlack ? 0 : 255;
    imageData.data[offset] = value;
    imageData.data[offset + 1] = value;
    imageData.data[offset + 2] = value;
    imageData.data[offset + 3] = 255;
  }
  canvasContext.putImageData(imageData, 0, 0);
  return imageData;
}

/** Comprime una versión del lienzo y descarta resultados de ediciones antiguas. */
async function generateZpl(imageData, version) {
  elements.output.setAttribute("aria-busy", "true");
  elements.outputSummary.textContent = "Comprimiendo mapa de bits…";
  try {
    const result = await globalThis.ZplCodec.bitmapToZpl(imageData, {
      width: LABEL_DOTS,
      height: LABEL_DOTS,
      quantity: labelQuantity()
    });
    if (version !== designVersion) return;

    elements.output.value = result.zpl;
    elements.outputSummary.textContent =
      `${formatByteCount(result.rawBytes)} sin comprimir → ${formatByteCount(result.compressedBytes)} Z64`;
    elements.copyButton.disabled = false;
    elements.downloadButton.disabled = false;
  } catch (error) {
    if (version !== designVersion) return;
    const message = error instanceof Error
      ? error.message
      : "Ocurrió un error inesperado al comprimir el mapa de bits.";
    showOutputError(message);
  } finally {
    if (version === designVersion) elements.output.removeAttribute("aria-busy");
  }
}

/** Formatea bytes para mostrar la reducción de tamaño del gráfico. */
function formatByteCount(bytes) {
  return bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
}

/** Normaliza saltos CRLF/CR a LF y conserva también las líneas vacías. */
function textLines() {
  return elements.labelText.value.replace(/\r\n?/g, "\n").split("\n");
}

/** Returns the selected local font in the CSS syntax used by canvas. */
function canvasFont(size) {
  return `${size}px "${elements.fontChoice.value}"`;
}

/**
 * Calcula tamaño, alineación y coordenadas del bloque de texto.
 * El modo automático busca el mayor tamaño que cabe; el manual usa el tamaño
 * y el ancla elegidos en los controles.
 */
function textLayout(lines) {
  const availableSize = LABEL_DOTS - TEXT_MARGIN * 2;
  const automatic = elements.centerText.checked;
  const anchor = automatic ? "middle-center" : elements.textAnchor.value;
  let fontSize = Number(elements.textFontSize.value);

  if (automatic) {
    let low = 1;
    let high = availableSize;
    while (low < high) {
      const candidate = Math.ceil((low + high) / 2);
      canvasContext.font = canvasFont(candidate);
      const textFits = lines.every(line => canvasContext.measureText(line).width <= availableSize);
      const heightFits = Math.ceil(candidate * 1.25) * lines.length <= availableSize;
      if (textFits && heightFits) low = candidate;
      else high = candidate - 1;
    }
    fontSize = low;
  }

  const lineHeight = Math.ceil(fontSize * 1.25);
  const totalHeight = lineHeight * lines.length;
  const [vertical, horizontal] = anchor.split("-");
  const firstY = vertical === "top"
    ? TEXT_MARGIN
    : vertical === "bottom"
      ? LABEL_DOTS - TEXT_MARGIN - totalHeight
      : Math.floor((LABEL_DOTS - totalHeight) / 2);
  const maxLineWidth = Math.max(...lines.map(line => {
    canvasContext.font = canvasFont(fontSize);
    return canvasContext.measureText(line).width;
  }));
  const fits = maxLineWidth <= availableSize && totalHeight <= availableSize;
  const alignment = horizontal === "center" ? "C" : horizontal === "right" ? "R" : "L";
  return { fontSize, lineHeight, firstY, horizontal, alignment, fits, anchor };
}

/** Pinta el fondo blanco del lienzo antes de dibujar cada actualización. */
function clearCanvas() {
  canvasContext.fillStyle = "#fff";
  canvasContext.fillRect(0, 0, LABEL_DOTS, LABEL_DOTS);
}

/** Dibuja la vista previa de texto con las mismas métricas usadas por ZPL. */
function drawTextPreview(lines, layout) {
  clearCanvas();
  const { fontSize, lineHeight, firstY, horizontal } = layout;
  canvasContext.fillStyle = "#111";
  canvasContext.font = canvasFont(fontSize);
  canvasContext.textBaseline = "middle";
  canvasContext.textAlign = horizontal;
  lines.forEach((line, index) => {
    const x = horizontal === "left"
      ? TEXT_MARGIN
      : horizontal === "right"
        ? LABEL_DOTS - TEXT_MARGIN
        : LABEL_DOTS / 2;
    const y = firstY + lineHeight * index + lineHeight / 2;
    canvasContext.fillText(line, x, y);
  });
  canvasContext.textAlign = "left";
}

/** Acepta tipos MIME de imagen y extensiones comunes si el sistema no da MIME. */
function isImageFile(file) {
  return file.type.startsWith("image/") || IMAGE_EXTENSION_PATTERN.test(file.name);
}

/** Redimensiona la imagen a escala proporcional y la convierte a blanco/negro. */
function imageBitmap() {
  const maxSize = LABEL_DOTS * Number(elements.imageScale.value) / 100;
  const scale = Math.min(maxSize / selectedImage.naturalWidth, maxSize / selectedImage.naturalHeight);
  const width = Math.max(1, Math.round(selectedImage.naturalWidth * scale));
  const height = Math.max(1, Math.round(selectedImage.naturalHeight * scale));
  const bitmap = document.createElement("canvas");
  bitmap.width = width;
  bitmap.height = height;
  const context = bitmap.getContext("2d", { willReadFrequently: true });

  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(selectedImage, 0, 0, width, height);

  const imageData = context.getImageData(0, 0, width, height);
  for (let offset = 0; offset < imageData.data.length; offset += 4) {
    const luminance = .299 * imageData.data[offset] +
      .587 * imageData.data[offset + 1] +
      .114 * imageData.data[offset + 2];
    const value = luminance < 128 ? 0 : 255;
    imageData.data[offset] = value;
    imageData.data[offset + 1] = value;
    imageData.data[offset + 2] = value;
    imageData.data[offset + 3] = 255;
  }
  context.putImageData(imageData, 0, 0);

  return { bitmap, width, height, imageData };
}

/** Centra en el lienzo la imagen ya escalada y convertida a monocromo. */
function drawImagePreview(image) {
  clearCanvas();
  const x = Math.floor((LABEL_DOTS - image.width) / 2);
  const y = Math.floor((LABEL_DOTS - image.height) / 2);
  canvasContext.drawImage(image.bitmap, x, y);
}

/** Mantiene una descripción textual equivalente a la vista previa del canvas. */
function updatePreviewDescription(mode, layout) {
  const quantity = `Cantidad: ${labelQuantity()}.`;
  const colorMode = elements.invertColors.checked ? "Colores invertidos." : "Colores normales.";
  if (mode === "text") {
    const position = elements.centerText.checked
      ? `autoajustado y centrado a ${layout.fontSize} puntos`
      : `${layout.fontSize} puntos, ubicación ${ANCHOR_LABELS[layout.anchor]}`;
    const content = elements.labelText.value || "sin texto";
    const description = `Etiqueta de 100 por 100 milímetros, fuente ${elements.fontChoice.value}, texto ${position}. ${quantity} ${colorMode} Contenido: ${content}`;
    elements.previewDescription.textContent = description;
    return;
  }

  const description = selectedImage
    ? `Etiqueta de 100 por 100 milímetros con imagen: ${elements.imageDescription.value.trim() || selectedImageName}. ${quantity} ${colorMode}`
    : "Etiqueta de 100 por 100 milímetros, todavía no se ha seleccionado una imagen.";
  elements.previewDescription.textContent = description;
}

/** Descarga la tipografía elegida y evita dibujar con un sustituto del sistema. */
async function loadSelectedFont() {
  const version = ++fontLoadVersion;
  const family = elements.fontChoice.value;
  if (!FONT_FAMILIES.has(family)) {
    showOutputError("La tipografía seleccionada no está disponible.");
    return;
  }

  markOutputUnavailable("Cargando tipografía…");
  elements.outputError.hidden = true;
  try {
    const faces = await document.fonts.load(`16px "${family}"`, "Etiqueta");
    if (version !== fontLoadVersion) return;
    if (!faces.length) throw new Error("No se encontró el archivo de la tipografía.");
    loadedFontFamily = family;
    updateDesign();
  } catch {
    if (version !== fontLoadVersion) return;
    showOutputError(`No se pudo cargar ${family}. Revisa la carpeta fonts/.`);
  }
}

/** Sincroniza controles, vista previa accesible y código para el modo activo. */
function updateDesign() {
  const version = ++designVersion;
  const mode = currentMode();
  elements.textSettings.hidden = mode !== "text";
  elements.imageSettings.hidden = mode !== "image";
  elements.modeSummary.textContent = mode === "image"
    ? "Modo: imagen"
    : `Modo: texto ${elements.centerText.checked ? "autoajustado" : "manual"}`;
  elements.imageScaleValue.value = `${elements.imageScale.value} %`;
  elements.imageScaleValue.textContent = `${elements.imageScale.value} %`;
  elements.imageScale.setAttribute("aria-valuetext", `${elements.imageScale.value} por ciento del tamaño máximo`);
  elements.manualTextSettings.hidden = elements.centerText.checked;
  elements.textFontSizeValue.value = `${elements.textFontSize.value} puntos`;
  elements.textFontSizeValue.textContent = `${elements.textFontSize.value} puntos`;
  elements.textFontSize.setAttribute("aria-valuetext", `${elements.textFontSize.value} puntos`);
  elements.outputError.hidden = true;
  elements.imageError.hidden = true;
  markOutputUnavailable();

  if (mode === "text") {
    if (loadedFontFamily !== elements.fontChoice.value) {
      clearCanvas();
      elements.outputSummary.textContent = "Cargando tipografía…";
      elements.previewDescription.textContent = `Cargando tipografía ${elements.fontChoice.value}.`;
      return;
    }

    const lines = textLines();
    const layout = textLayout(lines);
    const valid = lines.length <= MAX_TEXT_LINES && layout.fits;
    elements.labelText.setAttribute("aria-invalid", String(!valid));
    elements.textError.hidden = valid;
    elements.textError.textContent = valid
      ? ""
      : lines.length > MAX_TEXT_LINES
        ? `El texto supera el máximo de ${MAX_TEXT_LINES} líneas.`
        : "El texto no cabe en la etiqueta con este tamaño y ubicación. Reduce el tamaño o el contenido.";
    drawTextPreview(valid ? lines : [], layout);
    updatePreviewDescription(mode, layout);
    if (valid) void generateZpl(printableCanvasPixels(), version);
    else elements.outputSummary.textContent = "Corrige el texto para generar el ZPL.";
    return;
  }

  if (!selectedImage) {
    clearCanvas();
    updatePreviewDescription(mode);
    elements.outputSummary.textContent = "Selecciona una imagen para generar el ZPL.";
    return;
  }

  let image;
  try {
    image = imageBitmap();
  } catch (error) {
    clearCanvas();
    const message = error instanceof DOMException && error.name === "SecurityError"
      ? "El navegador no permite convertir esta imagen. Guarda una copia local sin recursos externos y vuelve a intentarlo."
      : "No se pudo convertir la imagen a blanco y negro.";
    showImageError(message);
    elements.outputSummary.textContent = "No se pudo procesar la imagen.";
    return;
  }
  drawImagePreview(image);
  updatePreviewDescription(mode);
  void generateZpl(printableCanvasPixels(), version);
}

/** Comprueba los límites del diseño y enfoca el control que requiere atención. */
function validateForExport() {
  if (currentMode() === "text") {
    const lines = textLines();
    const layout = textLayout(lines);
    if (lines.length > MAX_TEXT_LINES || !layout.fits || loadedFontFamily !== elements.fontChoice.value) {
      elements.labelText.focus();
      announce(elements.textError.textContent);
      return false;
    }
    return true;
  }

  if (!selectedImage) {
    elements.imageFile.focus();
    announce("Selecciona una imagen antes de exportar.");
    return false;
  }

  elements.imageDescription.setCustomValidity(
    elements.imageDescription.value.trim() ? "" : "Escribe una descripción accesible para la imagen."
  );
  if (!elements.imageDescription.reportValidity()) {
    elements.imageDescription.focus();
    return false;
  }
  return true;
}

/** Copia el ZPL; si el portapapeles no está disponible, selecciona el código. */
async function copyZpl() {
  if (!validateForExport()) return;

  try {
    await navigator.clipboard.writeText(elements.output.value);
    announce("Código ZPL copiado al portapapeles.");
  } catch {
    elements.output.focus();
    elements.output.select();
    announce("No se pudo copiar automáticamente. El código está seleccionado para copiarlo manualmente.");
  }
}

/** Descarga el ZPL generado y libera la URL temporal del archivo. */
function downloadZpl() {
  if (!validateForExport()) return;

  const file = new Blob([elements.output.value], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `etiqueta-${currentMode()}.zpl`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce(`Archivo etiqueta-${currentMode()}.zpl descargado.`);
}

/** Muestra un error de imagen y lo anuncia a tecnologías de asistencia. */
function showImageError(message) {
  elements.imageError.textContent = message;
  elements.imageError.hidden = false;
  announce(message);
}

/** Valida y decodifica una imagen; descarta resultados de selecciones antiguas. */
async function loadImage(file) {
  const loadVersion = ++imageLoadVersion;
  selectedImage = null;
  selectedImageName = "";
  elements.imageDescription.value = "";
  elements.imageDescription.disabled = true;
  elements.imageDescription.required = false;
  elements.removeImageButton.disabled = true;
  updateDesign();

  if (!isImageFile(file)) {
    elements.imageFile.value = "";
    showImageError("Selecciona un archivo de imagen compatible con el navegador, como PNG, JPG, SVG o BMP.");
    return;
  }
  if (file.size > IMAGE_SIZE_LIMIT) {
    elements.imageFile.value = "";
    showImageError("La imagen supera el límite de 10 MB.");
    return;
  }

  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  try {
    image.src = objectUrl;
    await image.decode();
    if (loadVersion !== imageLoadVersion) return;

    selectedImage = image;
    selectedImageName = file.name;
    elements.imageDescription.disabled = false;
    elements.imageDescription.required = true;
    elements.removeImageButton.disabled = false;
    updateDesign();
    announce(`Imagen ${file.name} cargada. Escribe una descripción accesible antes de exportar.`);
  } catch {
    if (loadVersion === imageLoadVersion) {
      elements.imageFile.value = "";
      showImageError("No se pudo abrir o convertir la imagen. Comprueba que el formato sea compatible con este navegador.");
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Descarta la imagen cargada y vuelve al lienzo vacío del modo imagen. */
function removeImage() {
  imageLoadVersion++;
  selectedImage = null;
  selectedImageName = "";
  elements.imageFile.value = "";
  elements.imageDescription.value = "";
  elements.imageDescription.disabled = true;
  elements.imageDescription.required = false;
  elements.removeImageButton.disabled = true;
  elements.imageError.hidden = true;
  updateDesign();
  announce("Imagen quitada.");
}

elements.textMode.addEventListener("change", updateDesign);
elements.imageMode.addEventListener("change", updateDesign);
elements.fontChoice.addEventListener("change", loadSelectedFont);
elements.labelText.addEventListener("input", updateDesign);
elements.centerText.addEventListener("change", updateDesign);
elements.textFontSize.addEventListener("input", updateDesign);
elements.textAnchor.addEventListener("change", updateDesign);
elements.quantity.addEventListener("input", updateDesign);
elements.quantity.addEventListener("change", () => {
  elements.quantity.value = String(labelQuantity());
  updateDesign();
});
elements.invertColors.addEventListener("change", updateDesign);
elements.imageDescription.addEventListener("input", () => {
  elements.imageDescription.setCustomValidity("");
  updateDesign();
});
elements.imageScale.addEventListener("input", updateDesign);
elements.imageFile.addEventListener("change", event => {
  const [file] = event.target.files;
  if (file) loadImage(file);
});
elements.removeImageButton.addEventListener("click", removeImage);
elements.copyButton.addEventListener("click", copyZpl);
elements.downloadButton.addEventListener("click", downloadZpl);

void loadSelectedFont();
