/**
 * Seed: 8 českých receptů s lokálně generovanými fotkami (sharp gradient + název).
 * Idempotentní: recept se seeduje jen když neexistuje (podle title).
 * Spuštění: npx tsx scripts/seed.ts
 */
import { db } from "../src/db";
import { recipes, stickyNotes, type Ingredient } from "../src/db/schema";
import { processAndSavePhoto } from "../src/lib/photos";
import { parseIngredientsText } from "../src/lib/ingredients";
import { generatePhotoBufferForRecipe } from "./generate-realistic-food-photos";



const RECEPTY = [
  {
    title: "Svíčková na smetaně",
    description: "Klasika s brusinkami a knedlíkem.",
    ingredients: "800 g hovězí svíčková\n2 ks mrkev\n1 ks celer\n1 ks cibule\n200 ml smetana na šlehání\nmáslo, sůl, pepř\nbrusinky na dochucení",
    instructions: "Maso opečte na másle se zeleninou. Podlijte vodou a duste cca 2 hodiny. Rozmixujte omáčku, přidejte smetanu, dochuťte. Podávejte s knedlíkem a brusinkami.",
    tags: ["obed", "klasika"],
    servings: 4,
    note: { text: "Zkoušela babička: přidat kousek citronu do dušení, omáčka je světlejší.", color: "yellow" as const },
  },
  {
    title: "Smažený sýr",
    description: "Rychlá večeře, podávejte s tatarkou a hranolkami.",
    ingredients: "4 pláty eidamu\n2 ks vejce\nhrubá mouka\nstrouhanka\nolej na smažení",
    instructions: "Sýr obalujte v mouce, vejci a strouhance. Smažte v horkém oleji dozlatova z obou stran. Podávejte s tatarkou.",
    tags: ["vecere", "rychle"],
    servings: 2,
    note: null,
  },
  {
    title: "Kuřecí rizoto",
    description: "Jídelna z dětství, ale s parmezánem.",
    ingredients: "400 g kuřecího masa\n300 g rýže\n1 ks cibule\n2 ks mrkev\n1 l zeleninový vývar\nparmezán, máslo",
    instructions: "Orestujte cibuli a maso, přidejte rýži a mrkev. Podléhejte vývarem a míchejte, dokud rýže není měkká (cca 20 min). Završte parmezánem a máslem.",
    tags: ["obed"],
    servings: 4,
    note: { text: "Variace: zbytky kuřete z neděle + hrášek. Dětem bez pepře.", color: "green" as const },
  },
  {
    title: "Lívance s borůvkami",
    description: "Nedělní snídaně.",
    ingredients: "250 g hladké mouky\n1 ks vejce\n200 ml mléka\n1 prášek do pečiva\nborůvky\nmoučkový cukr",
    instructions: "Uhněťte těsto z mouky, vejce, mléka a prášku. Lžící dávkujte na pánev, přidejte borůvky. Pečte dozlatova, posypte cukrem.",
    tags: ["snidane", "dezert"],
    servings: 4,
    note: null,
  },
  {
    title: "Rajská omáčka s knedlíkem",
    description: "Jednoduchá, rychlá, děti ji milují.",
    ingredients: "1 konzerva loupaných rajčat\n1 ks cibule\n2 PL cukru\nocet, sůl\nhovězí maso (volitelné)",
    instructions: "Cibuli zkaramelizujte s cukrem, přidejte rajčata a ocet, vařte 30 min. Mixujte. Volitelně s uvařeným hovězím masem. Podávejte s knedlíkem.",
    tags: ["obed", "rychle"],
    servings: 4,
    note: { text: "Cukr a ocet v poměru 2:1 — jinak je to kyselé. Testováno 3×.", color: "pink" as const },
  },
  {
    title: "Česneková polévka",
    description: "Ranní lifesaver.",
    ingredients: "6 stroužků česneku\n1,5 l vody nebo vývar\n2 ks vejce\nbrambory (volitelné)\nmajonéza na zahuštění\nkrutony",
    instructions: "Česnek nakrájejte, krátce orestujte, podlijte vývarem. Přidejte brambory, vařte do měkka. Zahustěte vejcem vyšlehaným s majonézou. Podávejte s krutony.",
    tags: ["polivka", "rychle"],
    servings: 4,
    note: null,
  },
  {
    title: "Hovězí guláš s cibulí",
    description: "Hustý poctivý hospodský guláš s čerstvou cibulkou a chlebem.",
    ingredients: "600 g hovězí kližka\n4 ks cibule\n3 PL sladká paprika\n1 PL drcený kmín\n2 stroužky česneku\nsádlo, sůl, pepř\nchléb k podávání",
    instructions: "Na sádle pomalu opečte nakrájenou cibuli do tmavě zlaté barvy. Přidejte maso na kostky, zatáhněte, zasypte paprikou a kmínem. Krátce zarestujte, zalijte horkou vodou a duste na mírném plameni 2,5 hodiny. Dochuťte česnekem, solí a pepřem.",
    tags: ["obed", "klasika"],
    servings: 4,
    note: { text: "Cibule musí být stejné množství jako masa! To je tajemství husté omáčky bez mouky.", color: "orange" as const },
  },
  {
    title: "Bramboráky s česnekem",
    description: "Křupavé tradiční bramboráky se spoustou voňavé majoránky.",
    ingredients: "1 kg brambor\n4 stroužky česneku\n2 ks vejce\n4 PL hladká mouka\n2 PL sušená majoránka\nsůl, mletý pepř\nsádlo nebo olej na smažení",
    instructions: "Brambory oloupejte a nastrouhejte najemno. Vymačkejte přebytečnou vodu. Přidejte prolisovaný česnek, vejce, mouku, sůl, pepř a rozemnutou majoránku. Na pánvi rozehřejte tuk a smažte tenké placky dozlatova z obou stran.",
    tags: ["vecere", "rychle", "bez-masa"],
    servings: 4,
    note: { text: "Majoránku promněte v dlaních až těsně před přidáním, krásně provoní celou kuchyň.", color: "yellow" as const },
  },
];

async function main() {
  let created = 0;
  for (let i = 0; i < RECEPTY.length; i++) {
    const r = RECEPTY[i];
    const existing = await db.select().from(recipes);
    if (existing.some((e) => e.title === r.title)) {
      console.log(`- skip (existuje): ${r.title}`);
      continue;
    }
    const buf = await generatePhotoBufferForRecipe(r.title);
    const photoKey = await processAndSavePhoto(buf);
    const ingredients: Ingredient[] = parseIngredientsText(r.ingredients);
    const [inserted] = await db
      .insert(recipes)
      .values({
        title: r.title,
        description: r.description,
        ingredients,
        instructions: r.instructions,
        photo_key: photoKey,
        tags: r.tags,
        servings: r.servings,
        is_favorite: i === 0,
      })
      .returning();
    if (r.note) {
      await db.insert(stickyNotes).values({
        recipe_id: inserted.id,
        color: r.note.color,
        text: r.note.text,
        sort_order: 0,
      });
    }
    created++;
    console.log(`+ ${r.title} (id ${inserted.id})`);
  }
  console.log(`Seed hotový: ${created} nových, ${RECEPTY.length - created} přeskočeno.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
