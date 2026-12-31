/** Odhlášení z webu (lišta, Nastavení): zruší relaci a tvrdým přechodem vyčistí stav klienta i RSC. */
export async function odhlasit(): Promise<void> {
  const response = await fetch("/api/auth/sign-out", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!response.ok) {
    throw new Error(`Odhlášení selhalo (${response.status})`);
  }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}
