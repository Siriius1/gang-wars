// Imagens prontas para desenhar. Uma <img> carregada ainda está comprimida: o
// navegador só a abre na primeira vez que ela é desenhada, no meio do quadro,
// e cada prédio custava uns 15 ms bem na hora em que a câmera chegava nele.
// O ImageBitmap é aberto fora da linha da tela e já vem em pixels.

const loads = new Map<string, Promise<ImageBitmap | null>>();
const ready = new Map<string, ImageBitmap>();

/** Carrega e abre a imagem, uma vez só. null se ela falhar. */
export function loadBitmap(url: string): Promise<ImageBitmap | null> {
  let load = loads.get(url);
  if (!load) {
    load = fetch(url)
      .then((r) => r.blob())
      .then((blob) => createImageBitmap(blob))
      .then((bitmap) => {
        ready.set(url, bitmap);
        return bitmap;
      })
      .catch(() => null);
    loads.set(url, load);
  }
  return load;
}

/** A imagem, se já dá para desenhar; senão null, e ela começa a carregar. */
export function bitmapNow(url: string): ImageBitmap | null {
  const bitmap = ready.get(url);
  if (!bitmap) void loadBitmap(url);
  return bitmap ?? null;
}
