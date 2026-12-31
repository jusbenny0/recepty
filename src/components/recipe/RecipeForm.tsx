"use client";

import { TopBar, topBarButtonClassName } from "@/components/ios/TopBar";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Heart, X, Lock, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Ingredient } from "@/db/schema";
import { formatIngredientsToText } from "@/lib/ingredients";
import { getPhotoUrl, MAX_FOTEK, type RecipePhoto } from "@/lib/photo-utils";
import { PostupEditor, usePostup } from "@/components/recipe/PostupEditor";
import type { VazbyKroku } from "@/lib/vazby-kroku";
import { PhotosField, type PhotoItem } from "@/components/recipe/PhotosField";
import { chybaZOdpovedi, pripravitFotku } from "@/lib/pripravit-fotku";
import { sharingNotice, tagKey, tagKeys, tagLabel } from "@/lib/tag-labels";
import { cn, normalizeText } from "@/lib/utils";

interface RecipeFormProps {
  initialData?: {
    id: number;
    title: string;
    description: string | null;
    ingredients: Ingredient[];
    instructions: string;
    step_ingredients?: VazbyKroku | null;
    photo_key: string;
    /** všechny fotky, hlavní první; prázdné = recept má jen zástupný obrázek */
    photos?: RecipePhoto[];
    tags?: string[];
    servings?: number;
    is_favorite?: boolean;
    visibility?: string;
    user_id?: string | null;
  };
  /** Štítky vlastníka, včetně dosud nepoužitých. */
  existingTags?: { key:string; name:string; guests:number; collection:number | null }[];
  /** false = editor receptu: viditelnost mění jen vlastník, přepínač se neukazuje a neposílá */
  canChangeVisibility?: boolean;
  /**
   * D2/D5: skupiny autora receptu, výchozí první. Prázdné = autor není v žádné skupině, recept může být jen soukromý.
   * Jedna skupina: přepínač „Jen já / <skupina>“ jako v D2. Nový recept vždy pošle vybranou skupinu, i když se členství mezitím změní. Víc skupin: výběr skupiny, posílá se group_id.
   */
  groups?: { id: number; name: string }[];
  /** skupina, která je vybraná pro skupinový recept (úpravy: skupina receptu); jinak první z `groups` */
  defaultServings?: number;
  initialGroupId?: number | null;
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-heading text-[18px] font-semibold text-ink max-sm:text-[1.25rem]">
      {children}
    </h2>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <section className="space-y-5 rounded-sm bg-wash p-4 sm:p-7">
      {children}
    </section>
  );
}

const NAZEV_SKUPINY = "Název skupiny";
const MAX_SOUBOR = 10 * 1024 * 1024;

const ulozenaFotka = (key: string, id: string = key): PhotoItem => ({
  id,
  key,
  file: null,
  url: getPhotoUrl(key),
  thumbUrl: getPhotoUrl(key, { thumb: true }),
});

