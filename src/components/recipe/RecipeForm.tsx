"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Upload, ArrowLeft, Loader2, Image as ImageIcon, Heart, X, Lock, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Ingredient } from "@/db/schema";
import { formatIngredientsToText } from "@/lib/ingredients";
import { getPhotoUrl } from "@/lib/photo-utils";
import { chybaZOdpovedi, pripravitFotku } from "@/lib/pripravit-fotku";
import { tagKey, tagKeys, tagLabel } from "@/lib/tag-labels";
import { cn, normalizeText } from "@/lib/utils";

interface RecipeFormProps {
  initialData?: {
    id: number;
    title: string;
    description: string | null;
    ingredients: Ingredient[];
    instructions: string;
    photo_key: string;
    tags?: string[];
    servings?: number;
    is_favorite?: boolean;
    visibility?: string;
  };
  /** Existující štítky viditelné uživateli (vlastní + skupinové recepty), pro návrhy pod polem štítků. */
  existingTags?: string[];
  /** false = editor receptu: viditelnost mění jen vlastník, přepínač se neukazuje a neposílá */
  canChangeVisibility?: boolean;
  /**
   * D2/D5: skupiny autora receptu, výchozí první. Prázdné = autor není v žádné skupině, recept může být jen soukromý.
   * Jedna skupina: přepínač „Jen já / <skupina>“ jako v D2 (group_id se neposílá). Víc skupin: výběr skupiny, posílá se group_id.
   */
  groups?: { id: number; name: string }[];
  /** skupina, která je vybraná pro skupinový recept (úpravy: skupina receptu); jinak první z `groups` */
  initialGroupId?: number | null;
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-heading text-[18px] font-semibold text-ink">
      {children}
    </h2>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <section className="space-y-5 rounded-sm bg-wash p-5 sm:p-7">
      {children}
    </section>
  );
}

const NAZEV_SKUPINY = "Název skupiny";

