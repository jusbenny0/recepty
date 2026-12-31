// Řídicí a neviditelné znaky (kromě spojovače v emoji), adresy a odkazy.
const NEBEZPECNE = /[\p{Cc}\p{Zl}\p{Zp}@]|(?!\u200D)\p{Cf}|:\/\/|www\.|[\p{L}\p{N}-]+\.[\p{L}]{2,}/iu;

/** Text od uživatele, který smí do e-mailu pro někoho cizího. */
export const bezAdres = (value: string) => !NEBEZPECNE.test(value);

export function platneJmeno(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 60 && bezAdres(value);
}
