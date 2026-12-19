"use client";

import Link from "next/link";
import { useState } from "react";
import { CookingPot, Plus, LogOut, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarDrawer, SidebarRecipe } from "@/components/recipe/SidebarDrawer";
import { cn } from "@/lib/utils";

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
}

export function Navbar({ showAddButton = true, user, sidebarRecipes }: NavbarProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSignOut = async () => {
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) {
        throw new Error(`Odhlášení selhalo (${response.status})`);
      }
      // Hard navigation clears all client/RSC auth state after invalidating the session.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    } catch (error) {
      console.error(error);
    }
  };

  const logoClassName =
    "flex min-h-[44px] items-center gap-2.5 font-heading text-lg font-semibold text-ink transition-opacity hover:opacity-80 sm:text-xl";

  const logoMark = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-green">
      <CookingPot className="h-5 w-5 text-white" strokeWidth={1.75} />
    </span>
  );

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-rule bg-wash">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 lg:px-10">
          {sidebarRecipes && sidebarRecipes.length > 0 ? (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className={cn(logoClassName, "cursor-pointer")}
              aria-label="Otevřít obsah kuchařky"
              title="Obsah kuchařky"
            >
              {logoMark}
              Receptář
            </button>
          ) : (
            <Link href="/recepty" className={logoClassName}>
              {logoMark}
              Receptář
            </Link>
          )}

          <div className="flex items-center gap-1.5">
            {user ? (
              <>
                {user.isAdmin && (
                  <Link href="/admin">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Administrace"
                      title="Administrace"
                    >
                      <Shield className="h-4 w-4" />
                    </Button>
                  </Link>
                )}

                {showAddButton && (
                  <Link href="/recepty/novy">
                    <Button size="default" className="gap-1.5">
                      <Plus className="h-4 w-4 stroke-[2.5]" />
                      <span className="hidden sm:inline">Přidat recept</span>
                      <span className="sm:hidden">Přidat</span>
                    </Button>
                  </Link>
                )}

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleSignOut}
                  aria-label="Odhlásit se"
                  title="Odhlásit se"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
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

      {/* Vysouvací Obsah — MIMO header (backdrop-blur na headeru vytváří containing block
          pro position:fixed, což rozbilo layout draweru) */}
      {sidebarRecipes && sidebarRecipes.length > 0 && (
        <SidebarDrawer
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          recipes={sidebarRecipes}
        />
      )}
    </>
  );
}