export function RecipeForm({ initialData, existingTags = [], canChangeVisibility = true, groups = [], initialGroupId = null }: RecipeFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialData?.id);

  const [title, setTitle] = useState(initialData?.title || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [ingredientsText, setIngredientsText] = useState(
    initialData?.ingredients ? formatIngredientsToText(initialData.ingredients) : ""
  );
  const [instructions, setInstructions] = useState(initialData?.instructions || "");
  const [tags, setTags] = useState<string[]>(() => tagKeys(initialData?.tags));
  const [tagInput, setTagInput] = useState("");
  const [servings, setServings] = useState<number>(initialData?.servings ?? 4);
  const [isFavorite, setIsFavorite] = useState<boolean>(initialData?.is_favorite ?? false);
  const [isPopping, setIsPopping] = useState(false);
  // D2: 'group' (staré 'public' se čte stejně) = členové skupiny autora; bez skupiny jen 'private'
  const [visibility, setVisibility] = useState<"private" | "group">(
    groups.length > 0 && (initialData?.visibility === "group" || initialData?.visibility === "public") ? "group" : "private"
  );
  // D5: vybraná skupina (jen když je autor ve víc skupinách)
  const [groupId, setGroupId] = useState<number | null>(
    groups.find((g) => g.id === initialGroupId)?.id ?? groups[0]?.id ?? null
  );
  const multiGroup = groups.length > 1;
  const groupName = groups.find((g) => g.id === groupId)?.name ?? groups[0]?.name ?? null;
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    initialData?.photo_key ? getPhotoUrl(initialData.photo_key) : null
  );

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

  const tagSuggestions = existingTags
    .filter((t) => !tags.includes(t))
    .filter((t) => (tagInput.trim() ? normalizeText(t).includes(normalizeText(tagInput)) : true))
    .slice(0, 8);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const vybrana = e.target.files?.[0];
    if (vybrana) {
      // HEIC z galerie iOS a velké fotky převede prohlížeč na menší JPEG (src/lib/pripravit-fotku.ts)
      const file = await pripravitFotku(vybrana);
      if (file.size > 10 * 1024 * 1024) {
        setErrorMessage("Fotka je příliš velká. Maximální povolená velikost je 10 MB.");
        return;
      }
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      setErrorMessage(null);
    }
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


    setIsSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("title", trimmedTitle);
      formData.append("description", description.trim());
      formData.append("ingredients", ingredientsText.trim());
      formData.append("instructions", instructions.trim());
      formData.append("tags", JSON.stringify(tags));
      formData.append("servings", String(servings));
      formData.append("is_favorite", String(isFavorite));
      // bez skupiny se viditelnost neposílá: server ji nemění (a soukromý recept zůstane soukromý)
      if (canChangeVisibility && groupName) {
        formData.append("visibility", visibility);
        if (multiGroup && visibility === "group" && groupId !== null) formData.append("group_id", String(groupId));
      }

      if (selectedFile) {
        formData.append("photo", selectedFile);
      }

      const url = isEditing ? `/api/recipes/${initialData!.id}` : "/api/recipes";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await chybaZOdpovedi(res, "Při ukládání receptu došlo k chybě."));
      }
      const data = await res.json();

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

  const backUrl = isEditing ? `/recepty/${initialData!.id}` : "/recepty";

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl space-y-8 pb-28 sm:pb-16">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href={backUrl}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-ink-2 transition-colors hover:text-green"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isEditing ? "Zpět na recept" : "Zpět na přehled"}</span>
        </Link>
        <h1 className="font-heading text-[26px] font-semibold leading-tight tracking-tight text-ink md:text-[32px]">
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
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="title">
                  Název receptu <span className="text-danger">*</span>
                </Label>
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
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="photo-input">
                Fotografie (nepovinná)
              </Label>
            </div>
            {/* Sestra 21. 12.: „povinná fotka neee“. Bez fotky server uloží obrázek s názvem receptu (RA4). */}
            <p className="text-base text-ink-3">
              {isEditing ? "Fotku můžete změnit." : "Bez fotky se ukáže obrázek s názvem receptu, fotku můžete přidat i později."}
            </p>
            {/* D6 (PRODUKCE.md 6.3, O4): práva k fotce */}
            <p className="text-base text-ink-3">Nahráním potvrzujete, že k fotce máte práva.</p>

            <div className="flex flex-col items-center justify-center rounded-sm border-2 border-dashed border-line bg-wash p-5">
              {previewUrl ? (
                <div className="relative aspect-4/3 w-full overflow-hidden rounded-sm bg-rule-strong">
                  <Image
                    src={previewUrl}
                    alt="Náhled fotografie"
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <ImageIcon className="mb-3 h-7 w-7 text-ink-3" />
                  <p className="text-base font-semibold text-ink">Vyberte fotku</p>
                  <p className="mt-1 text-base text-ink-3">nebo vyfoťte mobilem</p>
                </div>
              )}

              <label
                htmlFor="photo-input"
                className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-sm border-[1.5px] border-line bg-paper px-4 text-base font-semibold text-ink transition-colors hover:bg-rule-strong/30"
              >
                <Upload className="h-4 w-4" />
                <span>{previewUrl ? "Změnit fotografii" : "Vybrat fotografii"}</span>
                <input
                  id="photo-input"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="servings-input">Výchozí počet porcí</Label>
          <div className="flex items-center gap-3">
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
        <div className="space-y-2">
          <Label htmlFor="instructions">
            Postup přípravy <span className="text-danger">*</span>
          </Label>
          <p className="text-base text-ink-3">každý krok na nový řádek</p>
          <Textarea
            id="instructions"
            placeholder="Popište jednotlivé kroky přípravy..."
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={8}
            autoGrow
            className="leading-relaxed bg-paper"
            required
          />
        </div>
      </Section>

      {/* Štítky a sdílení */}
      <Section>
        <SectionHeading>Štítky a sdílení</SectionHeading>

        <div className="space-y-2">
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
                  {tagLabel(tag)}
                  <button
                    type="button"
                    onClick={() => removeTag(idx)}
                    className="-my-2 flex min-h-[44px] min-w-[44px] items-center justify-center text-ink-3 transition-colors hover:text-danger"
                    aria-label={`Odebrat štítek ${tagLabel(tag)}`}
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
              Přidat
            </Button>
          </div>

          {tagSuggestions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-base text-ink-3">
                {tagInput.trim() ? "Podobné štítky už existují" : "Použité štítky"}
              </p>
              <div className="flex flex-wrap gap-2">
                {tagSuggestions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => addTag(tag)}
                    className="inline-flex min-h-[44px] items-center rounded-sm border-[1.5px] border-line bg-paper px-3 text-base text-ink-2 transition-colors hover:border-green hover:text-green"
                  >
                    {tagLabel(tag)}
                  </button>
                ))}
              </div>
            </div>
          )}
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
        <Button type="submit" disabled={isSubmitting}>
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
        <Button type="submit" className="w-full" disabled={isSubmitting}>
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
