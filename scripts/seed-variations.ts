/**
 * Seed variací (sticky notes) — aby byla ve appce vidět funkcionalita.
 * Idempotentní: lísteček se vloží jen pokud pro daný recept ještě neexistuje stejný text.
 * Navíc přidá 2 recepty, které v DB ještě nejsou (s vygenerovanou fotkou).
 *
 * Spuštění: npx tsx scripts/seed-variations.ts
 */
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { recipes, stickyNotes } from "../src/db/schema";
import { processAndSavePhoto } from "../src/lib/photos";
import { parseIngredientsText } from "../src/lib/ingredients";
import { generatePhotoBufferForRecipe } from "./generate-realistic-food-photos";

type NoteColor = "yellow" | "green" | "blue" | "pink" | "orange";

interface NoteSeed {
  text: string;
  color: NoteColor;
}

interface RecipeSeed {
  title: string;
  description: string;
  ingredients: string;
  instructions: string;
  tags: string[];
  servings: number;
  notes: NoteSeed[];
}

const VARIACE: RecipeSeed[] = [
  {
    title: "Svíčková na smetaně",
    description: "Klasika s brusinkami a knedlíkem.",
    ingredients:
      "800 g hovězí svíčková\n2 ks mrkev\n1 ks celer\n1 ks cibule\n200 ml smetana na šlehání\nmáslo, sůl, pepř\nbrusinky na dochucení",
    instructions:
      "Maso opečte na másle se zeleninou. Podlijte vodou a duste cca 2 hodiny. Rozmixujte omáčku, přidejte smetanu, dochuťte. Podávejte s knedlíkem a brusinkami.",
    tags: ["obed", "klasika"],
    servings: 4,
    notes: [
      { text: "Babiččina verze: do dušení přidat kousek citronové kůry — omáčka je světlejší a svěžejší.", color: "yellow" },
      { text: "Rychlá varianta na tlakovém hrnci: 45 minut místo 2 hodin, maso je stejně měkké.", color: "green" },
      { text: "Zbytek omáčky = základ na rajskou. Stačí přidat protlak a trochu cukru.", color: "blue" },
    ],
  },
  {
    title: "Smažený sýr",
    description: "Rychlá večeře, podávejte s tatarkou a hranolkami.",
    ingredients: "4 pláty eidamu\n2 ks vejce\nhrubá mouka\nstrouhanka\nolej na smažení",
    instructions:
      "Sýr obalujte v mouce, vejci a strouhance. Smažte v horkém oleji dozlatova z obou stran. Podávejte s tatarkou.",
    tags: ["vecere", "rychle"],
    servings: 2,
    notes: [
      { text: "Trojobal z cornflakes místo strouhanky — křupavější a děti to milují.", color: "orange" },
      { text: "Hermelín varianta: nechat 5 min v mrazáku před smažením, nerozteče se.", color: "green" },
      { text: "Do tatarky přidat lžíci dijonské hořčice a pažitku.", color: "yellow" },
    ],
  },
  {
    title: "Kuřecí rizoto",
    description: "Jídelna z dětství, ale s parmezánem.",
    ingredients:
      "400 g kuřecího masa\n300 g rýže\n1 ks cibule\n2 ks mrkev\n1 l zeleninový vývar\nparmezán, máslo",
    instructions:
      "Orestujte cibuli a maso, přidejte rýži a mrkev. Podléhejte vývarem a míchejte, dokud rýže není měkká (cca 20 min). Završte parmezánem a máslem.",
    tags: ["obed"],
    servings: 4,
    notes: [
      { text: "Variace: zbytky kuřete z neděle + hrášek. Dětem bez pepře.", color: "green" },
      { text: "Houbová verze pro postní dny: místo masa 300 g hub a trochu másla navíc.", color: "blue" },
      { text: "Zapékat 10 min s mozzarellou pod grilem = rizoto al forno.", color: "orange" },
      { text: "Rýži neproplachovat — škrob drží rizoto krémové.", color: "pink" },
    ],
  },
  {
    title: "Lívance s borůvkami",
    description: "Nedělní snídaně.",
    ingredients:
      "250 g hladké mouky\n1 ks vejce\n200 ml mléka\n1 prášek do pečiva\nborůvky\nmoučkový cukr",
    instructions:
      "Uhněťte těsto z mouky, vejce, mléka a prášku. Lžící dávkujte na pánev, přidejte borůvky. Pečte dozlatova, posypte cukrem.",
    tags: ["snidane", "dezert"],
    servings: 4,
    notes: [
      { text: "Bezlepková varianta: mouka Schär + 1 lžíce kukuřičného škrobu, mléko nahradit rýžovým.", color: "green" },
      { text: "Kefírová verze — těsto kyne přes noc v lednici, lívance jsou nadýchanější.", color: "yellow" },
      { text: "Zamrazit hotové: mezi pečicí papír, pak 2 min v toustovači.", color: "blue" },
    ],
  },
  {
    title: "Rajská omáčka s knedlíkem",
    description: "Jednoduchá, rychlá, děti ji milují.",
    ingredients:
      "1 konzerva loupaných rajčat\n1 ks cibule\n2 PL cukru\nocet, sůl\nhovězí maso (volitelné)",
    instructions:
      "Cibuli zkaramelizujte s cukrem, přidejte rajčata a ocet, vařte 30 min. Mixujte. Volitelně s uvařeným hovězím masem. Podávejte s knedlíkem.",
    tags: ["obed", "rychle"],
    servings: 4,
    notes: [
      { text: "Cukr a ocet v poměru 2:1 — jinak je to kyselé. Testováno 3×.", color: "pink" },
      { text: "Bez masa, s vařeným vejcem = levná verze pro školní týden.", color: "yellow" },
      { text: "Dá se zavařit do sklenic a vydrží v lednici 5 dní.", color: "orange" },
    ],
  },
  {
    title: "Česneková polévka",
    description: "Zachrání každou zimu.",
    ingredients:
      "6 stroužků česneku\n1 l vývaru\n3 ks brambory\nmajoránka\nchlebové krutony\nvejce",
    instructions:
      "Brambory uvařte ve vývaru doměkka. Přidejte rozmáčknutý česnek, majoránku a provařte. Do misky dejte vejce, zalijte polévkou a posypte krutony.",
    tags: ["polévka", "rychle"],
    servings: 4,
    notes: [
      { text: "Silnější verze po nemoci: 10 stroužků + lžíce sádla na závěr.", color: "green" },
      { text: "Houbová varianta: hrst sušených hub vařit s bramborami od začátku.", color: "blue" },
    ],
  },
  {
    title: "Hovězí guláš s cibulí",
    description: "Nedělní oběd, čím dýl se vaří, tím lepší.",
    ingredients:
      "700 g hovězí kližky\n4 ks cibule\n3 PL mleté papriky\n2 PL rajčatového protlaku\nmajoránka, česnek",
    instructions:
      "Cibuli duste pomalu dohněda, přidejte maso a papriku. Podlijte vodou a duste 2,5 hodiny. Dochucení: majoránka, česnek, sůl. Podávejte s knedlíkem.",
    tags: ["obed", "klasika"],
    servings: 6,
    notes: [
      { text: "Pivovarská varianta: část vody nahradit tmavým pivem — hlubší chuť.", color: "orange" },
      { text: "Bez papriky pro děti: papriku přidat až na konci do vlastního talíře.", color: "yellow" },
      { text: "Guláš z divočiny — srnčí maso a jalovec, 3 hodiny na mírném ohni.", color: "green" },
    ],
  },
  {
    title: "Bramboráky s česnekem",
    description: "Křupavé, s kysaným zelím.",
    ingredients:
      "1 kg brambor\n2 ks vejce\n4 stroužky česneku\nhladká mouka\nmajoránka, kmín, sůl",
    instructions:
      "Brambory nastrouhejte, přidejte vejce, mouku, česnek a koření. Smažte na oleji dozlatova. Podávejte se zelím.",
    tags: ["vecere", "klasika"],
    servings: 4,
    notes: [
      { text: "Bezlepková varianta: místo mouky 2 lžíce škrobu — drží i tak.", color: "blue" },
      { text: "Trik na křupavost: těsto nechat 10 minut stát a šťávu slít.", color: "green" },
    ],
  },
  {
    title: "Zapečený hermelín s brusinkami",
    description: "Večeře jako z hospody, ale doma.",
    ingredients:
      "4 ks hermelín\n2 ks vejce\nhrubá mouka\nstrouhanka\nbrusinky\nolej na smažení",
    instructions:
      "Hermelín obalte v mouce, vejci a strouhance. Smažte na oleji dozlatova z obou stran. Podávejte s brusinkami, tatarkou a vařenými bramborami.",
    tags: ["vecere", "rychle"],
    servings: 4,
    notes: [
      { text: "Trik: hermelín dej na 15 minut do mrazáku, při smažení se nerozteče.", color: "green" },
      { text: "Varianty náplně: rajčatový protlak — šunková kapsa — olivy.", color: "yellow" },
      { text: "Do strouhanky přidat lžíci sezamu, krásně zezlátne.", color: "orange" },
    ],
  },
  {
    title: "Houbové rizoto s parmezánem",
    description: "Postní varianta, s houbami ze sušárny.",
    ingredients:
      "300 g rýže\n300 g hub\n1 ks cibule\n50 g parmezánu\n1 l zeleninový vývar\nbílé víno, máslo",
    instructions:
      "Houby orestujte, přidejte cibuli, rýži a zalijte vínem. Postupně přilévejte vývar a míchejte 20 minut. Nakonec máslo a parmezán. Podávejte hned.",
    tags: ["obed", "bezmasé"],
    servings: 4,
    notes: [
      { text: "Sušené houby předem 20 min namočit — vodu z namáčení použít jako část vývaru.", color: "blue" },
      { text: "Hlíva ústřičná místo žampionů drží lépe tvar a je masovější.", color: "green" },
      { text: "Zapéci s mozzarellou pod grilem 8 minut = rizoto al forno.", color: "orange" },
    ],
  },
];

