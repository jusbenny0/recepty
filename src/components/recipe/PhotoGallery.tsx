"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GalleryPhoto {
  src: string;
  /** řádek pod fotkou (autor a licence, název varianty) */
  caption?: React.ReactNode;
}

const TLACITKO =
  "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm px-2 text-base font-semibold transition-colors disabled:opacity-40";

/** Vodorovný pás fotek: přejetí prstem řeší prohlížeč (scroll snap). */
function Pas({
  ref,
  photos,
  alt,
  index,
  onIndex,
  onOpen,
  contain = false,
  className,
}: {
  ref: React.Ref<HTMLDivElement>;
  photos: GalleryPhoto[];
  alt: string;
  index: number;
  onIndex: (i: number) => void;
  onOpen?: () => void;
  contain?: boolean;
  className?: string;
}) {
  return (
    <div
      ref={ref}
      onScroll={(e) => {
        const el = e.currentTarget;
        if (el.clientWidth > 0) onIndex(Math.round(el.scrollLeft / el.clientWidth));
      }}
      className={cn("flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]", className)}
    >
      {photos.map((photo, i) => {
        const obrazek = (
          <Image
            src={photo.src}
            alt={`${alt}, fotka ${i + 1} z ${photos.length}`}
            fill
            priority={i === 0 && !contain}
            className={contain ? "object-contain" : "object-cover"}
            unoptimized
          />
        );
        return onOpen ? (
          <button
            key={photo.src}
            type="button"
            onClick={onOpen}
            tabIndex={i === index ? 0 : -1}
            aria-label={`Fotka ${i + 1} z ${photos.length} na celou obrazovku`}
            className="relative h-full w-full shrink-0 cursor-pointer snap-center snap-always"
          >
            {obrazek}
          </button>
        ) : (
          <div key={photo.src} className="relative h-full w-full shrink-0 snap-center snap-always">
            {obrazek}
          </div>
        );
      })}
    </div>
  );
}

/** Dvě a víc fotek receptu: přejetí prstem, počet a zobrazení na celou obrazovku. */
export function PhotoGallery({ photos, alt }: { photos: GalleryPhoto[]; alt: string }) {
  const [index, setIndex] = useState(0);
  const pas = useRef<HTMLDivElement>(null);
  const celyPas = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const aktualni = Math.min(index, photos.length - 1);

  const posunout = (el: HTMLDivElement | null, i: number) => {
    if (!el) return;
    el.scrollLeft = i * el.clientWidth;
  };
  const jit = (el: HTMLDivElement | null, i: number) => {
    const cil = Math.max(0, Math.min(photos.length - 1, i));
    setIndex(cil);
    posunout(el, cil);
  };
  const otevrit = () => {
    dialog.current?.showModal();
    posunout(celyPas.current, aktualni);
  };
  const pocet = `${aktualni + 1} / ${photos.length}`;

  return (
    <div className="min-w-0">
      <div className="relative aspect-4/3 w-full overflow-hidden rounded-sm bg-wash">
        <Pas
          ref={pas}
          photos={photos}
          alt={alt}
          index={aktualni}
          onIndex={(i) => !dialog.current?.open && setIndex(i)}
          onOpen={otevrit}
          className="h-full"
        />
        <span className="nums pointer-events-none absolute bottom-2 right-2 rounded-sm bg-black/65 px-2 py-0.5 text-base font-semibold text-white">
          {pocet}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-ink-2 print:hidden">
        <button type="button" className={cn(TLACITKO, "hover:text-green")} onClick={() => jit(pas.current, aktualni - 1)} disabled={aktualni === 0}>
          <ChevronLeft className="h-4 w-4" />
          Předchozí
        </button>
        <button type="button" className={cn(TLACITKO, "hover:text-green")} onClick={otevrit}>
          <Maximize2 className="h-4 w-4" />
          Zvětšit
        </button>
        <button type="button" className={cn(TLACITKO, "hover:text-green")} onClick={() => jit(pas.current, aktualni + 1)} disabled={aktualni === photos.length - 1}>
          Další
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      {photos[aktualni].caption}

      <dialog
        ref={dialog}
        aria-label="Fotky receptu"
        onClose={() => posunout(pas.current, aktualni)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") jit(celyPas.current, aktualni - 1);
          if (e.key === "ArrowRight") jit(celyPas.current, aktualni + 1);
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white"
      >
        <div className="flex h-full flex-col pt-safe pb-safe">
          <div className="flex items-center justify-between gap-3 px-4 py-1">
            <span className="nums text-base font-semibold" aria-live="polite">
              {pocet}
            </span>
            <button type="button" className={TLACITKO} onClick={() => dialog.current?.close()}>
              <X className="h-5 w-5" />
              Zavřít
            </button>
          </div>
          <Pas
            ref={celyPas}
            photos={photos}
            alt={alt}
            index={aktualni}
            onIndex={(i) => dialog.current?.open && setIndex(i)}
            contain
            className="min-h-0 flex-1"
          />
          <div className="flex items-center justify-between gap-2 px-4 py-1">
            <button type="button" className={TLACITKO} onClick={() => jit(celyPas.current, aktualni - 1)} disabled={aktualni === 0}>
              <ChevronLeft className="h-4 w-4" />
              Předchozí
            </button>
            <button type="button" className={TLACITKO} onClick={() => jit(celyPas.current, aktualni + 1)} disabled={aktualni === photos.length - 1}>
              Další
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
