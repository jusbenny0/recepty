/**
 * QR kód sdílecí adresy jako SVG text (pro tisk; plán 3.8, 6.13).
 * Když generování selže, vrací null a tisk má jen adresu textem.
 */
import QRCode from "qrcode";

export async function qrSvg(text: string): Promise<string | null> {
  try {
    return await QRCode.toString(text, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
  } catch (err) {
    console.error("[qr] QR kód se nepodařilo vytvořit:", err);
    return null;
  }
}