async function main() {
  console.log("=== Seed variací (sticky notes) ===");
  const all = await db.select().from(recipes);
  let createdRecipes = 0;
  let createdNotes = 0;

  for (const seed of VARIACE) {
    let recipe = all.find((r) => r.title === seed.title);

    if (!recipe) {
      console.log(`Vytvářím chybějící recept: ${seed.title}`);
      const photoBuffer = await generatePhotoBufferForRecipe(seed.title);
      const photoKey = await processAndSavePhoto(photoBuffer);
      const [inserted] = await db
        .insert(recipes)
        .values({
          title: seed.title,
          description: seed.description,
          ingredients: parseIngredientsText(seed.ingredients),
          instructions: seed.instructions,
          tags: seed.tags,
          servings: seed.servings,
          photo_key: photoKey,
          visibility: "public",
          user_id: all[0]?.user_id ?? null,
        })
        .returning();
      recipe = inserted;
      createdRecipes += 1;
    }

    const existingNotes = await db
      .select({ text: stickyNotes.text })
      .from(stickyNotes)
      .where(eq(stickyNotes.recipe_id, recipe.id));
    const existingTexts = new Set(existingNotes.map((n) => n.text));
    const baseOrder = existingNotes.length;

    for (const [index, note] of seed.notes.entries()) {
      if (existingTexts.has(note.text)) continue;
      await db.insert(stickyNotes).values({
        recipe_id: recipe.id,
        color: note.color,
        text: note.text,
        sort_order: baseOrder + index,
      });
      createdNotes += 1;
    }
    console.log(
      `  ${seed.title}: lístečků v DB ${existingNotes.length + seed.notes.filter((n) => !existingTexts.has(n.text)).length}`
    );
  }

  const noteCount = await db.select({ id: stickyNotes.id }).from(stickyNotes);
  console.log(
    `=== Hotovo: ${createdRecipes} nových receptů, ${createdNotes} nových lístečků, celkem lístečků v DB: ${noteCount.length} ===`
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Chyba:", err);
    process.exit(1);
  });