export function RecipeForm({ initialData, existingTags = [], canChangeVisibility = true, groups = [], initialGroupId = null, defaultServings = 4 }: RecipeFormProps) {
  const router = useRouter();
  // nový recept po prvním uložení (když se nenahrála některá fotka) se už jen upravuje, nezakládá znovu
  const [savedId, setSavedId] = useState<number | null>(initialData?.id ?? null);
  const isEditing = savedId !== null;
  const postupOdeslan = useRef(false);
  const vazbyOdeslany = useRef(false);

  const [title, setTitle] = useState(initialData?.title || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [ingredientsText, setIngredientsText] = useState(
    initialData?.ingredients ? formatIngredientsToText(initialData.ingredients) : ""
  );
  const postup = usePostup(
    {
      instructions: initialData?.instructions || "",
      ingredients: initialData?.ingredients ?? [],
      step_ingredients: initialData?.step_ingredients,
    },
    ingredientsText
  );
  const { instructions } = postup;
  const [tags, setTags] = useState<string[]>(() => tagKeys(initialData?.tags));
  const [tagInput, setTagInput] = useState("");
  const [servings, setServings] = useState<number>(initialData?.servings ?? defaultServings);
  const [isFavorite, setIsFavorite] = useState<boolean>(initialData?.is_favorite ?? false);
  const [isPopping, setIsPopping] = useState(false);
  // D2: 'group' (staré 'public' se čte stejně) = členové skupiny autora; bez skupiny jen 'private'
  const [visibility, setVisibility] = useState<"private" | "group">(
    initialData
      ? groups.length > 0 && (initialData.visibility === "group" || initialData.visibility === "public") ? "group" : "private"
      : groups.some(g => g.id === initialGroupId) ? "group" : "private"
  );
  // D5: vybraná skupina (jen když je autor ve víc skupinách)
  const [groupId, setGroupId] = useState<number | null>(
    groups.find((g) => g.id === initialGroupId)?.id ?? groups[0]?.id ?? null
  );
  const sharedTags = (available: typeof existingTags) => available.filter(t => visibility === "group" && t.collection && tags.includes(t.key)
    && (initialData?.visibility === "private" || !tagKeys(initialData?.tags).includes(t.key)));
  const warnings = sharedTags(existingTags);
  const multiGroup = groups.length > 1;
  const groupName = groups.find((g) => g.id === groupId)?.name ?? groups[0]?.name ?? null;
  const [photos, setPhotos] = useState<PhotoItem[]>(() => (initialData?.photos ?? []).map((f) => ulozenaFotka(f.photo_key)));
  // uložené fotky, které se mají při uložení odebrat
  const [removedKeys, setRemovedKeys] = useState<string[]>([]);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [preparingPhotos, setPreparingPhotos] = useState(false);
  const nextPhotoId = useRef(0);
  // Identifikátor pokusu: opakované odeslání po ztracené odpovědi nevytvoří druhý recept ani dvojitou fotku.
  // (crypto.randomUUID na http adrese není.)
  const [pokus] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Chyba se vypisuje nahoře formuláře, tlačítko je dole: bez posunu by se po odeslání „nic nestalo“.
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!errorMessage || !errorRef.current) return;
    errorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    errorRef.current.focus({ preventScroll: true });
  }, [errorMessage]);

  const addTag = (text: string) => {
    const trimmed = tagKey(text);
    if (trimmed && !tags.includes(trimmed)) {
      setTags((prev) => [...prev, trimmed]);
    }
    setTagInput("");
  };

  const handleTagInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (val.includes(",")) {
      const parts = val.split(",");
      parts.slice(0, -1).forEach((part) => addTag(part));
      setTagInput(parts[parts.length - 1]);
    } else {
      setTagInput(val);
    }
  };

  const handleTagInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(tagInput);
    }
  };

  const removeTag = (index: number) => {
    setTags((prev) => prev.filter((_, i) => i !== index));
  };

  const label = (key:string) => existingTags.find(t => t.key === key)?.name ?? tagLabel(key);
  const tagSuggestions = existingTags.map(t => t.key)
    .filter((t) => !tags.includes(t))
    .filter((t) => (tagInput.trim() ? normalizeText(label(t)).includes(normalizeText(tagInput)) : true));

  const addPhotos = async (files: File[]) => {
    setErrorMessage(null);
    setPreparingPhotos(true);
    const volno = MAX_FOTEK - photos.length;
    let velke = 0;
    // po jedné: převod velkých fotek je náročný na paměť telefonu
    for (const vybrana of files.slice(0, volno)) {
      // HEIC z galerie iOS a velké fotky převede prohlížeč na menší JPEG (src/lib/pripravit-fotku.ts)
      const file = await pripravitFotku(vybrana);
      if (file.size > MAX_SOUBOR) {
        velke++;
        continue;
      }
      const url = URL.createObjectURL(file);
      const id = `nova-${nextPhotoId.current++}`;
      setPhotos((prev) => [...prev, { id, key: null, file, url, thumbUrl: url }]);
    }
    setPreparingPhotos(false);
    const chyby: string[] = [];
    if (files.length > volno) chyby.push(`Recept může mít nejvýš ${MAX_FOTEK} fotek.`);
    if (velke > 0) chyby.push(`${velke === 1 ? "Jedna fotka je příliš velká" : "Některé fotky jsou příliš velké"}. Maximální povolená velikost je 10 MB.`);
    if (chyby.length > 0) setErrorMessage(chyby.join(" "));
  };

  const movePhoto = (from: number, to: number) => {
    setSelectedPhoto(photos[from].id);
    setPhotos((prev) => {
      const next = [...prev];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  };

  const removePhoto = (index: number) => {
    const photo = photos[index];
    if (photo.key) setRemovedKeys((prev) => [...prev, photo.key!]);
    else URL.revokeObjectURL(photo.url);
    const rest = photos.filter((_, i) => i !== index);
    setPhotos(rest);
    setSelectedPhoto(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  };

  /** Fotky se posílají až po textu: nové po jedné, pak pořadí a odebrání. Vrací false, když se některá nenahrála. */
  const savePhotos = async (id: number, list: PhotoItem[], removed: string[]): Promise<boolean> => {
    let zbyva = removed;
    const patch = async (body: { photos?: string[]; remove_photos: string[] }) => {
      const res = await fetch(`/api/recipes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await chybaZOdpovedi(res, "Fotky se nepodařilo uložit."));
      setRemovedKeys([]);
    };

    // Odebrané fotky zmizí až po nahrání nových. Když je recept plný, nová jednu z nich rovnou nahradí (replace).
    const naServeru = async (): Promise<string[]> => {
      const res = await fetch(`/api/recipes/${id}`, { cache: "no-store" });
      if (!res.ok) throw new Error(await chybaZOdpovedi(res, "Fotky se nepodařilo uložit."));
      return ((await res.json()).photos as { photo_key: string }[]).map((f) => f.photo_key);
    };
    let pocet = 0;
    if (zbyva.length > 0) {
      // po ztracené odpovědi už některá na serveru být nemusí
      const server = await naServeru();
      zbyva = zbyva.filter((k) => server.includes(k));
      pocet = server.length;
    }
    const kVymene = [...zbyva];

    const next = [...list];
    let prvniChyba: string | null = null;
    for (let i = 0; i < next.length; i++) {
      const photo = next[i];
      if (!photo.file) continue;
      try {
        const body = new FormData();
        body.append("photo", photo.file);
        body.append("pokus", `${pokus}-${photo.id}`);
        const nahradit = pocet >= MAX_FOTEK ? kVymene.shift() : undefined;
        if (nahradit) body.append("replace", nahradit);
        const res = await fetch(`/api/recipes/${id}/photos`, { method: "POST", body });
        if (!res.ok) throw new Error(await chybaZOdpovedi(res, "Fotku se nepodařilo nahrát."));
        const { photo_key } = await res.json();
        if (!nahradit) pocet++;
        URL.revokeObjectURL(photo.url);
        next[i] = ulozenaFotka(photo_key, photo.id);
      } catch (err) {
        const error = err instanceof Error && !(err instanceof TypeError) ? err.message : "Fotku se nepodařilo nahrát. Zkontrolujte připojení.";
        next[i] = { ...photo, error };
        if (!prvniChyba) {
          prvniChyba = error;
          setSelectedPhoto(photo.id);
        }
      }
      setPhotos([...next]);
    }

    if (prvniChyba) {
      setErrorMessage(`Recept je uložený, ale některé fotky se nenahrály: ${prvniChyba.replace(/([^.!?])$/, "$1.")} Zkuste uložit znovu, nebo je odeberte.`);
      return false;
    }
    if (zbyva.length > 0) {
      const server = await naServeru();
      zbyva = zbyva.filter((k) => server.includes(k));
    }
    const order = next.flatMap((p) => (p.key ? [p.key] : []));
    if (order.length > 0 || zbyva.length > 0) await patch({ photos: order, remove_photos: zbyva });
    return true;
  };

  // „+ Přidat skupinu“: připíše „Název skupiny:“ a označí text k přepsání. focus() hned v klepnutí
  // (iOS Safari focus z časovače ignoruje), výběr až po vykreslení nového textu (useLayoutEffect).
  const vyberSkupiny = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    const v = vyberSkupiny.current;
    if (!v) return;
    vyberSkupiny.current = null;
    (document.getElementById("ingredients") as HTMLTextAreaElement | null)?.setSelectionRange(v[0], v[1]);
  }, [ingredientsText]);
  const pridatSkupinu = () => {
    const zaklad = ingredientsText.replace(/\s+$/, "");
    const text = `${zaklad}${zaklad ? "\n" : ""}${NAZEV_SKUPINY}:\n`;
    const start = text.length - NAZEV_SKUPINY.length - 2;
    vyberSkupiny.current = [start, start + NAZEV_SKUPINY.length];
    (document.getElementById("ingredients") as HTMLTextAreaElement | null)?.focus();
    setIngredientsText(text);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage("Vyplňte prosím název receptu.");
      return;
    }

    if (trimmedTitle.length > 200) {
      setErrorMessage("Název receptu může mít maximálně 200 znaků.");
      return;
    }

    if (!ingredientsText.trim()) {
      setErrorMessage("Zadejte alespoň jednu ingredienci.");
      return;
    }

    if (ingredientsText.split("\n").some((l) => l.trim() === `${NAZEV_SKUPINY}:`)) {
      setErrorMessage(`Přepište prosím „${NAZEV_SKUPINY}“ u surovin na název skupiny, třeba Krém.`);
      return;
    }

    if (!instructions.trim()) {
      setErrorMessage("Vyplňte prosím postup přípravy.");
      return;
    }

    if (preparingPhotos) return;
    const confirmSharing = (items: typeof existingTags) => window.confirm([
      "Přidat recept do sdílených sekcí?",
      ...items.map(t => `${t.name} · počet hostů ${t.guests}`),
    ].join("\n"));
    if (warnings.length && !confirmSharing(warnings)) return;
    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("title", trimmedTitle);
      formData.append("description", description.trim());
      formData.append("ingredients", ingredientsText.trim());
      // neupravený postup uloženého receptu se neposílá: FormData by mu přepsal konce řádků
      if (!isEditing || postup.zmeneno || postupOdeslan.current) {
        formData.append("instructions", instructions.trim());
        postupOdeslan.current = true;
      }
      // neměněné vazby neposílat, přepsaly by ty, které mezitím uložil někdo jinde
      if (!isEditing || postup.vazbyZmeneny || (postup.zmeneno && postup.vazby) || vazbyOdeslany.current) {
        formData.append("step_ingredients", postup.vazby ? JSON.stringify(postup.vazby) : "");
        vazbyOdeslany.current = true;
      }
      if (canChangeVisibility && (!isEditing || JSON.stringify(tags) !== JSON.stringify(tagKeys(initialData?.tags)))) {
        formData.append("tags", JSON.stringify(tags));
      }
      if (warnings.length) formData.append("confirmedGuests", JSON.stringify(Object.fromEntries(warnings.map(t => [t.key, t.guests]))));
      formData.append("servings", String(servings));
      formData.append("is_favorite", String(isFavorite));
      // bez skupiny se viditelnost neposílá: server ji nemění (a soukromý recept zůstane soukromý)
      if (canChangeVisibility && groupName && (!isEditing ||
          visibility !== (initialData?.visibility === "public" ? "group" : initialData?.visibility)
          || (multiGroup && visibility === "group" && groupId !== initialGroupId))) {
        formData.append("visibility", visibility);
        if ((multiGroup || !isEditing) && visibility === "group" && groupId !== null) formData.append("group_id", String(groupId));
      }

      const url = isEditing ? `/api/recipes/${savedId}` : "/api/recipes";
      const method = isEditing ? "PATCH" : "POST";

      if (!isEditing) formData.append("pokus", pokus);
      const save = async (endpoint: string, method: string) => {
        let response = await fetch(endpoint, { method, body: formData });
        while (response.status === 409 && canChangeVisibility) {
          router.refresh();
          const owner = initialData?.user_id;
          const latest = await fetch(owner ? `/api/stitky?owner=${encodeURIComponent(owner)}` : "/api/stitky", { cache: "no-store" });
          if (!latest.ok) break;
          const current = sharedTags(await latest.json());
          if (!current.length) break;
          if (!confirmSharing(current)) return null;
          formData.set("confirmedGuests", JSON.stringify(Object.fromEntries(current.map(t => [t.key, t.guests]))));
          response = await fetch(endpoint, { method, body: formData });
        }
        return response;
      };
      let res = await save(url, method);
      if (!res) return;
      // 200 u nového receptu = už ho uložil dřívější pokus, doplní se jen mezitím upravený text
      if (!isEditing && res.status === 200) {
        const { id } = await res.json();
        setSavedId(id);
        res = await save(`/api/recipes/${id}`, "PATCH");
        if (!res) return;
      }

      if (!res.ok) {
        throw new Error(await chybaZOdpovedi(res, "Při ukládání receptu došlo k chybě."));
      }
      const data = await res.json();
      setSavedId(data.id);
      const list = photos.map((p) => ({ ...p, error: undefined }));
      if (!(await savePhotos(data.id, list, removedKeys))) return;

      router.push(`/recepty/${data.id}`);
      router.refresh();
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err instanceof Error ? err.message : "Při ukládání došlo k nečekané chybě."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const favoriteButton = (place: string) => (
    <button
      type="button"
      onClick={() => {
        const next = !isFavorite;
        setIsFavorite(next);
        if (next) {
          setIsPopping(true);
          setTimeout(() => setIsPopping(false), 240);
        }
      }}
      className={cn(
        place,
        "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border-[1.5px] px-3.5 text-base font-semibold transition-colors",
        isFavorite
          ? "border-heart text-heart"
          : "border-line text-ink-2 hover:bg-rule-strong/40"
      )}
      title={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
    >
      <Heart
        className={cn(
          "h-3.5 w-3.5 transition-colors",
          isFavorite ? "fill-heart text-heart" : "text-ink-3",
          isPopping && "animate-heart-pop"
        )}
      />
      <span>{isFavorite ? "Oblíbené" : "Do oblíbených"}</span>
    </button>
  );

  const backUrl = isEditing ? `/recepty/${savedId}` : "/recepty";

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl xl:max-w-[1160px] space-y-8 pb-28 sm:pb-16 max-sm:space-y-4">
      <TopBar
        title={isEditing ? "Upravit recept" : "Nový recept"}
        left={
          <Link href={backUrl} className={topBarButtonClassName}>
            Zrušit
          </Link>
        }
      />
      {/* Header */}
      <div className="space-y-3 max-sm:!mt-0">
        <Link
          href={backUrl}
          className="max-sm:hidden inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-ink-2 transition-colors hover:text-green"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isEditing ? "Zpět na recept" : "Zpět na přehled"}</span>
        </Link>
        <h1 className="max-sm:!mt-1 max-sm:text-[2.125rem] font-heading text-[26px] font-semibold leading-tight tracking-tight text-ink md:text-[32px]">
          {isEditing ? "Upravit recept" : "Nový recept"}
        </h1>
      </div>

      {errorMessage && (
        <p ref={errorRef} tabIndex={-1} className="text-base text-danger outline-none" role="alert">
          {errorMessage}
        </p>
      )}

      {/* Základ */}
      <Section>
        <SectionHeading>Základ</SectionHeading>

        <div className="grid gap-6 lg:grid-cols-[1fr_280px] lg:gap-8">
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <Label htmlFor="title">
                  Název receptu <span className="text-danger">*</span>
                </Label>
                {favoriteButton("max-sm:hidden")}
              </div>
              <Input
                id="title"
                placeholder="např. Domácí svíčková na smetaně"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">
                Krátký popis / úvod <span className="font-normal text-ink-3">(volitelný)</span>
              </Label>
              <Textarea
                id="description"
                placeholder="např. Osvědčený rodinný recept podle babičky, omáčka z pečené kořenové zeleniny..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                autoGrow
                // od 640 px je tlačítko pod popisem skryté, ať za ním nezůstane mezera
                className="sm:mb-0"
              />
              {favoriteButton("sm:hidden")}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="photo-input">
                Fotky (nepovinné)
              </Label>
            </div>
            {/* Sestra 21. 12.: „povinná fotka neee“. Bez fotky server uloží obrázek s názvem receptu (RA4). */}
            <p className={cn("text-base text-ink-3", isEditing && "max-sm:hidden")}>
              {isEditing ? "Fotky můžete změnit." : "Bez fotky se ukáže obrázek s názvem receptu, fotku můžete přidat i později."}
            </p>
            {/* D6 (PRODUKCE.md 6.3, O4): práva k fotce */}
            <p className="text-base text-ink-3">Nahráním potvrzujete, že k fotce máte práva.</p>

            <PhotosField
              items={photos}
              selectedId={selectedPhoto}
              placeholderUrl={removedKeys.length === 0 && initialData?.photo_key && !initialData.photos?.length ? getPhotoUrl(initialData.photo_key) : null}
              preparing={preparingPhotos}
              disabled={isSubmitting}
              onSelect={setSelectedPhoto}
              onMove={movePhoto}
              onRemove={removePhoto}
              onAdd={addPhotos}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="servings-input">Výchozí počet porcí</Label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setServings((prev) => Math.max(1, prev - 1))}
              className="flex h-11 w-11 items-center justify-center rounded-sm border-[1.5px] border-line bg-paper text-lg font-semibold text-ink transition-colors hover:bg-rule-strong/30"
              aria-label="Snížit porce"
            >
              −
            </button>
            <Input
              id="servings-input"
              type="number"
              min={1}
              max={99}
              value={servings}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!isNaN(v) && v > 0) setServings(v);
              }}
              className="nums w-20 text-center font-semibold bg-paper"
            />
            <button
              type="button"
              onClick={() => setServings((prev) => prev + 1)}
              className="flex h-11 w-11 items-center justify-center rounded-sm border-[1.5px] border-line bg-paper text-lg font-semibold text-ink transition-colors hover:bg-rule-strong/30"
              aria-label="Zvýšit porce"
            >
              +
            </button>
            <span className="text-base text-ink-2">
              {servings === 1 ? "porce" : servings < 5 ? "porce" : "porcí"}
            </span>
          </div>
        </div>
      </Section>

      {/* Při dvou sloupcích zůstává postupu původních 768 px. */}
      <div className="space-y-8 max-sm:space-y-4 xl:grid xl:grid-cols-[360px_minmax(0,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
        {/* Suroviny */}
        <Section>
          <SectionHeading>Suroviny</SectionHeading>
          <div className="space-y-2">
            <Label htmlFor="ingredients">
              Ingredience <span className="text-danger">*</span>
            </Label>
            <p className="text-base text-ink-3">
              Jedna surovina na řádek, např. 500 g mouky.
              <br />
              Skupinu (těsto, krém, poleva) začněte řádkem s dvojtečkou, třeba <strong className="font-semibold text-ink-2">Krém:</strong>
            </p>
            <Textarea
              id="ingredients"
              placeholder={"500 g hladké mouky\n2 vejce\n250 ml mléka\nšpetka soli"}
              value={ingredientsText}
              onChange={(e) => setIngredientsText(e.target.value)}
              rows={6}
              autoGrow
              className="nums leading-relaxed bg-paper"
              required
            />
            {/* skupiny surovin (Adam 21. 12.): připíše řádek „Název skupiny:“ a označí ho k přepsání */}
            <button
              type="button"
              onClick={pridatSkupinu}
              className="inline-flex min-h-[44px] cursor-pointer items-center px-1 text-base font-semibold text-green underline-offset-4 hover:underline"
            >
              + Přidat skupinu
            </button>
          </div>
        </Section>

        {/* Postup */}
        <Section>
          <SectionHeading>Postup</SectionHeading>
          <div id="postup" className="scroll-mt-24 space-y-2">
            <Label htmlFor="instructions">
              Postup přípravy <span className="text-danger">*</span>
            </Label>
            <p className="text-base text-ink-3">
              Každý krok zvlášť. Suroviny se ke krokům přiřadí samy, a když nesedí, upravte je ťuknutím.
            </p>
            <PostupEditor postup={postup} />
          </div>
        </Section>
      </div>

      {/* Štítky a sdílení */}
      <Section>
        <SectionHeading>Štítky a sdílení</SectionHeading>

        <div className="space-y-2">
          {canChangeVisibility && <>
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="tag-input">Štítky</Label>
            <span className="text-base text-ink-3">Enter nebo čárka pro vložení</span>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {tags.map((tag, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 rounded-sm border-[1.5px] border-line bg-paper px-3 py-1 text-base text-ink-2"
                >
                  {label(tag)}
                  <button
                    type="button"
                    onClick={() => removeTag(idx)}
                    className="-my-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-3 transition-colors hover:text-danger"
                    aria-label={`Odebrat štítek ${label(tag)}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <Input
              id="tag-input"
              type="text"
              placeholder="např. dezert, rychlovka, bez masa..."
              value={tagInput}
              onChange={handleTagInputChange}
              onKeyDown={handleTagInputKeyDown}
              className="bg-paper"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => addTag(tagInput)}
              className="shrink-0"
              disabled={!tagInput.trim()}
            >
              + Nový štítek
            </Button>
          </div>

          {tagSuggestions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-base text-ink-3">
                {tagInput.trim() ? "Podobné štítky už existují" : "Moje štítky"}
              </p>
              <div className="flex flex-wrap gap-2">
                {tagSuggestions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => addTag(tag)}
                    className="inline-flex min-h-[44px] items-center rounded-sm border-[1.5px] border-line bg-paper px-3 text-base text-ink-2 transition-colors hover:border-green hover:text-green"
                  >
                    {label(tag)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {warnings
            .map(t => <p role="status" key={t.key} className="bg-note p-3">{sharingNotice(t)}</p>)}
          </>}
        </div>

        {canChangeVisibility && groupName && !multiGroup && (
        <div className="space-y-2">
          <Label id="visibility-label">Kdo recept uvidí</Label>
          <div
            role="group"
            aria-labelledby="visibility-label"
            className="flex gap-2 rounded-sm border-[1.5px] border-line bg-paper p-1"
          >
            <button
              type="button"
              aria-pressed={visibility === "private"}
              onClick={() => setVisibility("private")}
              className={cn(
                "flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-sm text-base font-semibold transition-colors",
                visibility === "private" ? "bg-green text-white" : "text-ink-2 hover:bg-rule-strong/30"
              )}
            >
              <Lock className="h-4 w-4" />
              <span>Jen já</span>
            </button>
            <button
              type="button"
              aria-pressed={visibility === "group"}
              onClick={() => setVisibility("group")}
              className={cn(
                "flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-sm px-2 text-base font-semibold transition-colors",
                visibility === "group" ? "bg-green text-white" : "text-ink-2 hover:bg-rule-strong/30"
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span className="truncate">{groupName}</span>
            </button>
          </div>
          <p className="text-base text-ink-3">
            {visibility === "private"
              ? "Recept uvidí jen autor a ti, komu dá právo ho upravovat."
              : `Recept uvidí všichni ve skupině ${groupName}.`}
          </p>
        </div>
        )}

        {canChangeVisibility && multiGroup && (
        <div className="space-y-2">
          <Label id="visibility-label">Kdo recept uvidí</Label>
          <div role="radiogroup" aria-labelledby="visibility-label" className="flex flex-col gap-1 rounded-sm border-[1.5px] border-line bg-paper p-1">
            {[{ id: null as number | null, name: "Jen já" }, ...groups].map((g) => {
              const selected = g.id === null ? visibility === "private" : visibility === "group" && groupId === g.id;
              return (
                <button
                  key={g.id ?? "private"}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    if (g.id === null) setVisibility("private");
                    else {
                      setVisibility("group");
                      setGroupId(g.id);
                    }
                  }}
                  className={cn(
                    "flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-sm px-3 text-left text-base font-semibold transition-colors",
                    selected ? "bg-green text-white" : "text-ink-2 hover:bg-rule-strong/30"
                  )}
                >
                  {g.id === null ? <Lock className="h-4 w-4 shrink-0" /> : <Users className="h-4 w-4 shrink-0" />}
                  <span className="truncate">{g.id === null ? g.name : `Skupina ${g.name}`}</span>
                </button>
              );
            })}
          </div>
          <p className="text-base text-ink-3">
            {visibility === "private"
              ? "Recept uvidí jen autor a ti, komu dá právo ho upravovat."
              : `Recept uvidí všichni ve skupině ${groupName}.`}
          </p>
        </div>
        )}
      </Section>

      {/* Submit: desktop/tablet inline, mobile sticky bottom bar */}
      <div className="hidden items-center justify-end gap-3 pt-2 sm:flex">
        <Link href={backUrl}>
          <Button type="button" variant="ghost" disabled={isSubmitting}>
            Zrušit
          </Button>
        </Link>
        <Button type="submit" disabled={isSubmitting || preparingPhotos}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Ukládám recept...</span>
            </>
          ) : (
            <span>{isEditing ? "Uložit změny" : "Vytvořit recept"}</span>
          )}
        </Button>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-paper px-safe-5 pb-safe pt-3 sm:hidden">
        <Button type="submit" className="w-full" disabled={isSubmitting || preparingPhotos}>
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Ukládám recept...</span>
            </>
          ) : (
            <span>{isEditing ? "Uložit změny" : "Vytvořit recept"}</span>
          )}
        </Button>
      </div>
    </form>
  );
}
