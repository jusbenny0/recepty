"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { volejApi } from "@/components/skupiny/api";

/** Formulář „Nová skupina“ na /skupiny (D5). Po založení otevře stránku skupiny. */
export function NovaSkupina({ muze, limit }: { muze: boolean; limit: number }) {
  const router = useRouter();
  const [nazev, setNazev] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nazev.trim()) {
      setError("Napište název skupiny.");
      return;
    }
    setLoading(true);
    const res = await volejApi<{ id: number }>("POST", "/api/skupiny", { name: nazev });
    if (!res.ok) {
      setError(res.error);
      setLoading(false);
      return;
    }
    router.push(`/skupiny/${res.data.id}`);
  };

  return (
    <section className="mt-8 rounded-sm border border-rule bg-wash p-5 sm:p-6" aria-labelledby="nova-skupina">
      <h2 id="nova-skupina" className="font-heading text-xl font-semibold text-ink">
        Nová skupina
      </h2>
      {muze ? (
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="nazev-skupiny">Název skupiny</Label>
            <Input
              id="nazev-skupiny"
              value={nazev}
              maxLength={80}
              onChange={(e) => setNazev(e.target.value)}
              placeholder="Například Chata nebo Babiččiny recepty"
              disabled={loading}
            />
          </div>
          <Button type="submit" disabled={loading} className="w-full sm:w-auto">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-5 w-5" />}
            <span>Založit skupinu</span>
          </Button>
          {error && (
            <p className="text-base text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <p className="mt-3 text-base text-ink-2">Vlastníte už {limit} skupin, víc založit nejde.</p>
      )}
    </section>
  );
}
