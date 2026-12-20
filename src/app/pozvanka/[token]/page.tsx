import type { Metadata } from "next";
import Link from "next/link";
import { AuthKarta } from "@/components/AuthKarta";
import { PrijmoutPozvanku } from "@/components/skupiny/PrijmoutPozvanku";
import { getSessionAccess } from "@/lib/auth-access";
import { pool } from "@/db";
import { isGroupMember, previewInvite, type StavPozvanky } from "@/lib/skupiny";

export const dynamic = "force-dynamic";
// Obecný název: náhled odkazu v chatu nesmí prozradit skupinu ani nic přijmout (stránka nic nemění, přijetí je jen POST).
export const metadata: Metadata = { title: "Pozvánka do skupiny", robots: { index: false, follow: false } };

const odkazClass =
  "flex min-h-[48px] w-full items-center justify-center rounded-sm bg-green px-5 text-base font-semibold text-white hover:bg-green-hover";
const vedlejsiClass = "inline-flex min-h-[44px] items-center text-base font-semibold text-green hover:underline";

const NEPLATNA: Record<Exclude<StavPozvanky, "platna">, string> = {
  neplatna: "Tato pozvánka neexistuje. Zkontrolujte, že jste otevřeli celý odkaz.",
  zrusena: "Tuto pozvánku už někdo zrušil. Požádejte o novou toho, kdo vás zval.",
  vyprsela: "Platnost pozvánky už vypršela. Požádejte o novou toho, kdo vás zval.",
  vycerpana: "Pozvánka už byla použita. Požádejte o novou toho, kdo vás zval.",
};

/**
 * /pozvanka/[token] (D5, PRODUKCE.md kap. 4): veřejná stránka (výjimka v src/proxy.ts), sama nic nemění.
 * Nepřihlášený: přihlásit se s návratem sem (registrace je do D7 vypnutá, účet zakládá správce).
 * Přihlášený: „Přidat se ke skupině X“ (POST /api/pozvanky/[token]/prijmout).
 */
export default async function PozvankaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const nahled = await previewInvite(token);
  const { session } = await getSessionAccess();

  if (nahled.stav !== "platna") {
    return (
      <AuthKarta nadpis="Pozvánka neplatí" popis={NEPLATNA[nahled.stav]}>
        <Link href={session?.user ? "/recepty" : "/login"} className={odkazClass}>
          {session?.user ? "Přejít na recepty" : "Přejít na přihlášení"}
        </Link>
      </AuthKarta>
    );
  }

  const zve = nahled.odKoho ? `${nahled.odKoho} vás zve do skupiny ${nahled.skupina}.` : `Pozvánka do skupiny ${nahled.skupina}.`;

  if (!session?.user) {
    return (
      <AuthKarta nadpis={`Skupina ${nahled.skupina}`} popis={zve}>
        <div className="space-y-4 text-base text-ink-2">
          <p>Ve skupině uvidíte recepty, které s ní ostatní sdílejí. Pozvánku přijmete po přihlášení.</p>
          <Link href={`/login?navrat=${encodeURIComponent(`/pozvanka/${token}`)}`} className={odkazClass}>
            Přihlásit se a přijmout
          </Link>
          <p className="text-sm text-ink-3">
            Nemáte v Receptáři účet? Zakládat si ho sami zatím nejde. Napište tomu, kdo vás pozval: správce vám účet založí
            a pak otevřete tento odkaz znovu.
          </p>
        </div>
      </AuthKarta>
    );
  }

  const u = (
    await pool.query<{ email: string; email_verified: boolean; must_change_password: boolean }>(
      `SELECT email, email_verified, must_change_password FROM "user" WHERE id = $1`,
      [session.user.id]
    )
  ).rows[0];

  if (nahled.groupId && (await isGroupMember(nahled.groupId, session.user.id))) {
    return (
      <AuthKarta nadpis={`Skupina ${nahled.skupina}`} popis="Do této skupiny už patříte.">
        <Link href={`/skupiny/${nahled.groupId}`} className={odkazClass}>
          Otevřít skupinu
        </Link>
      </AuthKarta>
    );
  }

  if (u?.must_change_password) {
    return (
      <AuthKarta nadpis={`Skupina ${nahled.skupina}`} popis={zve}>
        <div className="space-y-4 text-base text-ink-2">
          <p>Než pozvánku přijmete, nastavte si prosím vlastní heslo. Pak tento odkaz otevřete znovu.</p>
          <Link href="/set-password" className={odkazClass}>
            Nastavit heslo
          </Link>
        </div>
      </AuthKarta>
    );
  }

  return (
    <AuthKarta nadpis={`Skupina ${nahled.skupina}`} popis={zve}>
      <div className="space-y-4 text-base text-ink-2">
        <p>Ve skupině uvidíte recepty, které s ní ostatní sdílejí, a vaše recepty jí můžete dát i vy.</p>
        {nahled.naEmail && <p className="text-sm text-ink-3">Pozvánka platí jen pro účet s e-mailem, na který přišla.</p>}
        <PrijmoutPozvanku token={token} skupina={nahled.skupina ?? ""} />
        <Link href="/recepty" className={vedlejsiClass}>
          Teď ne, zpět na recepty
        </Link>
      </div>
    </AuthKarta>
  );
}
