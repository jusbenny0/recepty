"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import { Search, X, Heart, Dices, CookingPot, Check, Tags, ChevronDown } from "lucide-react";
import { RecipeTagContext } from "@/components/Navbar";
import { RecipeCard, RecipeCardItem } from "@/components/recipe/RecipeCard";
import { nastavZvukMinutky } from "@/lib/timers-store";
import { TimerBar } from "@/components/recipe/TimerBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, compareRecipeTitles, normalizeText } from "@/lib/utils";
import { tagKey, tagKeys, tagLabel } from "@/lib/tag-labels";
import { TopBar, topBarButtonClassName } from "@/components/ios/TopBar";
import { Segmented } from "@/components/ios/Segmented";
import { Sheet } from "@/components/ios/Sheet";

import { BulkTag, Tile, toggle } from "@/app/stitky/RecipeSelection";
import type { Tag, tagChoices, visibleSections } from "@/lib/stitky";

interface RecipeGridProps {
  timerSound?: boolean;
  sections?: Awaited<ReturnType<typeof visibleSections>>;
  tags?: Tag[];
  choices?: Awaited<ReturnType<typeof tagChoices>>;
  initialRecipes: RecipeCardItem[];
  currentUserId?: string | null;
  /** Nadpis stránky; vpravo od něj se vykreslí tlačítko „Náhodný recept“ (respektuje zvolený štítek). */
  heading?: React.ReactNode;
}

// Filtry seznamu (hledání, štítek, jen oblíbené) přežijí návrat z detailu v rámci
// jedné návštěvy — záměrně sessionStorage, ne localStorage (viz PLAN Z3).
const FILTERS_STORAGE_KEY = "recepty_list_filters";

interface StoredFilters {
  searchQuery: string;
  selectedTag: string | null;
  onlyFavorites: boolean;
}

