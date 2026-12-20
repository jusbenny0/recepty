/**
 * „Začít vařit“ v detailu na webu (jako „Vařím“ v appce, `app/src/app/recept/[id].tsx` `varim`):
 * zapíše vaření (POST decision cook) a teprve pak se otevře režim vaření.
 * Když už je vaření dnes zapsané (`todayDecisionId`), nic se nezapisuje a jen se otevře postup.
 * Ochrana proti dvojímu zápisu: tady (souběžné klepnutí čeká na týž požadavek)
 * a na serveru (`recordDecision`: jeden záznam „cook“ na recept, účet a den v Praze).
 */

export type StartCookingResult =
  | { kind: "opened" } // už zapsáno dnes, jen otevřít
  | { kind: "written"; decisionId: number; created: boolean }
  | { kind: "error"; message: string };

export const START_COOKING_ERROR = "Nepodařilo se uložit. Zkuste to znovu.";

/** Text potvrzení po zápisu (znění z appky). */
export function cookWrittenText(title: string): string {
  return `Zapsáno, že dnes vaříte: ${title}.`;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Vrátí funkci `start(todayDecisionId)`. Souběžná volání (dvojí klepnutí, obě tlačítka)
 * sdílejí jeden rozběhnutý požadavek, takže odejde nejvýš jeden POST.
 */
export function createCookStarter(recipeId: number, fetchFn: FetchLike = fetch) {
  let inFlight: Promise<StartCookingResult> | null = null;

  const write = async (): Promise<StartCookingResult> => {
    try {
      const res = await fetchFn(`/api/recipes/${recipeId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "cook" }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        return { kind: "error", message: (body && typeof body.error === "string" && body.error) || START_COOKING_ERROR };
      }
      const body = (await res.json()) as { id: number; created?: boolean };
      return { kind: "written", decisionId: body.id, created: body.created !== false };
    } catch {
      return { kind: "error", message: START_COOKING_ERROR };
    }
  };

  return (todayDecisionId: number | null): Promise<StartCookingResult> => {
    if (todayDecisionId) return Promise.resolve({ kind: "opened" });
    if (!inFlight) inFlight = write().finally(() => { inFlight = null; });
    return inFlight;
  };
}
