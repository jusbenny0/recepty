"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /**
   * Pole roste s textem (nejméně `rows` řádků), takže se na mobilu neposouvá
   * pole uvnitř stránky (bez ručního tažení za roh).
   */
  autoGrow?: boolean;
};

// Pole: varianta B "Čerstvá bylinka" — zaoblené rohy, žádné ostré hrany.
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, autoGrow = false, ...props }, ref) => {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    const setRefs = React.useCallback(
      (el: HTMLTextAreaElement | null) => {
        innerRef.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      },
      [ref]
    );

    React.useLayoutEffect(() => {
      const el = innerRef.current;
      if (!autoGrow || !el) return;
      const fit = () => {
        // „auto“ pole na okamžik zkrátí a prohlížeč by posunul stránku: pozici vrátit
        const scrollY = window.scrollY;
        el.style.height = "auto";
        const borders = el.offsetHeight - el.clientHeight;
        el.style.height = `${el.scrollHeight + borders}px`;
        if (window.scrollY !== scrollY) window.scrollTo({ top: scrollY, behavior: "instant" });
      };
      fit();
      // šířka (otočení telefonu, okno) mění zalomení řádků
      let lastWidth = el.clientWidth;
      const onResize = () => {
        if (el.clientWidth !== lastWidth) {
          lastWidth = el.clientWidth;
          fit();
        }
      };
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }, [autoGrow, props.value]);

    return (
      <textarea
        className={cn(
          "flex min-h-[96px] w-full rounded-sm border-[1.5px] border-line bg-paper px-4 py-3 text-base leading-relaxed text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-leaf focus-visible:border-green disabled:cursor-not-allowed disabled:opacity-50 transition-colors",
          autoGrow && "resize-none overflow-hidden",
          className
        )}
        ref={setRefs}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";
