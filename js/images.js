import { IMAGE_EXTENSION_PATTERN, LABEL_DOTS } from "./constants.js";

export function isImageFile(file) {
  return file.type.startsWith("image/") || IMAGE_EXTENSION_PATTERN.test(file.name);
}

/** Decodifica el archivo y libera su URL temporal aunque falle la carga. */
export async function decodeImageFile(file) {
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  try {
    image.src = objectUrl;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Redimensiona la imagen proporcionalmente y la convierte a blanco y negro. */
export function createMonochromeImage(selectedImage, scalePercent) {
  const maxSize = LABEL_DOTS * Number(scalePercent) / 100;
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

export function drawImagePreview(image, context) {
  context.fillStyle = "#fff";
  context.fillRect(0, 0, LABEL_DOTS, LABEL_DOTS);
  const x = Math.floor((LABEL_DOTS - image.width) / 2);
  const y = Math.floor((LABEL_DOTS - image.height) / 2);
  context.drawImage(image.bitmap, x, y);
}
