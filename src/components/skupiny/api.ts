/** Volání API skupin a pozvánek z prohlížeče (cookie relace). Chyby vždy česky, text ze serveru, nebo obecný. */
export type ApiVysledek<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; status: number };

export async function volejApi<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<ApiVysledek<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: json?.code,
        error: typeof json?.error === "string" && res.status < 500 ? json.error : "Něco se nepovedlo. Zkuste to prosím znovu.",
      };
    }
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, status: 0, error: "Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu." };
  }
}
