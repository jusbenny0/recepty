import { scaleAmount, scaleIngredients } from "../src/lib/ingredients";
import { POST as createRecipe, GET as getRecipes } from "../src/app/api/recipes/route";
import { PATCH as updateRecipe, DELETE as deleteRecipe } from "../src/app/api/recipes/[id]/route";
import { getExpectedPinToken, verifyPinCookie } from "../src/lib/auth-pin";
import sharp from "sharp";

async function runTests() {
  console.log("=== 1. TEST PŘEPOČTU PORCÍ (scaleAmount) ===");
  // F1 (19. 12. 2026): nahoru, desetinná čárka, půlky jako ½, rozsah s pomlčkou „–“.
  // Pozn.: skript importuje neexistující src/lib/auth-pin a celý nejde spustit; přepočet testuje test-ingredients.ts.
  const testCases = [
    { input: "1/2", factor: 2, expected: "1" },
    { input: "1/2", factor: 3, expected: "1½" },
    { input: "1,5", factor: 2, expected: "3" },
    { input: "3/4", factor: 1.5, expected: "1½" },
    { input: "500", factor: 2, expected: "1000" },
    { input: "8", factor: 1.5, expected: "12" },
    { input: "1-2", factor: 2, expected: "2–4" },
    { input: "dle chuti", factor: 2, expected: "dle chuti" },
  ];

  for (const tc of testCases) {
    const res = scaleAmount(tc.input, tc.factor);
    if (res !== tc.expected) {
      throw new Error(`scaleAmount(${tc.input}, ${tc.factor}) = ${res}, očekáváno: ${tc.expected}`);
    }
    console.log(`✓ scaleAmount("${tc.input}", ${tc.factor}) -> "${res}"`);
  }

  const ings = [
    { name: "hladká mouka", amount: "500", unit: "g" },
    { name: "vejce", amount: "2", unit: "ks" },
    { name: "mléko", amount: "1/2", unit: "l" },
    { name: "sůl", amount: "dle chuti", unit: "" },
  ];
  const scaled = scaleIngredients(ings, 8, 4); // factor 2
  console.log("✓ scaleIngredients (4 -> 8 porcí):", scaled);

  console.log("\n=== 2. TEST POST /api/recipes S TAGY, SERVINGS, IS_FAVORITE ===");
  // Generate a 100x100 test JPEG photo
  const testPhotoBuffer = await sharp({
    create: {
      width: 100,
      height: 100,
      channels: 3,
      background: { r: 74, g: 222, b: 128 },
    },
  })
    .jpeg()
    .toBuffer();

  const formData = new FormData();
  formData.append("title", "Testovací Svíčková");
  formData.append("description", "Vynikající recept na zkoušku F4");
  formData.append("instructions", "1. Maso prošpikujeme.\n2. Upečeme se zeleninou.\n3. Rozmixujeme omáčku.");
  formData.append("ingredients", "500 g hovězí svíčková\n2 ks mrkev\n250 ml smetana");
  formData.append("tags", JSON.stringify(["obed", "tradicni", "ceska-kuchyne"]));
  formData.append("servings", "6");
  formData.append("is_favorite", "true");
  formData.append(
    "photo",
    new Blob([testPhotoBuffer], { type: "image/jpeg" }),
    "test-svickova.jpg"
  );

  const postReq = new Request("http://localhost:3000/api/recipes", {
    method: "POST",
    body: formData,
  });

  const postRes = await createRecipe(postReq);
  const created = await postRes.json();
  if (postRes.status !== 201) {
    throw new Error(`POST failed: ${JSON.stringify(created)}`);
  }
  console.log("✓ Vytvořen recept ID:", created.id);
  console.log("  Tags:", created.tags);
  console.log("  Servings:", created.servings);
  console.log("  Is Favorite:", created.is_favorite);

  if (created.servings !== 6 || created.is_favorite !== true || !created.tags.includes("obed")) {
    throw new Error("POST neuložil správně pole F4!");
  }

  console.log("\n=== 3. TEST GET /api/recipes S FILTRY ===");
  // Full list
  const getReqAll = new Request("http://localhost:3000/api/recipes");
  const getResAll = await getRecipes(getReqAll);
  const listAll = await getResAll.json();
  console.log(`✓ GET /api/recipes: celkem ${listAll.length} receptů, první je favorite:`, listAll[0]?.is_favorite);

  // Filter by tag
  const getReqTag = new Request("http://localhost:3000/api/recipes?tag=obed");
  const getResTag = await getRecipes(getReqTag);
  const listTag = await getResTag.json();
  console.log(`✓ GET /api/recipes?tag=obed: nalezeno ${listTag.length} receptů`);
  if (listTag.length === 0) throw new Error("Filtr podle tagu nenašel recept!");

  // Filter by favorite
  const getReqFav = new Request("http://localhost:3000/api/recipes?favorite=true");
  const getResFav = await getRecipes(getReqFav);
  const listFav = await getResFav.json();
  console.log(`✓ GET /api/recipes?favorite=true: nalezeno ${listFav.length} receptů`);
  if (listFav.length === 0) throw new Error("Filtr podle favorite nenašel recept!");

  // Filter by search
  const getReqSearch = new Request("http://localhost:3000/api/recipes?q=tradicni");
  const getResSearch = await getRecipes(getReqSearch);
  const listSearch = await getResSearch.json();
  console.log(`✓ GET /api/recipes?q=tradicni: nalezeno ${listSearch.length} receptů`);
  if (listSearch.length === 0) throw new Error("Hledání v tagách nenašlo recept!");

  console.log("\n=== 4. TEST PATCH /api/recipes/[id] (FAVORITE TOGGLE & SERVINGS) ===");
  const paramsPromise = Promise.resolve({ id: String(created.id) });

  const patchReq = new Request(`http://localhost:3000/api/recipes/${created.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      is_favorite: false,
      servings: 8,
    }),
  });

  const patchRes = await updateRecipe(patchReq, { params: paramsPromise });
  const updated = await patchRes.json();
  console.log("✓ PATCH výsledek: is_favorite =", updated.is_favorite, ", servings =", updated.servings);
  if (updated.is_favorite !== false || updated.servings !== 8) {
    throw new Error("PATCH neaktualizoval is_favorite nebo servings!");
  }

  console.log("\n=== 5. TEST AUTH PIN & PROXY LOGIKY ===");
  const pin = "1234";
  process.env.APP_PIN = pin;
  const token = getExpectedPinToken(pin);
  if (!verifyPinCookie(token)) {
    throw new Error("verifyPinCookie selhalo pro validní token!");
  }
  if (verifyPinCookie("spatny-token")) {
    throw new Error("verifyPinCookie uznalo nevalidní token!");
  }
  delete process.env.APP_PIN;
  console.log("✓ PIN hashování a ověřování cookies funguje správně.");

  console.log("\n=== 6. CLEANUP TESTOVACÍCH DAT ===");
  const delReq = new Request(`http://localhost:3000/api/recipes/${created.id}`, {
    method: "DELETE",
  });
  const delRes = await deleteRecipe(delReq, { params: paramsPromise });
  const delResult = await delRes.json();
  console.log("✓ Smazán testovací recept:", delResult.success);

  console.log("\n🎉 VŠECHNY F4 TESTY ÚSPĚŠNĚ PROŠLY!");
}

runTests().catch((err) => {
  console.error("❌ Test selhal:", err);
  process.exit(1);
});
