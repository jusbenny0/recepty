/**
 * Úprava fotky v prohlížeči před nahráním (zpětná vazba z iPhonu/iPadu 21. 12.: „nejde nahrát fotka z galerie“).
 * Fotky z galerie iOS bývají HEIC, které server (sharp bez dekodéru HEVC) neumí přečíst, a fotky z novějších
 * telefonů mívají přes 10 MB. Prohlížeč je umí zobrazit, takže je tady převedeme na JPEG a zmenšíme na nejvýš
 * 2400 px (server je stejně zmenší na 1600 px). Když převod selže, pošle se původní soubor a rozhodne server.
 */
const MAX_STRANA = 2400;
const KVALITA = 0.88;

function nactiObrazek(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("obrázek nejde načíst"));
    };
    img.src = url;
  });
}

export async function pripravitFotku(file: File): Promise<File> {
  try {
    // orientace z EXIF: prohlížeče ji při kreslení <img> do canvasu použijí samy (image-orientation: from-image)
    const img = await nactiObrazek(file);
    const sirka = img.naturalWidth;
    const vyska = img.naturalHeight;
    if (!sirka || !vyska) return file;
    const meritko = Math.min(1, MAX_STRANA / Math.max(sirka, vyska));
    const malyJpeg = meritko === 1 && file.type === "image/jpeg" && file.size <= 4 * 1024 * 1024;
    if (malyJpeg) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sirka * meritko);
    canvas.height = Math.round(vyska * meritko);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; // průhledné PNG ať nemá v JPEG černé pozadí
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", KVALITA));
    if (!blob) return file;
    const jmeno = (file.name || "fotka").replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], jmeno, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

/** Chybová věta z odpovědi serveru, i když odpověď není JSON (např. 413 z proxy). */
export async function chybaZOdpovedi(res: Response, vychozi: string): Promise<string> {
  const data = (await res.json().catch(() => null)) as { error?: string } | null;
  if (data?.error) return data.error;
  if (res.status === 413) return "Fotka je příliš velká. Zkuste prosím jinou.";
  return vychozi;
}
