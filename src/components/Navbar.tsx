"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { tagLabel } from "@/lib/tag-labels";
import { CookingPot, Plus, LogOut, Shield, Dices, Tags, UserRound } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SidebarDrawer, SidebarRecipe } from "@/components/recipe/SidebarDrawer";
import { cn } from "@/lib/utils";
import { TabBar } from "@/components/ios/TabBar";
import { getPasswordResetRequestCount } from "@/app/actions/users";
import { hasVisibleRecipes } from "@/app/actions/recipes";
import { odhlasit } from "@/lib/odhlaseni";

// Na seznamu losujeme jen z receptů pod právě vybraným štítkem.
export const RecipeTagContext = createContext<[string | null, React.Dispatch<React.SetStateAction<string | null>>] | null>(null);

export function RecipeTagProvider({ children }: { children: React.ReactNode }) {
  const tag = useState<string | null>(null);
  return <RecipeTagContext.Provider value={tag}>{children}</RecipeTagContext.Provider>;
}

export interface NavbarUser {
  username?: string | null;
  displayUsername?: string | null;
  name?: string | null;
  isAdmin?: boolean | null;
}

interface NavbarProps {
  showAddButton?: boolean;
  user?: NavbarUser;
  /** Recepty pro sidebar „Obsah\" (otevíraný klikem na logo). */
  sidebarRecipes?: SidebarRecipe[];
  /** D5: popisek filtru skupinových receptů v postranním panelu (výchozí „Rodina“) */
  groupFilterLabel?: string;
  /** „Náhodný recept“ v liště. Na úzkém mobilu jen bez tlačítka Přidat (jinak není místo). Na /recepty je tlačítko u nadpisu. */
  showRandom?: boolean;
  /** Kostra při načítání (loading.tsx): přihlášení ještě neznáme, vpravo nic, ať přihlášený nevidí „Přihlásit“. */
  authPending?: boolean;
  /** Telefon: "tabs" = hlavička se značkou a spodní lišta, "bar" = jen spodní lišta (stránka má vlastní horní lištu),
   *  "none" = nic (detail a formulář jsou otevřené „nad“ seznamem). Počítač beze změny. */
  phone?: "tabs" | "bar" | "none";
}

