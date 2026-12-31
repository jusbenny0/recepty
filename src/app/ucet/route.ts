// Relativní Location zachová parametry a prohlížeč přenese i původní fragment.
export function GET(request: Request) {
  return new Response(null, {
    status: 307,
    headers: { Location: "/nastaveni" + new URL(request.url).search, "Cache-Control": "no-store" },
  });
}
