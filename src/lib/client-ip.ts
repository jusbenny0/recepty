/**
 * IP adresa klienta za proxy, stejně pro Better Auth (limit přihlášení) i pro limit „zapomenuté heslo“.
 *
 * Produkce: recepty.bmq.cz jde přes Cloudflare Tunnel (cloudflared na Hermesovi). Cloudflare nastavuje
 * `CF-Connecting-IP` sám a hodnotu od klienta přepíše, kdežto do `X-Forwarded-For` jen přidává na konec,
 * takže první hodnotu si klient může podvrhnout. Proto nejdřív `cf-connecting-ip`.
 * `x-forwarded-for` je jen záloha pro přímý přístup bez Cloudflare (LAN, testy) a bere se jen
 * s jedinou hodnotou, stejně jako v Better Auth bez `trustedProxies`.
 */
import { isIP } from "node:net";

/** Pořadí hlaviček (předává se i do Better Auth `advanced.ipAddress.ipAddressHeaders`). */
export const CLIENT_IP_HEADERS = ["cf-connecting-ip", "x-forwarded-for"];

/** IP klienta, nebo null, když žádná hlavička nenese jedinou platnou adresu. */
export function clientIpFromHeaders(headers: Headers): string | null {
  for (const name of CLIENT_IP_HEADERS) {
    const values = (headers.get(name) ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    if (values.length === 1 && isIP(values[0])) return values[0];
  }
  return null;
}

/** Klíč pro limity: IPv4 celá, IPv6 jen síť /64, protože jedno připojení má celý její rozsah. */
export function sitKlienta(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const zkracena = new URL(`http://[${ip.split("%")[0]}]`).hostname.slice(1, -1);
  if (zkracena.startsWith("::ffff:")) return zkracena; // IPv4 zapsaná jako IPv6
  const [zacatek, konec] = zkracena.split("::");
  const casti = zacatek ? zacatek.split(":") : [];
  if (konec !== undefined) {
    const zbytek = konec ? konec.split(":") : [];
    casti.push(...Array(8 - casti.length - zbytek.length).fill("0"), ...zbytek);
  }
  return casti.slice(0, 4).join(":") + "::/64";
}
