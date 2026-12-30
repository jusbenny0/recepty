"use client";

import React from "react";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Image as ImageIcon, Loader2, Star, Trash2, Upload } from "lucide-react";
import { MAX_FOTEK } from "@/lib/photo-utils";
import { cn } from "@/lib/utils";

export interface PhotoItem {
  id: string;
  /** klíč na serveru; null = fotka se teprve nahraje */
  key: string | null;
  file: File | null;
  url: string;
  thumbUrl: string;
  error?: string;
}

interface PhotosFieldProps {
  items: PhotoItem[];
  selectedId: string | null;
  /** zástupný obrázek receptu bez fotky */
  placeholderUrl: string | null;
  preparing: boolean;
  disabled: boolean;
  onSelect: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onAdd: (files: File[]) => void;
}

const AKCE =
  "inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border-[1.5px] border-line bg-paper px-1 text-center text-base font-semibold leading-tight text-ink transition-colors hover:bg-rule-strong/30 disabled:pointer-events-none disabled:opacity-40";

/** Fotky receptu ve formuláři: velký náhled vybrané, miniatury v pořadí a akce pro vybranou. První je hlavní. */
export function PhotosField({ items, selectedId, placeholderUrl, preparing, disabled, onSelect, onMove, onRemove, onAdd }: PhotosFieldProps) {
  const index = Math.max(0, items.findIndex((p) => p.id === selectedId));
  const selected = items[index] ?? null;
  const several = items.length > 1;
  const full = items.length >= MAX_FOTEK;
  const previewUrl = selected?.url ?? placeholderUrl;

  return (
    <div className="flex flex-col items-center justify-center rounded-sm border-2 border-dashed border-line bg-wash p-3">
      {previewUrl ? (
        <div className="relative aspect-4/3 w-full overflow-hidden rounded-sm bg-rule-strong max-sm:max-w-52">
          <Image src={previewUrl} alt="Náhled fotografie" fill className="object-cover" unoptimized />
          {several && (
            <span className="nums absolute bottom-2 left-2 rounded-sm bg-black/65 px-2 py-0.5 text-base font-semibold text-white">
              {index === 0 ? "Hlavní fotka" : `Fotka ${index + 1} z ${items.length}`}
            </span>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-6 text-center">
          <ImageIcon className="mb-3 h-7 w-7 text-ink-3" />
          <p className="text-base font-semibold text-ink">Vyberte fotky</p>
          <p className="mt-1 text-base text-ink-3">nebo vyfoťte mobilem</p>
        </div>
      )}

      {selected?.error && <p className="mt-2 w-full text-base text-danger">{selected.error}</p>}

      {several && (
        <ul className="mt-2 grid w-full grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-1.5">
          {items.map((photo, i) => (
            <li key={photo.id}>
              <button
                type="button"
                onClick={() => onSelect(photo.id)}
                aria-pressed={i === index}
                aria-label={`Fotka ${i + 1}${i === 0 ? ", hlavní" : ""}${photo.error ? ", nenahrála se" : ""}`}
                className={cn(
                  "relative block aspect-square w-full cursor-pointer overflow-hidden rounded-sm border-2 bg-rule-strong",
                  photo.error ? "border-danger" : i === index ? "border-green" : "border-transparent"
                )}
              >
                <Image src={photo.thumbUrl} alt="" fill className="object-cover" unoptimized />
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div className="mt-2 grid w-full grid-cols-2 gap-1.5">
          {several && (
            <>
              <button type="button" className={AKCE} disabled={disabled || index === 0} onClick={() => onMove(index, index - 1)}>
                <ArrowLeft className="h-4 w-4 shrink-0" />
                Vlevo
              </button>
              <button type="button" className={AKCE} disabled={disabled || index === items.length - 1} onClick={() => onMove(index, index + 1)}>
                <ArrowRight className="h-4 w-4 shrink-0" />
                Vpravo
              </button>
              <button type="button" className={AKCE} disabled={disabled || index === 0} onClick={() => onMove(index, 0)}>
                <Star className="h-4 w-4 shrink-0" />
                Jako hlavní
              </button>
            </>
          )}
          <button type="button" className={cn(AKCE, !several && "col-span-2")} disabled={disabled} onClick={() => onRemove(index)}>
            <Trash2 className="h-4 w-4 shrink-0" />
            Odebrat
          </button>
        </div>
      )}

      <label
        htmlFor="photo-input"
        className={cn(
          "mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-sm border-[1.5px] border-line bg-paper px-4 text-base font-semibold text-ink transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-leaf",
          full || disabled || preparing ? "opacity-50" : "cursor-pointer hover:bg-rule-strong/30"
        )}
      >
        {preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        <span>{items.length > 0 ? "Přidat fotky" : "Vybrat fotky"}</span>
        <input
          id="photo-input"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={full || disabled || preparing}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            // stejnou fotku jde po odebrání vybrat znovu
            e.target.value = "";
            if (files.length > 0) onAdd(files);
          }}
        />
      </label>
      {items.length > 0 && (
        <p className="nums mt-1 text-base text-ink-3">
          {items.length} / {MAX_FOTEK}
        </p>
      )}
    </div>
  );
}