export function Navbar({ showAddButton = true, user, sidebarRecipes, groupFilterLabel, showRandom = true, authPending = false, phone = "tabs" }: NavbarProps) {
  const tag = useContext(RecipeTagContext)?.[0];
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Správce: počet žádostí „Zapomněla jste heslo?“ jako značka u odkazu Správa.
  const [resetRequests, setResetRequests] = useState(0);
  const isAdmin = Boolean(user?.isAdmin);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    getPasswordResetRequestCount()
      .then((count) => {
        if (!cancelled) setResetRequests(count);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const hasContents = Boolean(sidebarRecipes?.length);

  // Stránky bez seznamu receptů se zeptají serveru, ať „Obsah“ bez receptů neukazují.
  const [noRecipes, setNoRecipes] = useState(false);
  const askForRecipes = Boolean(user) && sidebarRecipes === undefined && phone !== "none";
  useEffect(() => {
    if (!askForRecipes) return;
    let cancelled = false;
    hasVisibleRecipes()
      .then((has) => {
        if (!cancelled) setNoRecipes(!has);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [askForRecipes]);

  // „Obsah“ ze spodní lišty na jiné stránce: /recepty?obsah ho po načtení otevře.
  useEffect(() => {
    if (!hasContents || !new URLSearchParams(window.location.search).has("obsah")) return;
    window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- jednorázové otevření podle adresy
    setSidebarOpen(true);
  }, [hasContents]);

  const handleSignOut = async () => {
    try {
      await odhlasit();
    } catch (error) {
      console.error(error);
    }
  };

  const logoClassName =
    "flex min-h-[44px] items-center gap-2.5 font-heading text-lg font-semibold text-ink transition-opacity hover:opacity-80 sm:text-xl";

  // Malé akce v liště: ikona vždy s textem (N14). Na úzkém mobilu text pod ikonou, jinak vedle.
  const navActionClassName =
    "flex min-h-[48px] min-w-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-sm px-1.5 text-[13px] font-semibold leading-none text-ink-2 transition-colors hover:bg-paper hover:text-ink sm:flex-row sm:gap-2 sm:px-3 sm:text-base lg:whitespace-nowrap lg:px-1.5 xl:px-3";

  const logoMark = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-green">
      <CookingPot className="h-5 w-5 text-white" strokeWidth={1.75} />
    </span>
  );

  return (
    <>
      <header
        className={cn("sticky top-0 z-40 border-b border-rule bg-wash pt-safe bleed-x-safe", phone !== "tabs" && "max-sm:hidden")}
      >
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-2 px-4 sm:px-5 lg:px-10">
          {sidebarRecipes && sidebarRecipes.length > 0 ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={cn(logoClassName, "cursor-pointer lg:hidden")}
              aria-label="Otevřít obsah kuchařky"
              title="Obsah kuchařky"
            >
              {logoMark}
              <span className="max-[379px]:sr-only">Receptář</span>
            </button>
          ) : null}
          <Link href="/recepty" className={cn(logoClassName, hasContents && "max-lg:hidden")}>
            {logoMark}
            <span className="max-[379px]:sr-only">Receptář</span>
          </Link>

          <div className={cn("flex items-center gap-1 md:gap-2 lg:gap-1 xl:gap-2", user && "max-sm:hidden")}>
            {authPending ? null : user ? (
              <>
                {hasContents ? (
                  <button type="button" className={cn(navActionClassName, "max-lg:hidden")} onClick={() => setSidebarOpen(true)}>
                    Obsah
                  </button>
                ) : (
                  <Link href="/recepty?obsah" className={cn(navActionClassName, "max-lg:hidden")}>Obsah</Link>
                )}
                {/* Losování nesmí spustit prefetch. */}
                <a
                  href={tag ? `/recepty/nahodny?stitek=${encodeURIComponent(tag)}` : "/recepty/nahodny"}
                  className={cn(navActionClassName, !showRandom && "max-lg:hidden", showAddButton && "max-sm:hidden")}
                  title={tag ? `Náhodný recept se štítkem ${tagLabel(tag)}` : "Náhodný recept"}
                >
                  <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {/* Plný popis až na širokém displeji, ať se lišta s odkazem Účet vejde i na 640 px. */}
                  <span className="lg:hidden">Náhodný</span>
                  <span className="max-lg:hidden">Náhodný recept</span>
                </a>

                {user.isAdmin && (
                  <Link href="/admin" className={cn(navActionClassName, "relative")}>
                    <Shield className="h-5 w-5 shrink-0" />
                    <span>Správa</span>
                    {resetRequests > 0 && (
                      <span
                        className="nums absolute right-0 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-sm bg-green px-1 text-[13px] font-semibold leading-none text-white sm:static sm:ml-0.5"
                        title="Žádosti o nové heslo"
                      >
                        {resetRequests}
                        <span className="sr-only">{resetRequests === 1 ? " žádost" : resetRequests <= 4 ? " žádosti" : " žádostí"} o nové heslo</span>
                      </span>
                    )}
                  </Link>
                )}

                <Link href="/recepty/novy" className={cn(buttonVariants(), "gap-1.5 px-3 sm:px-5 lg:px-3 xl:px-5", !showAddButton && "max-lg:hidden")}>
                  <Plus className="h-5 w-5 stroke-[2.5]" />
                  <span className="hidden sm:inline">Přidat recept</span>
                  <span className="sm:hidden">Přidat</span>
                </Link>
                <Link href="/skupiny" className={cn(navActionClassName, "max-lg:hidden")}>Skupiny</Link>

                <Link href="/stitky" className={navActionClassName}><Tags className="size-5 shrink-0" aria-hidden/>Štítky</Link>
                <Link href="/ucet" className={navActionClassName} title="Můj účet">
                  <UserRound className="h-5 w-5 shrink-0" />
                  <span>Účet</span>
                </Link>

                {/* Na úzkém mobilu se do lišty nevejde i Účet; Odhlásit je tam na stránce Můj účet. */}
                <button type="button" onClick={handleSignOut} className={cn(navActionClassName, "max-sm:hidden lg:hidden")}>
                  <LogOut className="h-5 w-5 shrink-0" />
                  <span>Odhlásit</span>
                </button>
              </>
            ) : (
              <Link href="/login">
                <Button variant="outline" size="default">
                  Přihlásit
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      {phone !== "none" && (user || authPending) && (
        <TabBar isAdmin={isAdmin} badge={resetRequests} empty={sidebarRecipes ? sidebarRecipes.length === 0 : noRecipes} onContents={hasContents ? () => setSidebarOpen(true) : undefined} />
      )}

      {/* Vysouvací Obsah — MIMO header (backdrop-blur na headeru vytváří containing block
          pro position:fixed, což rozbilo layout draweru) */}
      {sidebarRecipes && sidebarRecipes.length > 0 && (
        <SidebarDrawer
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          recipes={sidebarRecipes}
          groupFilterLabel={groupFilterLabel}
        />
      )}
    </>
  );
}
