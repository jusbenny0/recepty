import type { Metadata } from "next";
import { jeNadpis, nazevNadpisu } from "@/lib/ingredients";
import { notFound } from "next/navigation";
import type { Ingredient } from "@/db/schema";
import { getSharedRecipe, shareUrl } from "@/lib/shares";
import { parseInstructionSteps } from "@/lib/steps";
import { surovinyProKroky, vypisSurovin } from "@/lib/vazby-kroku";
import { Pridame } from "@/components/recipe/Pridame";
import { formatPrepMinutes, servingsText } from "@/lib/cooking-text";
import { qrSvg } from "@/lib/qr";
import { resolveAuthBaseUrl } from "@/lib/auth-origins";
import { RecipePrintSheet } from "@/components/recipe/RecipePrintSheet";
import { PrintButton } from "./PrintButton";
import { PhotoCredit } from "@/components/recipe/PhotoCredit";
import { PhotoGallery } from "@/components/recipe/PhotoGallery";
import { listPhotos } from "@/lib/recipe-photos";

/**
 * Veřejná stránka sdíleného receptu /s/<token> (plán 5.8): jen pro čtení, bez přihlášení.
 * Ukazuje název, popis, porce, dobu, suroviny, postup a tlačítko Tisk.
 * Neukazuje autora, lístečky, verze, historii vaření, oblíbené ani odkazy do zbytku webu.
 * Fotka jen u nesoukromého (skupinového) receptu s vlastní fotkou (přes /s/<token>/foto).
 * Hlavičky X-Robots-Tag, Referrer-Policy a Cache-Control nastavuje src/proxy.ts.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const recipe = await getSharedRecipe(token);
  const title = recipe?.title ?? "Odkaz neplatí";
  return {
    title,
    description: null,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    // do náhledu odkazu jen název receptu, žádná fotka receptu
    openGraph: { title, description: undefined },
    twitter: { card: "summary", title, description: undefined },
  };
}

function ingredientLine(i: Ingredient) {
  return { amount: [i.amount, i.unit].map((x) => (x ?? "").trim()).filter(Boolean).join(" "), name: i.name };
}

export default async function SharedRecipePage({ params }: Params) {
  const { token } = await params;
  const recipe = await getSharedRecipe(token);
  if (!recipe) notFound();

  const steps = parseInstructionSteps(recipe.instructions);
  const ingredients: Ingredient[] = recipe.ingredients ?? [];
  const stepIdx = surovinyProKroky(steps, ingredients, recipe.step_ingredients);
  const showPhoto = recipe.visibility !== "private" && !recipe.photo_placeholder;
  const photoSrc = showPhoto ? `/s/${token}/foto` : null;
  const photos = showPhoto ? await listPhotos(recipe.id) : [];
  const meta = [servingsText(recipe.servings), formatPrepMinutes(recipe.prep_minutes)].filter(Boolean).join(" · ");
  const url = shareUrl(token);
  const qr = await qrSvg(url);

  return (
    <>
      <div className="print-hide min-h-screen bg-paper">
        <header className="mx-auto w-full max-w-[860px] px-5 pt-6 lg:px-10">
          <p className="font-heading text-lg font-semibold text-ink">Receptář</p>
        </header>
        <main className="mx-auto w-full max-w-[860px] space-y-8 px-5 py-6 lg:px-10 lg:py-8">
          <div className="space-y-3">
            {photos.length > 1 && (
              <PhotoGallery
                alt={recipe.title}
                photos={photos.map((f, i) => ({
                  src: i === 0 ? `/s/${token}/foto` : `/s/${token}/foto?n=${i}`,
                  caption: <PhotoCredit source={f.photo_source} credit={f.photo_credit} className="text-sm text-ink-3" />,
                }))}
              />
            )}
            {photos.length <= 1 && photoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoSrc}
                alt=""
                className="aspect-4/3 w-full rounded-sm bg-wash object-cover"
              />
            )}
            {photos.length <= 1 && photoSrc && <PhotoCredit source={recipe.photo_source} credit={recipe.photo_credit} className="-mt-1 text-sm text-ink-3" />}
            <h1 className="font-heading text-[28px] font-semibold leading-[1.1] text-ink break-words [overflow-wrap:anywhere] lg:text-[40px]">
              {recipe.title}
            </h1>
            <p className="text-base text-ink-3">{meta}</p>
            {recipe.description && <p className="text-[17px] leading-relaxed text-ink-2">{recipe.description}</p>}
            <div className="pt-1">
              <PrintButton />
            </div>
          </div>

          <section className="rounded-sm bg-wash p-6 lg:p-8">
            <h2 className="mb-4 text-xl font-semibold text-ink">Suroviny</h2>
            <ul className="divide-y divide-rule">
              {ingredients.map((i, idx) => {
                if (jeNadpis(i)) {
                  return (
                    <li key={idx} className="border-b-2 border-ink pb-1.5 pt-6 text-[19px] font-semibold text-ink first:pt-0">
                      {nazevNadpisu(i)}
                    </li>
                  );
                }
                const l = ingredientLine(i);
                return (
                  <li key={idx} className="flex gap-4 py-2.5 text-[17px] text-ink">
                    <span className="nums w-24 shrink-0 font-semibold">{l.amount}</span>
                    <span>{l.name}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h2 className="mb-4 text-xl font-semibold text-ink">Postup</h2>
            <ol className="space-y-5">
              {steps.map((s, idx) => (
                <li key={idx} className="flex gap-4 text-[17px] leading-relaxed text-ink">
                  <span className="nums flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-green text-[15px] font-semibold text-white">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1 space-y-2 pt-1">
                    <p>{s}</p>
                    <Pridame items={stepIdx[idx].map((i) => ingredients[i])} />
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <footer className="border-t border-rule pt-4 text-base text-ink-3">Receptář</footer>
        </main>
      </div>
      <RecipePrintSheet
        title={recipe.title}
        servings={recipe.servings}
        prepMinutes={recipe.prep_minutes}
        ingredients={ingredients}
        steps={steps}
        stepNotes={stepIdx.map((idx) => vypisSurovin(ingredients, idx))}
        photoUrl={photoSrc}
        shareUrl={url}
        qrSvg={qr}
        siteHost={new URL(resolveAuthBaseUrl()).host}
      />
    </>
  );
}
