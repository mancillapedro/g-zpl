import {
  ANCHOR_LABELS,
  IMAGE_SIZE_LIMIT,
  LABEL_DOTS,
  MAX_TEXT_LINES
} from "./constants.js";
import { elements, canvasContext } from "./dom.js";
import { populateFontOptions, loadFont } from "./fonts.js";
import {
  createMonochromeImage,
  decodeImageFile,
  drawImagePreview,
  isImageFile
} from "./images.js";
import { drawTextPreview, textLayout, textLines } from "./text.js";
import { bitmapToZpl } from "../zpl.js";

let selectedImage = null;
let selectedImageName = "";
let imageLoadVersion = 0;
let designVersion = 0;
let fontLoadVersion = 0;
let loadedFontFamily = "";
let availableFonts = new Map();

function currentMode() {
  return elements.imageMode.checked ? "image" : "text";
}

function announce(message) {
  elements.status.textContent = message;
}

function labelQuantity() {
  const parsed = Number.parseInt(elements.quantity.value, 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(9999, Math.max(1, parsed));
}

function markOutputUnavailable(message = "") {
  elements.output.value = "";
  elements.output.removeAttribute("aria-busy");
  elements.outputSummary.textContent = message;
  elements.copyButton.disabled = true;
  elements.downloadButton.disabled = true;
}

function showOutputError(message) {
  elements.outputError.textContent = message;
  elements.outputError.hidden = false;
  elements.outputSummary.textContent = "No se pudo generar el archivo.";
  elements.output.removeAttribute("aria-busy");
  elements.copyButton.disabled = true;
  elements.downloadButton.disabled = true;
  announce(message);
}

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

async function generateZpl(imageData, version) {
  elements.output.setAttribute("aria-busy", "true");
  elements.outputSummary.textContent = "Comprimiendo mapa de bits…";
  try {
    const result = await bitmapToZpl(imageData, {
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

function formatByteCount(bytes) {
  return bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
}

function clearCanvas() {
  canvasContext.fillStyle = "#fff";
  canvasContext.fillRect(0, 0, LABEL_DOTS, LABEL_DOTS);
}

function updatePreviewDescription(mode, layout) {
  const quantity = `Cantidad: ${labelQuantity()}.`;
  const colorMode = elements.invertColors.checked ? "Colores invertidos." : "Colores normales.";
  if (mode === "text") {
    const position = elements.centerText.checked
      ? `autoajustado y centrado a ${layout.fontSize} puntos`
      : `${layout.fontSize} puntos, ubicación ${ANCHOR_LABELS[layout.anchor]}`;
    const content = elements.labelText.value || "sin texto";
    elements.previewDescription.textContent =
      `Etiqueta de 100 por 100 milímetros, fuente ${elements.fontChoice.value}, texto ${position}. ${quantity} ${colorMode} Contenido: ${content}`;
    return;
  }

  elements.previewDescription.textContent = selectedImage
    ? `Etiqueta de 100 por 100 milímetros con imagen: ${elements.imageDescription.value.trim() || selectedImageName}. ${quantity} ${colorMode}`
    : "Etiqueta de 100 por 100 milímetros, todavía no se ha seleccionado una imagen.";
}

function getTextLayout(lines) {
  return textLayout(lines, {
    context: canvasContext,
    fontFamily: elements.fontChoice.value,
    manualSize: Number(elements.textFontSize.value),
    automatic: elements.centerText.checked,
    manualAnchor: elements.textAnchor.value
  });
}

async function loadSelectedFont() {
  const version = ++fontLoadVersion;
  const family = elements.fontChoice.value;
  const font = availableFonts.get(family);
  if (!font) {
    showOutputError("La tipografía seleccionada no está disponible.");
    return;
  }

  markOutputUnavailable("Cargando tipografía…");
  elements.outputError.hidden = true;
  try {
    await loadFont(font);
    if (version !== fontLoadVersion) return;
    loadedFontFamily = family;
    updateDesign();
  } catch {
    if (version !== fontLoadVersion) return;
    showOutputError(`No se pudo cargar ${family}. Revisa la carpeta fonts/.`);
  }
}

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

    const lines = textLines(elements.labelText.value);
    const layout = getTextLayout(lines);
    const valid = lines.length <= MAX_TEXT_LINES && layout.fits;
    elements.labelText.setAttribute("aria-invalid", String(!valid));
    elements.textError.hidden = valid;
    elements.textError.textContent = valid
      ? ""
      : lines.length > MAX_TEXT_LINES
        ? `El texto supera el máximo de ${MAX_TEXT_LINES} líneas.`
        : "El texto no cabe en la etiqueta con este tamaño y ubicación. Reduce el tamaño o el contenido.";
    drawTextPreview(valid ? lines : [], layout, {
      context: canvasContext,
      fontFamily: elements.fontChoice.value
    });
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
    image = createMonochromeImage(selectedImage, elements.imageScale.value);
  } catch (error) {
    clearCanvas();
    const message = error instanceof DOMException && error.name === "SecurityError"
      ? "El navegador no permite convertir esta imagen. Guarda una copia local sin recursos externos y vuelve a intentarlo."
      : "No se pudo convertir la imagen a blanco y negro.";
    showImageError(message);
    elements.outputSummary.textContent = "No se pudo procesar la imagen.";
    return;
  }
  drawImagePreview(image, canvasContext);
  updatePreviewDescription(mode);
  void generateZpl(printableCanvasPixels(), version);
}

function validateForExport() {
  if (currentMode() === "text") {
    const lines = textLines(elements.labelText.value);
    const layout = getTextLayout(lines);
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

function showImageError(message) {
  elements.imageError.textContent = message;
  elements.imageError.hidden = false;
  announce(message);
}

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

  try {
    const image = await decodeImageFile(file);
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
  }
}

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

function bindEvents() {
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
    if (file) void loadImage(file);
  });
  elements.removeImageButton.addEventListener("click", removeImage);
  elements.copyButton.addEventListener("click", copyZpl);
  elements.downloadButton.addEventListener("click", downloadZpl);
}

async function initialize() {
  bindEvents();
  try {
    availableFonts = await populateFontOptions(elements.fontChoice);
    await loadSelectedFont();
  } catch (error) {
    elements.fontChoice.replaceChildren(new Option("No hay fuentes disponibles", ""));
    elements.fontChoice.disabled = true;
    showOutputError(error instanceof Error ? error.message : "No se pudieron cargar las tipografías.");
  }
}

void initialize();
