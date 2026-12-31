export function platneJmeno(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 60 &&
    !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}@]|:\/\/|www\.|[\p{L}\p{N}-]+\.[\p{L}]{2,}/iu.test(value);
}
