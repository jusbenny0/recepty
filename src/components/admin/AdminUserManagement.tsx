"use client";

import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createUser, resetUserPassword, deleteUser, setPredplatneZdarma } from "@/app/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import {
  UserPlus,
  KeyRound,
  Trash2,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  X,
  LifeBuoy,
} from "lucide-react";

interface PasswordSuccessBannerProps {
  message: string;
  password?: string;
  onDismiss: () => void;
}

function PasswordSuccessBanner({ message, password, onDismiss }: PasswordSuccessBannerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss();
    }, 15000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const handleCopy = async () => {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.error("Clipboard copy failed:", e);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-sm bg-wash p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-green" />
        <div className="min-w-0 space-y-1">
          <p className="text-base font-semibold text-ink">{message}</p>
          {password && (
            <p className="text-base text-ink-2">
              Dočasné heslo:{" "}
              <code className="nums rounded-sm border border-rule-strong bg-paper px-2.5 py-0.5 font-semibold text-ink select-all">
                {password}
              </code>
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-center">
        {password && (
          <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                <span>Zkopírováno</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Zkopírovat heslo</span>
              </>
            )}
          </Button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Zavřít oznámení"
          className="flex h-11 w-11 items-center justify-center text-ink-2 transition-colors hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export interface AdminUserItem {
  id: string;
  name: string;
  username: string | null;
  displayUsername: string | null;
  isAdmin: boolean;
  twoFactorEnabled: boolean;
  predplatneZdarma: boolean;
  mustChangePassword: boolean;
  passwordResetRequestedAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  lastLoginAt?: Date | string | null;
}

interface AdminUserManagementProps {
  users: AdminUserItem[];
  currentUserId: string;
}

export function AdminUserManagement({
  users,
  currentUserId,
}: AdminUserManagementProps) {
  const router = useRouter();

  // Create user form state
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newIsAdmin, setNewIsAdmin] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdInfo, setCreatedInfo] = useState<{ message: string; password?: string } | null>(null);

  // Reset password state
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetInfo, setResetInfo] = useState<{ message: string; password?: string } | null>(null);

  const [vypinam, setVypinam] = useState<string | null>(null);
  const [zprava, setZprava] = useState("");

  async function vypnoutDvoufazove(userId: string, jmeno: string) {
    if (!confirm(`Vypnout dvoufázové přihlášení pro účet „${jmeno}“? Ověřte nejdřív totožnost majitele. K přihlášení pak stačí heslo.`)) return;
    setVypinam(userId);
    setZprava("");
    try {
      const res = await fetch("/api/admin/dvoufazove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, potvrzeno: true }),
      });
      if (!res.ok) throw new Error();
      setZprava(`Dvoufázové přihlášení pro účet „${jmeno}“ je vypnuté.`);
      router.refresh();
    } catch {
      setZprava("Dvoufázové přihlášení se nepodařilo vypnout. Obnovte seznam a zkuste to znovu.");
    } finally {
      setVypinam(null);
    }
  }

  const [meniPredplatne, setMeniPredplatne] = useState<string | null>(null);
  async function zmenitPredplatne(userId: string, jmeno: string, zapnuto: boolean) {
    if (!zapnuto && !confirm(`Odebrat účtu „${jmeno}“ předplatné zdarma?`)) return;
    setMeniPredplatne(userId);
    setZprava("");
    try {
      await setPredplatneZdarma(userId, zapnuto);
      setZprava(`Účet „${jmeno}“ ${zapnuto ? "má předplatné zdarma" : "už předplatné zdarma nemá"}.`);
      router.refresh();
    } catch {
      setZprava("Předplatné se nepodařilo změnit. Obnovte seznam a zkuste to znovu.");
    } finally {
      setMeniPredplatne(null);
    }
  }

  // Delete state
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    const bytes = new Uint8Array(MIN_DELKA_HESLA);
    crypto.getRandomValues(bytes);
    let pwd = "";
    for (let i = 0; i < bytes.length; i++) {
      pwd += chars[bytes[i] % chars.length];
    }
    return pwd;
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreatedInfo(null);
    setIsCreating(true);

    try {
      await createUser({
        username: newUsername.trim(),
        password: newPassword,
        isAdmin: newIsAdmin,
      });

      setCreatedInfo({
        message: `Uživatel '${newUsername.trim()}' byl úspěšně vytvořen.`,
        password: newPassword,
      });
      setNewUsername("");
      setNewPassword("");
      setNewIsAdmin(false);
      router.refresh();
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "Chyba při vytváření uživatele.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;

    setResetError(null);
    setResetInfo(null);
    setIsResetting(true);

    try {
      await resetUserPassword(resetUserId, resetPasswordVal);
      setResetInfo({
        message: "Heslo bylo úspěšně resetováno (případný účet Google se odpojil, uživatel si ho znovu připojí v Nastavení).",
        password: resetPasswordVal,
      });
      setResetPasswordVal("");
      setResetUserId(null);
      router.refresh();
    } catch (err: unknown) {
      setResetError(err instanceof Error ? err.message : "Chyba při resetu hesla.");
    } finally {
      setIsResetting(false);
    }
  };

  const handleDeleteUser = async (userId: string, username: string) => {
    if (!confirm(`Opravdu chcete smazat uživatele '${username}'?\n\nJeho soukromé recepty se smažou natrvalo i s fotkami. Recepty ve skupině (Rodina) zůstanou skupině bez autora.`)) {
      return;
    }

    setDeleteError(null);
    setDeletingUserId(userId);

    try {
      await deleteUser(userId);
      router.refresh();
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : "Chyba při mazání uživatele.");
    } finally {
      setDeletingUserId(null);
    }
  };

  // Žádosti „Zapomněla jste heslo?“: nahoru seznamu, nejstarší první.
  const requestTime = (u: AdminUserItem) =>
    u.passwordResetRequestedAt ? new Date(u.passwordResetRequestedAt).getTime() : null;
  const resetRequests = users.filter((u) => requestTime(u) !== null);
  const sortedUsers = [...users].sort((a, b) => {
    const ta = requestTime(a);
    const tb = requestTime(b);
    if (ta !== null && tb !== null) return ta - tb;
    if (ta !== null) return -1;
    if (tb !== null) return 1;
    return 0;
  });
  const formatRequest = (d: Date | string) =>
    new Date(d).toLocaleString("cs-CZ", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="space-y-10">
      {resetRequests.length > 0 && (
        <section
          className="flex items-start gap-3 rounded-sm border border-note-tape bg-note p-5"
          aria-live="polite"
        >
          <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0 text-green" />
          <div className="min-w-0 space-y-1">
            <h2 className="font-heading text-[18px] font-semibold text-ink">
              {resetRequests.length === 1
                ? "1 žádost o nové heslo"
                : resetRequests.length < 5
                  ? `${resetRequests.length} žádosti o nové heslo`
                  : `${resetRequests.length} žádostí o nové heslo`}
            </h2>
            <p className="text-base text-ink-2">
              U uživatele v seznamu klikněte na Reset hesla a dočasné heslo mu předejte. Žádost tím zmizí.
            </p>
          </div>
        </section>
      )}

      {deleteError && (
        <p className="text-base text-danger" role="alert">
          {deleteError}
        </p>
      )}

      {/* Section 1: Create New User */}
      <section className="space-y-5 rounded-sm bg-wash p-5 sm:p-7">
        <div>
          <h2 className="font-heading text-[18px] font-semibold text-ink">
            Vytvořit nového uživatele
          </h2>
          <p className="mt-1 text-base text-ink-3">
            Uživateli bude při prvním přihlášení vynucena změna dočasného hesla.
          </p>
        </div>

        {createError && (
          <p className="text-base text-danger" role="alert">
            {createError}
          </p>
        )}

        {createdInfo && (
          <PasswordSuccessBanner
            message={createdInfo.message}
            password={createdInfo.password}
            onDismiss={() => setCreatedInfo(null)}
          />
        )}

        <form onSubmit={handleCreateUser} className="max-w-xl space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              {/* stejná výška řádku jako u hesla (tlačítko Vygenerovat), aby pole lícovala */}
              <div className="flex min-h-[44px] items-center">
                <Label htmlFor="create-username">Uživatelské jméno</Label>
              </div>
              <Input
                id="create-username"
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="např. kuchar"
                disabled={isCreating}
                className="bg-paper"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="create-password">Dočasné heslo</Label>
                <button
                  type="button"
                  onClick={() => setNewPassword(generateRandomPassword())}
                  className="min-h-[44px] text-base font-semibold text-green hover:underline"
                >
                  Vygenerovat
                </button>
              </div>
              <PasswordInput
                id="create-password"
                required
                minLength={MIN_DELKA_HESLA}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={`Min. ${MIN_DELKA_HESLA} znaků`}
                disabled={isCreating}
                className="bg-paper"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="create-is-admin"
              type="checkbox"
              checked={newIsAdmin}
              onChange={(e) => setNewIsAdmin(e.target.checked)}
              className="h-5 w-5 shrink-0 rounded-sm border-line text-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
              disabled={isCreating}
            />
            <Label htmlFor="create-is-admin" className="cursor-pointer font-normal text-ink-2">
              Udělit administrátorská práva (správa účtů a všech receptů)
            </Label>
          </div>

          <Button type="submit" disabled={isCreating || !newUsername.trim() || !newPassword}>
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Vytvářím účet...</span>
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                <span>Vytvořit účet</span>
              </>
            )}
          </Button>
        </form>
      </section>

      {/* Reset Password panel (if active) */}
      {resetUserId && (
        <section className="space-y-4 rounded-sm bg-wash p-5 sm:p-7">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-[18px] font-semibold text-ink">
              Reset hesla pro uživatele
            </h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setResetUserId(null);
                setResetPasswordVal("");
                setResetError(null);
              }}
            >
              Zrušit
            </Button>
          </div>

          {resetError && (
            <p className="text-base text-danger" role="alert">
              {resetError}
            </p>
          )}

          <form onSubmit={handleResetPassword} className="max-w-md space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="reset-password-input">Nové dočasné heslo</Label>
                <button
                  type="button"
                  onClick={() => setResetPasswordVal(generateRandomPassword())}
                  className="min-h-[44px] text-base font-semibold text-green hover:underline"
                >
                  Vygenerovat
                </button>
              </div>
              <PasswordInput
                id="reset-password-input"
                required
                minLength={MIN_DELKA_HESLA}
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                placeholder={`Minimálně ${MIN_DELKA_HESLA} znaků`}
                disabled={isResetting}
                className="bg-paper"
              />
            </div>

            <Button type="submit" disabled={isResetting || !resetPasswordVal}>
              {isResetting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Ukládám heslo...</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  <span>Nastavit nové heslo</span>
                </>
              )}
            </Button>
          </form>
        </section>
      )}

      {/* Section 2: Users List */}
      <section className="space-y-5 rounded-sm bg-wash p-5 sm:p-7">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-[18px] font-semibold text-ink">
              Seznam uživatelských účtů ({users.length})
            </h2>
            <p className="mt-1 text-base text-ink-3">
              Přehled všech registrovaných účtů v aplikaci.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => router.refresh()}>
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Obnovit</span>
          </Button>
        </div>

        {resetInfo && (
          <PasswordSuccessBanner
            message={resetInfo.message}
            password={resetInfo.password}
            onDismiss={() => setResetInfo(null)}
          />
        )}

        {zprava && <p role="status" className="text-ink">{zprava}</p>}

        {/* Users list: rule-separated rows (table on lg+, stacked on mobile) */}
        <div className="divide-y divide-rule-strong">
          {sortedUsers.map((u) => {
            const isSelf = u.id === currentUserId;
            const displayTitle = u.displayUsername || u.username || u.name;

            return (
              <div
                key={u.id}
                className="flex flex-col gap-4 rounded-sm py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-lg font-semibold text-ink">
                      {displayTitle}
                    </span>
                    {isSelf && <span className="text-base text-ink-3">Vy</span>}
                    {u.isAdmin ? (
                      <span className="inline-flex items-center gap-1 text-base text-green">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Admin
                      </span>
                    ) : (
                      <span className="text-base text-ink-3">Uživatel</span>
                    )}
                    {u.predplatneZdarma && <span className="text-base text-green">Předplatné zdarma</span>}
                    {u.mustChangePassword && (
                      <span className="text-base text-ink-3">Čeká na změnu hesla</span>
                    )}
                  </div>
                  {u.passwordResetRequestedAt && (
                    <p className="inline-flex items-center gap-1.5 rounded-sm border border-note-tape bg-note px-2.5 py-1 text-base font-semibold text-ink">
                      <LifeBuoy className="h-4 w-4 shrink-0 text-green" />
                      <span>Žádá o nové heslo ({formatRequest(u.passwordResetRequestedAt)})</span>
                    </p>
                  )}
                  <div className="text-base text-ink-3">
                    Vytvořen {new Date(u.createdAt).toLocaleDateString("cs-CZ")}
                    {" · "}
                    poslední přihlášení{" "}
                    {u.lastLoginAt
                      ? new Date(u.lastLoginAt).toLocaleString("cs-CZ")
                      : "nikdy"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-center sm:justify-end">
                  <Button type="button" variant="outline" size="sm" className="h-auto whitespace-normal py-2"
                    disabled={meniPredplatne !== null} onClick={() => zmenitPredplatne(u.id, displayTitle, !u.predplatneZdarma)}>
                    {u.predplatneZdarma ? "Odebrat předplatné" : "Dát předplatné zdarma"}
                  </Button>
                  {u.twoFactorEnabled && !isSelf && (
                    <Button type="button" variant="outline" size="sm" className="h-auto whitespace-normal py-2"
                      disabled={vypinam !== null} onClick={() => vypnoutDvoufazove(u.id, displayTitle)}>
                      Vypnout dvoufázové přihlášení
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setResetUserId(u.id);
                      setResetPasswordVal(generateRandomPassword());
                      setResetError(null);
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Reset hesla</span>
                  </Button>

                  {!isSelf && (
                    <Button
                      type="button"
                      variant="destructiveOutline"
                      size="sm"
                      disabled={deletingUserId === u.id}
                      onClick={() => handleDeleteUser(u.id, displayTitle)}
                    >
                      {deletingUserId === u.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      <span>Smazat</span>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
