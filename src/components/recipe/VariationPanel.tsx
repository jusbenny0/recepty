"use client";

import { useState } from "react";
import { Edit3, ImagePlus, Plus, Trash2, X } from "lucide-react";
import type { Ingredient, IngredientChange, RecipeVariation, VariationChanges } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  recipeId: number;
  baseIngredients: Ingredient[];
  variations: RecipeVariation[];
  selectedId: number | null;
  canManage: boolean;
  onSelect: (id: number | null) => void;
  onChange: (items: RecipeVariation[]) => void;
}

const blank = (): VariationChanges => ({ version: 1, ingredients: [] });
const ingredientLabel = (item: Ingredient) => [item.amount, item.unit, item.name].filter(Boolean).join(" ");

export function VariationPanel({ recipeId, baseIngredients, variations, selectedId, canManage, onSelect, onChange }: Props) {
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
    if (photo) form.set("photo", photo);
    const existing = editing !== "new" && editing ? editing : null;
    const response = await fetch(existing ? `/api/recipes/${recipeId}/variations/${existing.id}` : `/api/recipes/${recipeId}/variations`, { method: existing ? "PATCH" : "POST", body: form });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setError(data.error || "Variaci se nepodařilo uložit"); return; }
    const next = existing ? variations.map((item) => item.id === data.id ? data : item) : [...variations, data];
    onChange(next); onSelect(data.id); setEditing(null);
  };

  const remove = async (variation: RecipeVariation) => {
    if (!window.confirm(`Smazat variaci „${variation.name}“?`)) return;
    const response = await fetch(`/api/recipes/${recipeId}/variations/${variation.id}`, { method: "DELETE" });
    if (!response.ok) { setError("Variaci se nepodařilo smazat"); return; }
    onChange(variations.filter((item) => item.id !== variation.id)); onSelect(null); setEditing(null);
  };

  return <section id="variace" className="scroll-mt-24 rounded-3xl border border-slate-200/70 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
    <div className="flex items-center justify-between gap-3"><div><h2 className="font-heading text-xl font-bold text-[#0f3653]">Variace</h2><p className="text-sm text-slate-500">Vyberte, jakou verzi receptu chcete připravit.</p></div>
      {canManage && <Button type="button" variant="outline" size="sm" onClick={() => openEditor()} className="gap-1.5"><Plus className="h-4 w-4" />Přidat</Button>}
    </div>
    <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Variace receptu">
      <button type="button" role="tab" aria-selected={selectedId === null} onClick={() => onSelect(null)} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${selectedId === null ? "bg-[#4ade80] text-[#0f3653] border-[#16a34a]" : "bg-white text-[#0f3653] border-slate-200"}`}>Základní recept</button>
      {variations.map((variation) => <button key={variation.id} type="button" role="tab" aria-selected={selectedId === variation.id} onClick={() => onSelect(variation.id)} className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold ${selectedId === variation.id ? "bg-[#4ade80] text-[#0f3653] border-[#16a34a]" : "bg-white text-[#0f3653] border-slate-200"}`}>{variation.name}</button>)}
    </div>
    {selected && <div className="rounded-2xl bg-[#f0fdf4] border border-[#16a34a]/20 p-4 space-y-3">
      <div className="flex justify-between gap-3"><div><h3 className="font-bold text-[#0f3653]">Co se změní</h3><p className="text-sm text-[#0f3653] whitespace-pre-wrap">{selected.description}</p></div>{canManage && <div className="flex shrink-0"><button type="button" onClick={() => openEditor(selected)} className="h-11 w-11 flex items-center justify-center text-[#15803d]" aria-label="Upravit variaci"><Edit3 className="h-4 w-4" /></button><button type="button" onClick={() => remove(selected)} className="h-11 w-11 flex items-center justify-center text-rose-600" aria-label="Smazat variaci"><Trash2 className="h-4 w-4" /></button></div>}</div>
      {selected.changes.ingredients.length > 0 && <ul className="space-y-2 text-sm">{selected.changes.ingredients.map((change, index) => <li key={index} className="flex gap-2 text-[#0f3653]">
        {change.type === "add" ? <><span aria-hidden>＋</span><span><strong>Přidat:</strong> {ingredientLabel(change.ingredient)}</span></> : change.type === "remove" ? <><span aria-hidden>−</span><span className="line-through"><strong>Odebrat:</strong> {change.name}</span></> : <><span aria-hidden>→</span><span><strong>Nahradit:</strong> {change.name} → {ingredientLabel(change.ingredient)}</span></>}
      </li>)}</ul>}
    </div>}
    {editing && <form onSubmit={save} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-4">
      <div className="flex items-center justify-between"><h3 className="font-bold text-[#0f3653]">{editing === "new" ? "Nová variace" : "Upravit variaci"}</h3><button type="button" onClick={() => setEditing(null)} aria-label="Zavřít"><X className="h-5 w-5" /></button></div>
      <label className="block text-sm font-semibold text-[#0f3653]">Název *<Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} className="mt-1" /></label>
      <label className="block text-sm font-semibold text-[#0f3653]">Co se změní *<Textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={3} className="mt-1" /></label>
      <details><summary className="cursor-pointer text-sm font-semibold text-[#15803d]">Strukturované změny surovin</summary><div className="mt-3 space-y-3">
        {changes.ingredients.map((change, index) => <div key={index} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"><div className="flex gap-2"><select className="h-10 rounded-lg border border-slate-200 px-2" value={change.type} onChange={(e) => { const type = e.target.value; const first = baseIngredients[0]?.name ?? ""; updateChange(index, type === "add" ? { type: "add", ingredient: { name: "", amount: "", unit: "" } } : type === "replace" ? { type: "replace", name: first, ingredient: { name: "", amount: "", unit: "" } } : { type: "remove", name: first }); }}><option value="add">Přidat</option><option value="remove">Odebrat</option><option value="replace">Nahradit</option></select><button type="button" onClick={() => setChanges((current) => ({ ...current, ingredients: current.ingredients.filter((_, i) => i !== index) }))} aria-label="Odebrat změnu"><Trash2 className="h-4 w-4 text-rose-600" /></button></div>
          {change.type !== "add" && <select className="h-10 w-full rounded-lg border border-slate-200 px-2" value={change.name} onChange={(e) => updateChange(index, { ...change, name: e.target.value })}>{baseIngredients.map((ingredient) => <option key={ingredient.name} value={ingredient.name}>{ingredient.name}</option>)}</select>}
          {change.type !== "remove" && <div className="grid grid-cols-3 gap-2"><Input placeholder="Množství" value={change.ingredient.amount} onChange={(e) => updateChange(index, { ...change, ingredient: { ...change.ingredient, amount: e.target.value } })} /><Input placeholder="Jednotka" value={change.ingredient.unit} onChange={(e) => updateChange(index, { ...change, ingredient: { ...change.ingredient, unit: e.target.value } })} /><Input placeholder="Surovina" required value={change.ingredient.name} onChange={(e) => updateChange(index, { ...change, ingredient: { ...change.ingredient, name: e.target.value } })} /></div>}
        </div>)}
        <Button type="button" variant="outline" size="sm" onClick={addChange}><Plus className="h-4 w-4" />Přidat změnu</Button>
      </div></details>
      <label className="block text-sm font-semibold text-[#0f3653]">Postup podle variace (volitelné)<Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} rows={4} className="mt-1" /></label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#15803d]"><ImagePlus className="h-4 w-4" />{photo ? photo.name : "Přidat fotku variace"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} /></label>
      {error && <p className="text-sm text-rose-600">{error}</p>}<Button type="submit" disabled={busy}>{busy ? "Ukládám…" : "Uložit variaci"}</Button>
    </form>}
  </section>;
}
