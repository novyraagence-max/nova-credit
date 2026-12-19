/** Réduit une photo (max 1600 px, JPEG ~0,8) pour économiser l'espace de stockage. */
export async function compresserPhoto(fichier: File, max = 1600, qualite = 0.8): Promise<Blob> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = ko;
      i.src = url;
    });
    const echelle = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const l = Math.round(img.naturalWidth * echelle);
    const h = Math.round(img.naturalHeight * echelle);
    const canvas = document.createElement("canvas");
    canvas.width = l;
    canvas.height = h;
    canvas.getContext("2d")!.drawImage(img, 0, 0, l, h);
    return await new Promise<Blob>((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible"))), "image/jpeg", qualite));
  } catch {
    return fichier; // format non lisible par le navigateur : on envoie tel quel
  } finally {
    URL.revokeObjectURL(url);
  }
}
