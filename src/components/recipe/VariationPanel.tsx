"use client";

import { useState } from "react";
import { jeNadpis } from "@/lib/ingredients";
import { Edit3, ImagePlus, Plus, Trash2, X } from "lucide-react";
import type { Ingredient, IngredientChange, RecipeVariation, VariationChanges } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { chybaZOdpovedi, pripravitFotku } from "@/lib/pripravit-fotku";

interface Props {
  recipeId: number;
  baseIngredients: Ingredient[];
  variations: RecipeVariation[];
  selectedId: number | null;
  canManage: boolean;
  onSelect: (id: number | null) => void;
  onChange: (items: RecipeVariation[]) => void;
  /** Krátké zvýraznění po příchodu z karty (deep-link #variace). */
  highlight?: boolean;
}

const blank = (): VariationChanges => ({ version: 1, ingredients: [] });
const ingredientLabel = (item: Ingredient) => [item.amount, item.unit, item.name].filter(Boolean).join(" ");

export function VariationPanel({ recipeId, baseIngredients: vsechnySuroviny, variations, selectedId, canManage, onSelect, onChange, highlight = false }: Props) {
  // nadpisy skupin (Těsto:, Krém:) nejdou odebrat ani nahradit; stejný název ve dvou skupinách jen jednou
  const baseIngredients = vsechnySuroviny.filter((ing, i, all) => !jeNadpis(ing) && all.findIndex((x) => x.name === ing.name) === i);
  const selected = variations.find((item) => item.id === selectedId) ?? null;
  const [editing, setEditing] = useState<RecipeVariation | "new" | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [changes, setChanges] = useState<VariationChanges>(blank());
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const openEditor = (variation?: RecipeVariation) => {
    setEditing(variation ?? "new"); setName(variation?.name ?? ""); setDescription(variation?.description ?? "");
    setInstructions(variation?.instructions_override ?? ""); setChanges(variation?.changes ?? blank()); setPhoto(null); setError("");
  };
  const updateChange = (index: number, next: IngredientChange) => setChanges((current) => ({ ...current, ingredients: current.ingredients.map((item, i) => i === index ? next : item) }));
  const addChange = () => setChanges((current) => ({ ...current, ingredients: [...current.ingredients, { type: "remove", name: baseIngredients[0]?.name ?? "" }] }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    const form = new FormData(); form.set("name", name); form.set("description", description); form.set("instructions_override", instructions); form.set("changes", JSON.stringify(changes));
    if (photo) form.set("photo", await pripravitFotku(photo));
    const existing = editing !== "new" && editing ? editing : null;
    const response = await fetch(existing ? `/api/recipes/${recipeId}/variations/${existing.id}` : `/api/recipes/${recipeId}/variations`, { method: existing ? "PATCH" : "POST", body: form });
    if (!response.ok) { setError(await chybaZOdpovedi(response, "Variaci se nepodařilo uložit")); setBusy(false); return; }
    const data = await response.json(); setBusy(false);
    const next = existing ? variations.map((item) => item.id === data.id ? data : item) : [...variations, data];
    onChange(next); onSelect(data.id); setEditing(null);
  };

  const remove = async (variation: RecipeVariation) => {
    if (!window.confirm(`Smazat variaci „${variation.name}“?`)) return;
    const response = await fetch(`/api/recipes/${recipeId}/variations/${variation.id}`, { method: "DELETE" });
    if (!response.ok) { setError("Variaci se nepodařilo smazat"); return; }
    onChange(variations.filter((item) => item.id !== variation.id)); onSelect(null); setEditing(null);
  };

  return (
    <section
      id="variace"
      className={cn(
        "scroll-mt-24 space-y-4 transition-colors duration-500",
        highlight && "rounded-sm bg-wash p-4"
      )}
    >
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Variace receptu">
        <button
          type="button"
          role="tab"
          aria-selected={selectedId === null}
          onClick={() => onSelect(null)}
          className={cn(
            "min-h-[44px] cursor-pointer rounded-sm border-[1.5px] px-4 text-base font-semibold transition-colors",
            selectedId === null
              ? "border-green bg-green text-white"
              : "border-line bg-wash text-ink hover:bg-rule-strong"
          )}
        >
          Základní
        </button>
        {variations.map((variation) => (
          <button
            key={variation.id}
            type="button"
            role="tab"
            aria-selected={selectedId === variation.id}
            onClick={() => onSelect(variation.id)}
            className={cn(
              "min-h-[44px] cursor-pointer rounded-sm border-[1.5px] px-4 text-base font-semibold transition-colors",
              selectedId === variation.id
                ? "border-green bg-green text-white"
                : "border-line bg-wash text-ink hover:bg-rule-strong"
            )}
          >
            {variation.name}
          </button>
        ))}
        {canManage && (
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-sm px-4 text-base font-semibold text-ink-3 hover:text-green"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Přidat variaci</span>
          </button>
        )}
      </div>

      {selected && (
        <div className="flex items-start justify-between gap-3 px-1">
          <p className="text-base text-ink-2">{selected.description}</p>
          {canManage && (
            <div className="flex shrink-0">
              <button type="button" onClick={() => openEditor(selected)} className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-3 hover:text-green" aria-label="Upravit variaci">
                <Edit3 className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => remove(selected)} className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-3 hover:text-danger" aria-label="Smazat variaci">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {selected && selected.changes.ingredients.length > 0 && (
        <ul className="space-y-1 px-1 text-base text-ink-2">
          {selected.changes.ingredients.map((change, index) => (
            <li key={index} className="flex gap-2">
              {change.type === "add" ? (
                <><span aria-hidden>＋</span><span><strong className="font-semibold text-ink">Přidat:</strong> {ingredientLabel(change.ingredient)}</span></>
              ) : change.type === "remove" ? (
                <><span aria-hidden>－</span><span className="line-through"><strong className="font-semibold text-ink">Odebrat:</strong> {change.name}</span></>
              ) : (
                <><span aria-hidden>→</span><span><strong className="font-semibold text-ink">Nahradit:</strong> {change.name} → {ingredientLabel(change.ingredient)}</span></>
              )}
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <form onSubmit={save} className="space-y-4 rounded-sm bg-wash p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-lg font-semibold text-ink">{editing === "new" ? "Nová variace" : "Upravit variaci"}</h3>
            <button type="button" onClick={() => setEditing(null)} aria-label="Zavřít" className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-3 hover:text-ink">
              <X className="h-5 w-5" />
            </button>
          </div>
          <label className="block text-base font-semibold text-ink">Název *<Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} className="mt-1" /></label>
          <label className="block text-base font-semibold text-ink">Co se změní *<Textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={3} className="mt-1" /></label>
          <details>
            <summary className="cursor-pointer text-base font-semibold text-green">Strukturované změny surovin</summary>
            <div className="mt-3 space-y-3">
              {changes.ingredients.map((change, index) => (
                <div key={index} className="space-y-2 rounded-sm bg-paper p-3">
                  <div className="flex gap-2">
                    <select
                      className="h-10 rounded-sm border-[1.5px] border-line px-3"
                      value={change.type}
                      onChange={(e) => {
                        const type = e.target.value;
                        const first = baseIngredients[0]?.name ?? "";
                        updateChange(index, type === "add" ? { type: "add", ingredient: { name: "", amount: "", unit: "" } } : type === "replace" ? { type: "replace", name: first, ingredient: { name: "", amount: "", unit: "" } } : { type: "remove", name: first });
                      }}
                    >
                      <option value="add">Přidat</option>
                      <option value="remove">Odebrat</option>
                      <option value="replace">Nahradit</option>
                    </select>
                    <button type="button" onClick={() => setChanges((current) => ({ ...current, ingredients: current.ingredients.filter((_, i) => i !== index) }))} aria-label="Odebrat změnu" className="flex h-10 w-10 items-center justify-center rounded-sm text-danger">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {change.type !== "add" && (
                    <select className="h-10 w-full rounded-sm border-[1.5px] border-line px-3" value={change.name} onChange={(e) => updateChange(index, { ...change, name: e.target.value })}>
                      {baseIngredients.map((ingredient) => <option key={ingredient.name} value={ingredient.name}>{ingredient.name}</option>)}
                    </select>
                  )}
                  {change.type !== "remove" && (
                    <div className="grid grid-cols-3 gap-2">
                      <Input placeholder="Množství" value={change.ingredient.amount} onChange={(e) => updateChange(index, { ...change, ingredient: { ...change.ingredient, amount: e.target.value } })} />
                      <Input placeholder="Jednotka" value={change.ingredient.unit} onChange={(e) => updateChange(index, { ...change, ingredient: { ...change.ingredient, unit: e.target.value } })} />
                      <Input placeholder="Surovina" required value={change.ingredient.name} onChange={(e) => updateChange(index, { ...change, ingredient: { ...change.ingredient, name: e.target.value } })} />
                    </div>
                  )}
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addChange}><Plus className="h-4 w-4" />Přidat změnu</Button>
            </div>
          </details>
          <label className="block text-base font-semibold text-ink">Postup podle variace (volitelné)<Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4} className="mt-1" /></label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-semibold text-green">
            <ImagePlus className="h-4 w-4" />{photo ? photo.name : "Přidat fotku variace"}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
          {/* D6 (PRODUKCE.md 6.3, O4): práva k fotce */}
          <p className="-mt-2 text-[14px] text-ink-3">Nahráním potvrzujete, že k fotce máte práva.</p>
          {error && <p className="text-base text-danger">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Ukládám…" : "Uložit variaci"}</Button>
        </form>
      )}
    </section>
  );
}
