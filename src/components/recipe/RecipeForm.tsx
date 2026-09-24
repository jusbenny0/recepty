"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Upload, ArrowLeft, Loader2, Image as ImageIcon, Heart, X, AlertTriangle, Lock, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Ingredient } from "@/db/schema";
import { formatIngredientsToText } from "@/lib/ingredients";
import { getPhotoUrl } from "@/lib/photo-utils";
import { getTagColor } from "@/lib/tag-colors";
import { cn } from "@/lib/utils";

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
}

export function RecipeForm({ initialData }: RecipeFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialData?.id);

  const [title, setTitle] = useState(initialData?.title || "");
  const [description, setDescription] = useState(initialData?.description || "");
  const [ingredientsText, setIngredientsText] = useState(
    initialData?.ingredients ? formatIngredientsToText(initialData.ingredients) : ""
  );
  const [instructions, setInstructions] = useState(initialData?.instructions || "");
  const [tags, setTags] = useState<string[]>(initialData?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [servings, setServings] = useState<number>(initialData?.servings ?? 4);
  const [isFavorite, setIsFavorite] = useState<boolean>(initialData?.is_favorite ?? false);
  const [isPopping, setIsPopping] = useState(false);
  const [visibility, setVisibility] = useState<"private" | "public">(
    initialData?.visibility === "public" ? "public" : "private"
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    initialData?.photo_key ? getPhotoUrl(initialData.photo_key) : null
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const addTag = (text: string) => {
    const trimmed = text.trim().toLowerCase().replace(/^#+/, "");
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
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

    if (!instructions.trim()) {
      setErrorMessage("Vyplňte prosím postup přípravy.");
      return;
    }

    if (!isEditing && !selectedFile) {
      setErrorMessage("K novému receptu je nutné nahrát fotografii.");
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
      formData.append("visibility", visibility);

      if (selectedFile) {
        formData.append("photo", selectedFile);
      }

      const url = isEditing ? `/api/recipes/${initialData!.id}` : "/api/recipes";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Při ukládání receptu došlo k chybě.");
      }

      router.push(`/recepty/${data.id}`);
      router.refresh();
    } catch (err) {
      console.error(err);
      setErrorMessage(
        err instanceof Error ? err.message : "Při ukládání došlo k nečekané chybě"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const backUrl = isEditing ? `/recepty/${initialData!.id}` : "/recepty";

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl mx-auto pb-16">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href={backUrl}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#0f3653] min-h-[44px] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isEditing ? "Zpět na recept" : "Zpět na přehled"}</span>
        </Link>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0f3653]">
          {isEditing ? "Upravit recept" : "Nový recept"}
        </h1>
      </div>

      {errorMessage && (
        <div className="flex items-start gap-3 rounded-2xl bg-red-50 p-4 border border-red-200 text-sm font-medium text-red-700 shadow-xs">
          <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Form Card */}
      <div className="rounded-3xl border border-slate-200/70 bg-white p-4 sm:p-6 md:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
        {/* Photo Upload Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="photo-input" className="text-sm font-semibold">
              Fotografie pokrmu {isEditing ? "(volitelná změna)" : "(povinná)"}
            </Label>
            <span className="text-xs text-slate-400">JPEG, PNG, WebP do 10 MB</span>
          </div>

          <div className="mt-1 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-5 sm:p-6 transition-colors hover:border-[#16a34a] bg-slate-50/50">
            {previewUrl ? (
              <div className="relative aspect-4/3 w-full max-w-md overflow-hidden rounded-2xl bg-slate-100 shadow-xs">
                <Image
                  src={previewUrl}
                  alt="Náhled fotografie"
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-6 text-center text-slate-500">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20 mb-3">
                  <ImageIcon className="h-7 w-7" />
                </span>
                <p className="text-sm font-semibold text-[#0f3653]">
                  Vyberte fotku nebo vyfoťte mobilem
                </p>
                <p className="text-xs text-slate-400 mt-1">Obrázek se automaticky optimalizuje do WebP</p>
              </div>
            )}

            <label
              htmlFor="photo-input"
              className="mt-4 inline-flex items-center gap-2 cursor-pointer rounded-xl bg-white border border-slate-200 px-4 py-2.5 text-sm font-semibold text-[#0f3653] hover:bg-slate-50 shadow-xs transition-colors min-h-[44px] active:scale-[0.98]"
            >
              <Upload className="h-4 w-4" />
              <span>{previewUrl ? "Změnit fotografii" : "Vybrat fotografii"}</span>
              <input
                id="photo-input"
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={handleFileChange}
              />
            </label>
          </div>
        </div>

        {/* Title & Favorite */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="title" className="text-sm font-semibold">
              Název receptu <span className="text-red-500">*</span>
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
                "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border min-h-[44px] cursor-pointer active:scale-[0.98]",
                isFavorite
                  ? "bg-rose-50 border-rose-200 text-rose-600 shadow-xs"
                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
              title={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
            >
              <Heart
                className={cn(
                  "h-3.5 w-3.5 transition-colors",
                  isFavorite ? "fill-[#f43f5e] text-[#f43f5e]" : "text-slate-400 hover:text-[#f43f5e]",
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

        {/* Description */}
        <div className="space-y-2">
          <Label htmlFor="description" className="text-sm font-semibold">
            Krátký popis / úvod <span className="text-slate-400 font-normal">(volitelný)</span>
          </Label>
          <Textarea
            id="description"
            placeholder="např. Osvědčený rodinný recept podle babičky, omáčka z pečené kořenové zeleniny..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />
        </div>

        {/* Servings Stepper */}
        <div className="space-y-2">
          <Label htmlFor="servings-input" className="text-sm font-semibold">
            Výchozí počet porcí
          </Label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setServings((prev) => Math.max(1, prev - 1))}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 font-bold text-lg select-none cursor-pointer"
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
              className="w-20 text-center font-bold text-base"
            />
            <button
              type="button"
              onClick={() => setServings((prev) => prev + 1)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95 font-bold text-lg select-none cursor-pointer"
              aria-label="Zvýšit porce"
            >
              +
            </button>
            <span className="text-sm font-medium text-slate-500">
              {servings === 1 ? "porce" : servings < 5 ? "porce" : "porcí"}
            </span>
          </div>
        </div>

        {/* Visibility Selector */}
        <div className="space-y-2">
          <Label className="text-sm font-semibold text-[#0f3653]">
            Viditelnost receptu
          </Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setVisibility("private")}
              className={cn(
                "flex items-start gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98]",
                visibility === "private"
                  ? "border-[#16a34a] bg-[#f0fdf4] ring-2 ring-[#16a34a]/20"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              )}
            >
              <Lock
                className={cn(
                  "h-5 w-5 mt-0.5 shrink-0",
                  visibility === "private" ? "text-[#16a34a]" : "text-slate-400"
                )}
              />
              <div>
                <div
                  className={cn(
                    "text-sm font-bold",
                    visibility === "private" ? "text-[#0f3653]" : "text-slate-700"
                  )}
                >
                  Soukromý recept
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Viditelný pouze pro vás
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setVisibility("public")}
              className={cn(
                "flex items-start gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98]",
                visibility === "public"
                  ? "border-[#16a34a] bg-[#f0fdf4] ring-2 ring-[#16a34a]/20"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              )}
            >
              <Globe
                className={cn(
                  "h-5 w-5 mt-0.5 shrink-0",
                  visibility === "public" ? "text-[#16a34a]" : "text-slate-400"
                )}
              />
              <div>
                <div
                  className={cn(
                    "text-sm font-bold",
                    visibility === "public" ? "text-[#0f3653]" : "text-slate-700"
                  )}
                >
                  Veřejný recept
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Viditelný pro všechny přihlášené uživatele
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Tags (Chips) */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="tag-input" className="text-sm font-semibold">
              Kategorie a štítky
            </Label>
            <span className="text-xs text-slate-400">Enter nebo čárka pro vložení</span>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200">
              {tags.map((tag, idx) => {
                const tagStyle = getTagColor(tag);
                return (
                  <span
                    key={idx}
                    className={cn(
                      "inline-flex items-center gap-1.5 pl-3 pr-1 py-1 rounded-full text-xs font-semibold border shadow-xs",
                      tagStyle.bg,
                      tagStyle.text,
                      tagStyle.border
                    )}
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeTag(idx)}
                      className="min-h-[44px] min-w-[44px] -my-2 flex items-center justify-center rounded-full cursor-pointer text-slate-400 hover:text-red-500 transition-colors"
                      aria-label={`Odebrat štítek ${tag}`}
                    >
                      <X className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                  </span>
                );
              })}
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
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => addTag(tagInput)}
              className="shrink-0 font-semibold min-h-[44px]"
              disabled={!tagInput.trim()}
            >
              Přidat
            </Button>
          </div>
        </div>

        {/* Ingredients */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="ingredients" className="text-sm font-semibold">
              Ingredience <span className="text-red-500">*</span>
            </Label>
            <span className="text-xs text-slate-400">1 řádek = 1 surovina</span>
          </div>
          <p className="text-xs text-slate-500">
            Zapisujte přirozeně, např. „500 g hladké mouky“, „2 ks vajec“, „špetka soli“.
          </p>
          <Textarea
            id="ingredients"
            placeholder={"500 g hladké mouky\n2 ks vajec\n250 ml mléka\nšpetka soli"}
            value={ingredientsText}
            onChange={(e) => setIngredientsText(e.target.value)}
            rows={6}
            className="font-mono text-sm leading-relaxed"
            required
          />
        </div>

        {/* Instructions */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="instructions" className="text-sm font-semibold">
              Postup přípravy <span className="text-red-500">*</span>
            </Label>
            <span className="text-xs text-slate-400">Jednotlivé kroky oddělte odstavci</span>
          </div>
          <Textarea
            id="instructions"
            placeholder="Popište jednotlivé kroky přípravy..."
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={8}
            className="leading-relaxed"
            required
          />
        </div>

        {/* Single primary CTA + Outline cancel */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <Link href={backUrl} className="w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto min-h-[44px]"
              disabled={isSubmitting}
            >
              Zrušit
            </Button>
          </Link>
          <Button
            type="submit"
            size="lg"
            className="w-full sm:w-auto font-bold px-8 shadow-xs min-h-[44px]"
            disabled={isSubmitting}
          >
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
      </div>
    </form>
  );
}