function RecipeShelf({ title, items, open, onToggle, renderCard, favorites = false }: {
  title: string;
  items: RecipeCardItem[];
  open: boolean;
  onToggle: () => void;
  renderCard: (recipe: RecipeCardItem) => React.ReactNode;
  favorites?: boolean;
}) {
  if (!items.length) return null;
  return (
    <section className={cn("space-y-3", favorites && "max-sm:hidden")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        {(items.length > 4 || !favorites) && (
          <button
            className={cn("min-h-11 font-semibold text-green", favorites && "max-lg:hidden", items.length <= 4 && "lg:hidden")}
            aria-expanded={open}
            onClick={onToggle}
          >
            {open ? "Sbalit" : `Zobrazit všechny (${items.length})`}
          </button>
        )}
      </div>
      <div className={favorites
        ? "flex gap-4 overflow-x-auto pb-2 scrollbar-none lg:grid lg:grid-cols-4 lg:gap-3 lg:overflow-visible lg:pb-0"
        : "grid grid-cols-2 gap-3 lg:grid-cols-4"
      }>
        {(favorites || open ? items : items.slice(0, 4)).map((recipe, index) => (
          <div key={recipe.id} className={cn(
            favorites && "sm:max-lg:w-[260px] sm:max-lg:shrink-0",
            !open && index >= 4 && "lg:hidden"
          )}>
            {renderCard(recipe)}
          </div>
        ))}
      </div>
    </section>
  );
}

export function RecipeGrid({ timerSound = true, initialRecipes, currentUserId, heading, sections=[], tags=[], choices=[] }: RecipeGridProps) {
  const [selection, setSelection] = useState<number[] | null>(null);
  const selectable = useMemo(() => new Map(choices.map(r => [r.id, r])), [choices]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  useEffect(() => nastavZvukMinutky(timerSound), [timerSound]);
  const [expanded,setExpanded] = useState<number[]>([]);
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<number, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const localTag = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = React.useContext(RecipeTagContext) ?? localTag;
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const tagButtonRef = useRef<HTMLButtonElement>(null);
  const closeTagSheet = React.useCallback(() => setTagSheetOpen(false), []);

  // Obnovit filtry ze sessionStorage po mountu. Toto je legitimní synchronizace
  // s externím úložištěm (ne odvozený stav z props) — proto setState v efektu;
  // nižší blik je přijatelný (viz PLAN Z3).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredFilters>;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- obnova z externího úložiště při mountu, ne odvozený stav
      if (typeof parsed.searchQuery === "string") setSearchQuery(parsed.searchQuery);
      if (typeof parsed.selectedTag === "string" || parsed.selectedTag === null) {
        // starší uložený štítek („bez-masa“) převést na klíč, jinak by žádný filtr nebyl aktivní
        setSelectedTag(parsed.selectedTag ? tagKey(parsed.selectedTag) || null : null);
      }
      if (typeof parsed.onlyFavorites === "boolean") setOnlyFavorites(parsed.onlyFavorites);
    } catch {
      // sessionStorage nedostupné (soukromý režim apod.) — tiše ignorovat.
    }
  }, [setSelectedTag]);

  // Uložit filtry při každé změně.
  useEffect(() => {
    try {
      const data: StoredFilters = { searchQuery, selectedTag, onlyFavorites };
      sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignorovat
    }
  }, [searchQuery, selectedTag, onlyFavorites]);

  // Compute recipes with local optimistic favorite overrides
  const recipes = useMemo(() => {
    return initialRecipes.map((r) => {
      if (favoriteOverrides[r.id] !== undefined) {
        return { ...r, is_favorite: favoriteOverrides[r.id] };
      }
      return r;
    });
  }, [initialRecipes, favoriteOverrides]);

  // Handle favorite toggle from child card
  const handleFavoriteToggle = (id: number, newFav: boolean) => {
    setFavoriteOverrides((prev) => ({ ...prev, [id]: newFav }));
  };

  // Klíče štítků receptů (tagKey): „bez-masa“, „Bez masa“ a „Bezmasé“ ze starých dat jsou jeden filtr
  const recipeTagKeys = useMemo(() => new Map(recipes.map((r) => [r.id, tagKeys(r.tags)])), [recipes]);

  // Všechny štítky pro řadu filtrů, seřazené podle popisku
  const allTags = useMemo(() => {
    const set = new Set<string>();
    recipeTagKeys.forEach((keys) => keys.forEach((k) => set.add(k)));
    return Array.from(set).sort((a, b) => tagLabel(a).localeCompare(tagLabel(b), "cs"));
  }, [recipeTagKeys]);

  // Obnovený štítek mohl mezitím zaniknout (přejmenování, smazání, sloučení): jinak by přehled zůstal prázdný.
  // Recepty přicházejí v props už ze serveru, takže se tu filtr neshodí před jejich načtením.
  useEffect(() => {
    if (selectedTag && !allTags.includes(selectedTag)) setSelectedTag(null);
  }, [selectedTag, allTags, setSelectedTag]);

  // Oblíbené recepty (pro horizontální řadu nad mřížkou) — bez ohledu na aktivní filtry
  const favoriteRecipes = useMemo(() => {
    return recipes
      .filter((r) => r.is_favorite)
      .sort((a, b) => compareRecipeTitles(a.title, b.title));
  }, [recipes]);

  // Filter and sort recipes: favorites first, then Czech alphabetical order
  const filteredRecipes = useMemo(() => {
    const q = normalizeText(searchQuery);

    return recipes
      .filter((r) => {
        // Tag filter
        if (selectedTag) {
          if (!recipeTagKeys.get(r.id)?.includes(selectedTag)) return false;
        }

        // Favorites filter
        if (onlyFavorites && !r.is_favorite) {
          return false;
        }

        // Search query filter (title, description, tags, suroviny) — bez ohledu na diakritiku
        if (q) {
          const matchTitle = normalizeText(r.title).includes(q);
          const matchDesc = r.description ? normalizeText(r.description).includes(q) : false;
          const matchTag = r.tags?.some((t) => normalizeText(t).includes(q));
          const matchIngredient = r.ingredients?.some((ing) => normalizeText(ing.name).includes(q));
          if (!matchTitle && !matchDesc && !matchTag && !matchIngredient) return false;
        }

        return true;
      })
      .sort((a, b) => {
        // Favorites always at the top
        const aFav = Boolean(a.is_favorite);
        const bFav = Boolean(b.is_favorite);
        if (aFav && !bFav) return -1;
        if (!aFav && bFav) return 1;
        // …pak abecedně (česky, bez diakritiky)
        return compareRecipeTitles(a.title, b.title);
      });
  }, [recipes, recipeTagKeys, searchQuery, selectedTag, onlyFavorites]);

  const hasActiveFilters = Boolean(searchQuery || selectedTag || onlyFavorites);
  const showFavoriteShelf = !selection && favoriteRecipes.length > 0 && !hasActiveFilters;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedTag(null);
    setOnlyFavorites(false);
  };

  // Řada štítků: po načtení a po změně štítku je aktivní pilulka celá vidět („Všechny“ = úplně vlevo),
  // aby na kraji nezůstal useknutý kus cihlového tlačítka.
  const tagRowRef = useRef<HTMLDivElement>(null);
  const tagRowReady = useRef(false);
  useEffect(() => {
    const row = tagRowRef.current;
    if (!row) return;
    const behavior: ScrollBehavior = tagRowReady.current && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant";
    tagRowReady.current = true;
    const active = row.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!selectedTag || !active) {
      row.scrollTo({ left: 0, behavior });
      return;
    }
    const pad = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    const left = active.offsetLeft - pad;
    const right = active.offsetLeft + active.offsetWidth + pad - row.clientWidth;
    if (row.scrollLeft > left) row.scrollTo({ left, behavior });
    else if (row.scrollLeft < right) row.scrollTo({ left: right, behavior });
  }, [selectedTag, allTags.length]);

  // Náhodný recept: přesměrování na serveru (/recepty/nahodny), se zvoleným štítkem jen z něj.
  // Obyčejný odkaz, ne <Link>: prefetch by los provedl dopředu a pokaždé vracel stejný recept.
  const randomHref = selectedTag ? `/recepty/nahodny?stitek=${encodeURIComponent(selectedTag)}` : "/recepty/nahodny";
  const phoneHeading = heading ? (
    <>
      <TopBar
        title="Naše recepty"
        left={
          <span className="ml-2 flex h-9 w-9 items-center justify-center rounded-sm bg-green" role="img" aria-label="Receptář">
            <CookingPot className="h-5 w-5 text-white" strokeWidth={1.75} />
          </span>
        }
        right={
          <div className="flex">
          <Link className={topBarButtonClassName} href="/stitky"><Tags size={20} aria-hidden/>Štítky</Link>
          {recipes.length > 0 && (
            // obyčejný odkaz: los dělá server přesměrováním, prefetch by ho provedl dopředu
            <a href={randomHref} className={topBarButtonClassName}>
              <Dices className="h-5 w-5" aria-hidden="true" />
              Náhodný
            </a>
          )}</div>
        }
      />
      <h1 className="!mt-1 font-heading text-[2.125rem] font-semibold leading-tight text-ink sm:hidden">Naše recepty</h1>
    </>
  ) : null;
  const headingRow = heading ? (
    <div className="flex items-start justify-between gap-3 max-sm:hidden">
      <div className="min-w-0">{heading}</div>
      {recipes.length > 0 && (
        <a
          href={randomHref}
          className="lg:hidden inline-flex h-12 min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-sm border-[1.5px] border-line bg-wash px-3.5 text-base font-semibold text-ink transition-colors hover:bg-rule-strong sm:px-5"
          title={selectedTag ? `Náhodný recept se štítkem ${tagLabel(selectedTag)}` : "Náhodný recept"}
        >
          <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="sm:hidden">Náhodný</span>
          <span className="hidden sm:inline">Náhodný recept</span>
        </a>
      )}
    </div>
  ) : null;

  if (recipes.length === 0) {
    return (
      <div className="space-y-6">
      {phoneHeading}
      {headingRow}
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-heading text-xl font-semibold text-ink">
          {!currentUserId
            ? "V kuchařce zatím nejsou žádné recepty."
            : "Váš receptář je zatím prázdný."}
        </p>
        <Link href={currentUserId ? "/recepty/novy" : "/login"}>
          <Button size="default">{currentUserId ? "Přidat recept" : "Přihlásit se"}</Button>
        </Link>
      </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-8">
      {phoneHeading}
      {headingRow}
      {/* Běžící minutka z detailu: plovoucí pilulka zpět na recept */}
      <div className="fixed bottom-4 right-[max(1rem,var(--safe-right))] z-30 pb-safe max-sm:bottom-[calc(3.75rem+var(--safe-bottom))]">
        <TimerBar compact />
      </div>
      {/* Hledání a ovládání */}
      <div className="space-y-3">
        <div className="flex gap-2.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-3" />
            <Input
              type="text"
              placeholder="Hledat recept"
              aria-label="Hledat recept, surovinu nebo štítek"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn("h-12 bg-wash pl-11 max-sm:border-transparent", searchQuery ? "pr-12" : "pr-4")}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink cursor-pointer"
                aria-label="Vymazat hledání"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {currentUserId && choices.length > 0 && (
            <Button variant="secondary" aria-pressed={!!selection} className="px-3"
              onClick={() => setSelection(selection ? null : [])}>{selection ? "Zrušit" : "Vybrat"}</Button>
          )}
          <button
            type="button"
            onClick={() => setOnlyFavorites((prev) => !prev)}
            aria-pressed={onlyFavorites}
            className={cn(
              "inline-flex h-12 min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-sm border-[1.5px] px-3.5 sm:px-5 text-base font-semibold transition-colors cursor-pointer max-sm:hidden",
              onlyFavorites ? "border-green bg-green text-white" : "border-line bg-wash text-ink hover:bg-rule-strong"
            )}
          >
            <Heart className={cn("h-5 w-5", onlyFavorites && "fill-white")} />
            <span className="sm:hidden">Oblíbené</span>
            <span className="hidden sm:inline">Jen oblíbené</span>
          </button>
        </div>

        {/* Telefon: Všechny | Oblíbené a štítky v listu zdola */}
        <div className="flex flex-wrap gap-2 sm:hidden">
          <Segmented
            label="Které recepty"
            className="min-w-[12rem] flex-1"
            value={onlyFavorites ? "fav" : "all"}
            onChange={(v) => setOnlyFavorites(v === "fav")}
            options={[
              { value: "all", label: "Všechny" },
              { value: "fav", label: "Oblíbené" },
            ]}
          />
          {allTags.length > 0 && (
            <button
              ref={tagButtonRef}
              type="button"
              onClick={() => setTagSheetOpen(true)}
              aria-haspopup="dialog"
              className={cn(
                "inline-flex min-h-12 flex-auto cursor-pointer items-center justify-center gap-1 rounded-sm px-3 text-base font-semibold sm:flex-none",
                selectedTag ? "bg-green text-white" : "bg-rule-strong text-ink"
              )}
            >
              {selectedTag ? tagLabel(selectedTag) : "Štítky"}
              <ChevronDown className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
        {tagSheetOpen && (
          <Sheet title="Štítky" onClose={closeTagSheet} returnFocus={tagButtonRef}>
            {(close) => (
              <ul className="ios-list overflow-hidden rounded-sm bg-wash">
                {[null, ...allTags].map((tag) => (
                  <li key={tag ?? "vse"}>
                    <button
                      type="button"
                      aria-pressed={selectedTag === tag}
                      onClick={() => {
                        setSelectedTag(tag);
                        close();
                      }}
                      className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-[1.0625rem] text-ink active:bg-rule"
                    >
                      <span>{tag ? tagLabel(tag) : "Všechny"}</span>
                      {selectedTag === tag && <Check className="h-5 w-5 text-green" aria-hidden="true" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        )}

        {/* Filtr štítků — pilulky */}
        {allTags.length > 0 && (
          // Mobil a tablet: jedna posuvná řada až ke krajům obrazovky (-mx = odsazení <main>), useknutá
          // pilulka končí na hraně displeje jako náznak posunu, ne napůl schovaná uprostřed plochy.
          // Desktop (lg): štítky se zalomí do více řádků, nic se neusekává.
          <div
            ref={tagRowRef}
            className="-mx-5 flex items-center gap-2 overflow-x-auto px-5 pb-1 scrollbar-none max-sm:hidden lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
          >
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              aria-pressed={selectedTag === null}
              className={cn(
                "min-h-[44px] shrink-0 whitespace-nowrap rounded-sm border-[1.5px] px-4 text-base font-semibold transition-colors cursor-pointer",
                selectedTag === null ? "border-green bg-green text-white" : "border-line bg-wash text-ink hover:bg-rule-strong"
              )}
            >
              Všechny
            </button>
            {allTags.map((tag) => {
              const isSelected = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(isSelected ? null : tag)}
                  aria-pressed={isSelected}
                  className={cn(
                    "min-h-[44px] shrink-0 whitespace-nowrap rounded-sm border-[1.5px] px-4 text-base font-semibold transition-colors cursor-pointer",
                    isSelected ? "border-green bg-green text-white" : "border-line bg-wash text-ink hover:bg-rule-strong"
                  )}
                >
                  {tagLabel(tag)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selection && currentUserId && <BulkTag owner={currentUserId} tags={tags}
        recipes={choices.filter(r => selection.includes(r.id))} cancel={() => setSelection(null)}/>}
      {selection ? (
        <div className="space-y-3 pb-36">
          <p>Vyberte své recepty, kterým chcete přidat štítek.</p>
          {!filteredRecipes.some(r => selectable.has(r.id)) && <p role="status">Výběru neodpovídá žádný váš recept.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {filteredRecipes.map(({ id }) => {
              const recipe = selectable.get(id);
              return recipe && <Tile key={id} recipe={recipe} selected={selection.includes(id)}
                onClick={() => setSelection(toggle(selection, id))}/>;
            })}
          </div>
        </div>
      ) : <>
      {!searchQuery && !onlyFavorites && !selectedTag && sections.map(section => {
        const ids = new Set(section.ids);
        const items = recipes.filter(r => ids.has(r.id));
        const open = expanded.includes(section.id);
        return (
          <RecipeShelf
            key={section.id}
            title={section.name}
            items={items}
            open={open}
            onToggle={() => setExpanded(open ? expanded.filter(id => id !== section.id) : [...expanded, section.id])}
            renderCard={(recipe) => (
              <RecipeCard recipe={recipe} currentUserId={currentUserId} onTagClick={setSelectedTag} onFavoriteToggle={handleFavoriteToggle} />
            )}
          />
        );
      })}

      {showFavoriteShelf && (
        <RecipeShelf
          favorites
          title="Oblíbené"
          items={favoriteRecipes}
          open={favoritesOpen}
          onToggle={() => setFavoritesOpen(!favoritesOpen)}
          renderCard={(recipe) => (
            <RecipeCard
              recipe={recipe}
              currentUserId={currentUserId}
              onTagClick={(tag) => setSelectedTag(tagKey(tag) || null)}
              onFavoriteToggle={handleFavoriteToggle}
              size="large"
            />
          )}
        />
      )}

      {/* Mřížka nebo prázdný výsledek */}
      <div className="space-y-3">
        {showFavoriteShelf && <h2 className="font-heading text-xl font-semibold text-ink max-sm:hidden">Všechny recepty</h2>}
        {filteredRecipes.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="font-heading text-xl font-semibold text-ink">
              {searchQuery
                ? `Pro „${searchQuery}“ nebyl nalezen žádný recept.`
                : selectedTag
                ? `Pod štítkem „${tagLabel(selectedTag)}“ zatím není žádný recept.`
                : onlyFavorites
                ? !currentUserId
                  ? "Pro zobrazení oblíbených receptů se prosím přihlaste."
                  : "Zatím nemáte označené žádné oblíbené recepty."
                : "Zadaným kritériím neodpovídá žádný recept."}
            </p>
            {hasActiveFilters && (
              <Button type="button" variant="outline" onClick={resetFilters}>
                Zrušit filtry
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] gap-x-3 gap-y-4 sm:grid-cols-2 sm:gap-y-3 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
            {filteredRecipes.map((recipe, index) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                currentUserId={currentUserId}
                onTagClick={(tag) => setSelectedTag(tagKey(tag) || null)}
                onFavoriteToggle={handleFavoriteToggle}
                priority={index < 4}
              />
            ))}
          </div>
        )}
      </div>
      </>}
    </div>
  );
}
