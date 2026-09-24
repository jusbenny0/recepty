"use client";

import Link from "next/link";
import { Plus, BookOpen, LogIn, LogOut, Shield, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface NavbarUser {
  username?: string | null;
  displayUsername?: string | null;
  name?: string | null;
  isAdmin?: boolean | null;
}

interface NavbarProps {
  showAddButton?: boolean;
  user?: NavbarUser;
}

export function Navbar({ showAddButton = true, user }: NavbarProps) {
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

  const displayName = user?.displayUsername || user?.username || user?.name;

  return (
    <header className="sticky top-0 z-40 w-full border-b-2 border-[#4ade80]/40 bg-white/95 backdrop-blur-md shadow-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/recepty"
          className="flex items-center gap-2.5 text-[#0f3653] font-bold text-xl tracking-tight transition-opacity hover:opacity-90 min-h-[44px]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20">
            <BookOpen className="h-5 w-5" />
          </span>
          <span className="font-heading text-xl sm:text-2xl font-extrabold text-[#0f3653]">
            Receptář
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {user ? (
            <>
              {/* Logged in state */}
              <div className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
                <UserIcon className="h-3.5 w-3.5 text-slate-500" />
                <span>{displayName}</span>
              </div>

              {user.isAdmin && (
                <Link href="/admin">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs font-semibold text-[#15803d] border-[#15803d]/30 hover:bg-[#f0fdf4] min-h-[44px]"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Admin</span>
                  </Button>
                </Link>
              )}

              {showAddButton && (
                <Link href="/recepty/novy">
                  <Button size="default" className="shadow-xs gap-1.5">
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                    <span className="hidden sm:inline">Přidat recept</span>
                    <span className="sm:hidden">Nový</span>
                  </Button>
                </Link>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                className="gap-1.5 text-xs font-semibold text-slate-600 hover:text-red-600"
                title="Odhlásit se"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Odhlásit</span>
              </Button>
            </>
          ) : (
            <>
              {/* Unauthenticated state */}
              <Link href="/login">
                <Button
                  variant="outline"
                  size="default"
                  className="gap-2 font-bold text-sm text-[#0f3653] shadow-xs"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Přihlásit</span>
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
