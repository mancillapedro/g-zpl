"use strict";

(function exposeZplCodec(global) {
  /** Calcula el CRC-16 que Zebra requiere al final del contenido Z64. */
  function crc16(value) {
    let crc = 0;
    for (let index = 0; index < value.length; index++) {
      crc ^= value.charCodeAt(index) << 8;
      for (let bit = 0; bit < 8; bit++) {
        crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      }
      crc &= 0xffff;
    }
    return crc.toString(16).padStart(4, "0");
  }

  /** Empaqueta los píxeles monocromos en filas de bytes para el comando ^GF. */
  function packBitmap(imageData, width, height) {
    const bytesPerRow = Math.ceil(width / 8);
    const bytes = new Uint8Array(bytesPerRow * height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pixelOffset = (y * width + x) * 4;
        const luminance = .299 * imageData.data[pixelOffset] +
          .587 * imageData.data[pixelOffset + 1] +
          .114 * imageData.data[pixelOffset + 2];
        if (luminance < 128) {
          bytes[y * bytesPerRow + Math.floor(x / 8)] |= 0x80 >> (x % 8);
        }
      }
    }

    return { bytes, bytesPerRow };
  }

  /** Comprime los bytes con zlib/deflate y los envuelve en el formato Z64. */
  async function compressZ64(bytes) {
    if (typeof global.CompressionStream !== "function") {
      throw new Error("Este navegador no tiene compresión Z64. Actualiza el navegador para exportar.");
    }

    const stream = new global.CompressionStream("deflate");
    const compressed = new Uint8Array(await new global.Response(
      new global.Blob([bytes]).stream().pipeThrough(stream)
    ).arrayBuffer());
    const base64 = bytesToBase64(compressed);
    return {
      payload: `:Z64:${base64}:${crc16(base64)}`,
      compressedBytes: compressed.length
    };
  }

  /** Codifica por bloques para no exceder el límite de argumentos de fromCharCode. */
  function bytesToBase64(bytes) {
    const chunks = [];
    const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
    }
    return global.btoa(chunks.join(""));
  }

  /**
   * Crea una etiqueta ZPL con píxeles RGBA y devuelve métricas de compresión.
   * El llamador fija el lienzo y la impresora en 800 × 800 dots.
   */
  async function bitmapToZpl(imageData, { width, height, quantity }) {
    if (!Number.isInteger(width) || !Number.isInteger(height) ||
        imageData.data.length < width * height * 4) {
      throw new TypeError("El mapa de bits no coincide con sus dimensiones.");
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
      throw new RangeError("La cantidad debe estar entre 1 y 9999.");
    }

    const { bytes, bytesPerRow } = packBitmap(imageData, width, height);
    const { payload, compressedBytes } = await compressZ64(bytes);
    const zpl = [
      "^XA",
      "^CI28",
      `^PW${width}`,
      `^LL${height}`,
      `^FO0,0^GFA,${bytes.length},${bytes.length},${bytesPerRow},${payload}^FS`,
      `^PQ${quantity}`,
      "^XZ"
    ].join("\n");

    return { zpl, rawBytes: bytes.length, compressedBytes };
  }

  global.ZplCodec = Object.freeze({ bitmapToZpl });
})(globalThis);
