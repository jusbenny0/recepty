"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { volejApi } from "@/components/skupiny/api";

/** Tlačítko „Přidat se ke skupině“ na /pozvanka/[token] (D5): POST přijetí, pak stránka skupiny. */
export function PrijmoutPozvanku({ token, skupina }: { token: string; skupina: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prijmout = async () => {
    setLoading(true);
    setError(null);
    const res = await volejApi<{ groupId: number }>("POST", `/api/pozvanky/${encodeURIComponent(token)}/prijmout`);
    if (!res.ok) {
      setLoading(false);
      return setError(res.error);
    }
    router.push(`/skupiny/${res.data.groupId}`);
  };

  return (
    <div>
      <Button type="button" className="h-auto min-h-[48px] w-full whitespace-normal py-2" onClick={prijmout} disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-5 w-5" />}
        <span>Přidat se ke skupině {skupina}</span>
      </Button>
      {error && (
        <p className="mt-3 text-base text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
