import { LABEL_DOTS, TEXT_MARGIN } from "./constants.js";

export function textLines(value) {
  return value.replace(/\r\n?/g, "\n").split("\n");
}

export function canvasFont(size, family) {
  return `${size}px "${family}"`;
}

/** Calcula el tamaño y las coordenadas del bloque de texto. */
export function textLayout(lines, {
  context,
  fontFamily,
  manualSize,
  automatic,
  manualAnchor
}) {
  const availableSize = LABEL_DOTS - TEXT_MARGIN * 2;
  const anchor = automatic ? "middle-center" : manualAnchor;
  let fontSize = manualSize;

  if (automatic) {
    let low = 1;
    let high = availableSize;
    while (low < high) {
      const candidate = Math.ceil((low + high) / 2);
      context.font = canvasFont(candidate, fontFamily);
      const textFits = lines.every(line => context.measureText(line).width <= availableSize);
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
    context.font = canvasFont(fontSize, fontFamily);
    return context.measureText(line).width;
  }));
  const fits = maxLineWidth <= availableSize && totalHeight <= availableSize;
  const alignment = horizontal === "center" ? "C" : horizontal === "right" ? "R" : "L";

  return { fontSize, lineHeight, firstY, horizontal, alignment, fits, anchor };
}

export function drawTextPreview(lines, layout, { context, fontFamily }) {
  context.fillStyle = "#fff";
  context.fillRect(0, 0, LABEL_DOTS, LABEL_DOTS);
  const { fontSize, lineHeight, firstY, horizontal } = layout;
  context.fillStyle = "#111";
  context.font = canvasFont(fontSize, fontFamily);
  context.textBaseline = "middle";
  context.textAlign = horizontal;
  lines.forEach((line, index) => {
    const x = horizontal === "left"
      ? TEXT_MARGIN
      : horizontal === "right"
        ? LABEL_DOTS - TEXT_MARGIN
        : LABEL_DOTS / 2;
    const y = firstY + lineHeight * index + lineHeight / 2;
    context.fillText(line, x, y);
  });
  context.textAlign = "left";
}
