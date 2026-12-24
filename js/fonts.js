const FONT_MANIFEST_URL = new URL("../fonts/fonts.json", import.meta.url);
const loadedFonts = new Map();

/** Carga el inventario generado para la carpeta fonts/ y llena el selector. */
export async function populateFontOptions(select) {
  const response = await fetch(FONT_MANIFEST_URL);
  if (!response.ok) throw new Error("No se pudo leer el listado de tipografías.");

  const fonts = await response.json();
  if (!Array.isArray(fonts)) throw new Error("El listado de tipografías no es válido.");

  const availableFonts = fonts.filter(font =>
    font && typeof font.family === "string" && typeof font.file === "string" &&
    font.file.startsWith("fonts/") && /\.(ttf|otf|woff2?)$/i.test(font.file)
  );
  if (!availableFonts.length) throw new Error("No hay tipografías compatibles en la carpeta fonts/.");

  select.replaceChildren(...availableFonts.map((font, index) => {
    const option = document.createElement("option");
    option.value = font.family;
    option.textContent = font.family;
    if (index === 0) option.selected = true;
    return option;
  }));

  return new Map(availableFonts.map(font => [font.family, font]));
}

/** Descarga y registra una fuente local una sola vez. */
export function loadFont(font) {
  if (!loadedFonts.has(font.family)) {
    const url = new URL(`../${font.file}`, import.meta.url);
    const face = new FontFace(font.family, `url("${url.href}")`);
    const loading = face.load().then(loadedFace => {
      document.fonts.add(loadedFace);
      return loadedFace;
    }).catch(error => {
      loadedFonts.delete(font.family);
      throw error;
    });
    loadedFonts.set(font.family, loading);
  }
  return loadedFonts.get(font.family);
}
