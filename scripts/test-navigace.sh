#!/usr/bin/env bash
# Volitelné testy bez databáze, v izolované kopii s vlastním Next dev.
# Vyžadují Node.js 22+ a Chromium (výchozí příkaz lze přepsat přes CHROMIUM_BIN).
#   bash scripts/test-navigace.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 22 || typeof WebSocket !== "function" ? 1 : 0)'; then
  echo "Test navigace vyžaduje Node.js 22+ s WebSocket." >&2
  exit 1
fi
export CHROMIUM_BIN="${CHROMIUM_BIN:-chromium}"
if ! chromium_path="$(command -v "$CHROMIUM_BIN")"; then
  echo "Chromium nenalezeno: $CHROMIUM_BIN" >&2
  exit 1
fi
CHROMIUM_BIN="$(realpath -- "$chromium_path")"

repo="$PWD"
tmp="$(mktemp -d)"
server=""
browser_test=""
stop_group() {
  local pid="$1"
  [[ -n "$pid" ]] || return 0
  kill -TERM -- "-$pid" 2>/dev/null || true
  for ((i = 0; i < 50; i++)); do
    kill -0 -- "-$pid" 2>/dev/null || break
    sleep 0.1
  done
  kill -KILL -- "-$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
}
cleanup() {
  stop_group "$browser_test"
  stop_group "$server"
  rm -rf -- "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

mkdir "$tmp/app"
git ls-files -z -- src public package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs |
  tar --null --no-recursion -T - -cf - | tar -xf - -C "$tmp/app"
ln -s -- "$repo/node_modules" "$tmp/app/node_modules"
cd "$tmp/app"
# Strict Mode v next dev spouští efekty dvakrát a uložený filtr přehledu se přepíše dřív, než se obnoví
# (produkční build to nedělá).
sed -i 's/^const nextConfig: NextConfig = {$/&\n  reactStrictMode: false,/' next.config.ts
fixture="test-navigace-$$"
route="src/app/s/$fixture"
mkdir "$route"
cat > "$route/page.tsx" <<'PAGE'
"use client";

import { useState } from "react";
import { RecipeDetailView } from "@/components/recipe/RecipeDetailView";
import { SidebarDrawer } from "@/components/recipe/SidebarDrawer";

const recipe = {
  id: 123,
  title: "Brambory",
  description: null,
  instructions: [1, 2, 3].map((n) => n + ". " + "Zamíchejte brambory a přidejte trochu soli. ".repeat(30)).join("\n\n"),
  photo_key: "",
  photo_placeholder: true,
  ingredients: [],
  tags: [],
  servings: 4,
  is_favorite: false,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};

export default function Page() {
  const [drawer, setDrawer] = useState(false);
  return <>
    <button onClick={() => setDrawer(true)}>Otevřít obsah</button>
    <SidebarDrawer open={drawer} onClose={() => setDrawer(false)} recipes={[{ ...recipe, visibility: "private" }]} />
    <RecipeDetailView recipe={recipe} user={{ name: "Test" }} notes={[]} initialVariations={[]} initialVariationId={null} todayDecisionId={1} keepAwake={false} canEdit={false} />
  </>;
}
PAGE
mkdir "$route/prehled"
cat > "$route/prehled/page.tsx" <<'PAGE'
"use client";

import { RecipeGrid } from "@/components/recipe/RecipeGrid";

const recipes = ["Oběd", "vanoce"].map((tag, i) => (
  { id: i + 1, title: "Recept " + tag, description: null, photo_key: "", photo_placeholder: true, tags: [tag] }
));

export default function Page() {
  return <RecipeGrid initialRecipes={recipes} />;
}
PAGE
cat > "$tmp/font.cjs" <<'FONT'
module.exports = {
  "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;500;600&display=swap":
    "/* latin */\n@font-face { font-family: 'Atkinson Hyperlegible Next'; font-style: normal; font-weight: 400 600; src: local('DejaVu Sans'); }",
};
FONT

export TEST_PORT="${TEST_PORT:-34957}" NEXT_DIST_DIR=".next" NEXT_TELEMETRY_DISABLED=1
export DATABASE_URL="postgresql://test@127.0.0.1:1/navigace_test"
export BETTER_AUTH_URL="http://127.0.0.1:$TEST_PORT"
export BETTER_AUTH_SECRET="navigace-test-local-secret-nonproduction"
export NEXT_FONT_GOOGLE_MOCKED_RESPONSES="$tmp/font.cjs"
url="$BETTER_AUTH_URL/s/$fixture"

setsid node node_modules/next/dist/bin/next dev --webpack -H 127.0.0.1 -p "$TEST_PORT" > "$tmp/next.log" 2>&1 &
server=$!
for ((i = 0; i < 30; i++)); do
  if ! kill -0 "$server" 2>/dev/null; then break; fi
  if curl --fail --silent --max-time 15 "$url" > /dev/null; then
    setsid timeout --foreground --kill-after=5s 90s node "$repo/scripts/test-navigace.mjs" "$url" "$tmp" &
    browser_test=$!
    wait "$browser_test"
    exit 0
  fi
  sleep 1
done
cat "$tmp/next.log" >&2
exit 1
