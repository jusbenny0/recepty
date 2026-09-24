"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createUser, resetUserPassword, deleteUser } from "@/app/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import {
  UserPlus,
  KeyRound,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  X,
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
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-4 border border-emerald-200 text-sm font-medium text-emerald-900 shadow-xs animate-fade-in">
      <div className="flex items-start gap-3 min-w-0">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <p className="font-semibold text-emerald-950">{message}</p>
          {password && (
            <p className="text-xs text-emerald-800">
              Dočasné heslo:{" "}
              <code className="rounded-md bg-emerald-100/80 px-2 py-0.5 font-mono text-sm font-bold text-emerald-950 select-all border border-emerald-300/60">
                {password}
              </code>
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        {password && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="h-11 px-3.5 gap-1.5 text-xs font-bold border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 hover:text-emerald-950 cursor-pointer shadow-xs active:scale-[0.98]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                <span>Zkopírováno!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-emerald-700" />
                <span>Zkopírovat heslo</span>
              </>
            )}
          </Button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Zavřít oznámení"
          className="h-11 w-11 flex items-center justify-center rounded-xl text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 cursor-pointer transition-colors"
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
  mustChangePassword: boolean;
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

  // Delete state
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let pwd = "";
    for (let i = 0; i < 8; i++) {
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
        message: "Heslo bylo úspěšně resetováno.",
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
    if (!confirm(`Opravdu chcete smazat uživatele '${username}'?`)) {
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

  return (
    <div className="space-y-8">
      {/* Alert banners */}
      {deleteError && (
        <div className="flex items-center gap-3 rounded-2xl bg-red-50 p-4 border border-red-200 text-sm font-medium text-red-600">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>{deleteError}</span>
        </div>
      )}

      {/* Section 1: Create New User */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-heading text-lg sm:text-xl font-bold text-[#0f3653]">
              Vytvořit nového uživatele
            </h2>
            <p className="text-xs text-slate-500">
              Uživateli bude při prvním přihlášení vynucena změna dočasného hesla.
            </p>
          </div>
        </div>

        {createError && (
          <div className="flex items-center gap-3 rounded-xl bg-red-50 p-3.5 border border-red-200 text-sm font-medium text-red-600">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{createError}</span>
          </div>
        )}

        {createdInfo && (
          <PasswordSuccessBanner
            message={createdInfo.message}
            password={createdInfo.password}
            onDismiss={() => setCreatedInfo(null)}
          />
        )}

        <form onSubmit={handleCreateUser} className="space-y-4 max-w-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="create-username" className="text-sm font-semibold text-slate-700">
                Uživatelské jméno
              </Label>
              <Input
                id="create-username"
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="např. kuchar"
                className="rounded-xl"
                disabled={isCreating}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="create-password" className="text-sm font-semibold text-slate-700">
                  Dočasné heslo
                </Label>
                <button
                  type="button"
                  onClick={() => setNewPassword(generateRandomPassword())}
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                >
                  Vygenerovat
                </button>
              </div>
              <PasswordInput
                id="create-password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 znaků"
                className="rounded-xl"
                disabled={isCreating}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              id="create-is-admin"
              type="checkbox"
              checked={newIsAdmin}
              onChange={(e) => setNewIsAdmin(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              disabled={isCreating}
            />
            <Label htmlFor="create-is-admin" className="text-sm font-medium text-slate-700 cursor-pointer">
              Udělit administrátorská práva (správa účtů a všech receptů)
            </Label>
          </div>

          <Button
            type="submit"
            disabled={isCreating || !newUsername.trim() || !newPassword}
            className="font-bold gap-2 min-h-[44px] rounded-xl shadow-xs"
          >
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

      {/* Reset Password Modal / Card (if active) */}
      {resetUserId && (
        <section className="rounded-3xl border-2 border-amber-300 bg-amber-50/50 p-6 sm:p-8 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
            <h3 className="font-heading text-lg font-bold text-slate-800 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-amber-600" />
              <span>Reset hesla pro uživatele</span>
            </h3>
            <Button
              variant="outline"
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
            <div className="flex items-center gap-3 rounded-xl bg-red-50 p-3 border border-red-200 text-sm font-medium text-red-600">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{resetError}</span>
            </div>
          )}

          <form onSubmit={handleResetPassword} className="space-y-4 max-w-md">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="reset-password-input" className="text-sm font-semibold text-slate-700">
                  Nové dočasné heslo
                </Label>
                <button
                  type="button"
                  onClick={() => setResetPasswordVal(generateRandomPassword())}
                  className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold cursor-pointer"
                >
                  Vygenerovat
                </button>
              </div>
              <PasswordInput
                id="reset-password-input"
                required
                minLength={6}
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
                placeholder="Minimálně 6 znaků"
                className="rounded-xl bg-white"
                disabled={isResetting}
              />
            </div>

            <Button
              type="submit"
              disabled={isResetting || !resetPasswordVal}
              className="font-bold gap-2 min-h-[44px] rounded-xl"
            >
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
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-heading text-lg sm:text-xl font-bold text-[#0f3653]">
              Seznam uživatelských účtů ({users.length})
            </h2>
            <p className="text-xs text-slate-500">
              Přehled všech registrovaných účtů v aplikaci.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.refresh()}
            className="gap-1.5 text-xs font-semibold min-h-[44px]"
          >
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

        {/* Users Table (lg+) / Mobile cards (<lg) */}
        <div className="hidden lg:block rounded-2xl border border-slate-200/70 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/70 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                <th className="px-4 py-3">Jméno</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Stav hesla</th>
                <th className="px-4 py-3">Poslední přihlášení</th>
                <th className="px-4 py-3 text-right">Akce</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                const displayTitle = u.displayUsername || u.username || u.name;

                return (
                  <tr
                    key={u.id}
                    className="border-b border-slate-100 last:border-b-0 transition-colors hover:bg-slate-50/50 align-middle"
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-base font-bold text-[#0f3653]">
                          {displayTitle}
                        </span>
                        {isSelf && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                            Vy
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        Vytvořen: {new Date(u.createdAt).toLocaleDateString("cs-CZ")}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.isAdmin ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" />
                          Admin
                        </span>
                      ) : (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          Uživatel
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.mustChangePassword ? (
                        <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-medium text-amber-700">
                          Čeká na změnu hesla
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">V pořádku</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {u.lastLoginAt
                        ? new Date(u.lastLoginAt).toLocaleString("cs-CZ")
                        : <span className="text-slate-400">Nikdy</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setResetUserId(u.id);
                            setResetPasswordVal(generateRandomPassword());
                            setResetError(null);
                          }}
                          className="gap-1.5 text-xs font-semibold min-h-[36px]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Reset hesla</span>
                        </Button>

                        {!isSelf && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={deletingUserId === u.id}
                            onClick={() => handleDeleteUser(u.id, displayTitle)}
                            className="gap-1.5 text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 min-h-[36px]"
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
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-3 lg:hidden">
          {users.map((u) => {
            const isSelf = u.id === currentUserId;
            const displayTitle = u.displayUsername || u.username || u.name;

            return (
              <div
                key={u.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200/70 p-4 transition-all hover:bg-slate-50/50"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-base font-bold text-[#0f3653]">
                      {displayTitle}
                    </span>
                    {isSelf && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        Vy
                      </span>
                    )}
                    {u.isAdmin ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        <ShieldCheck className="h-3 w-3" />
                        Admin
                      </span>
                    ) : (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        Uživatel
                      </span>
                    )}
                    {u.mustChangePassword && (
                      <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-medium text-amber-700">
                        Čeká na změnu hesla
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">
                    Vytvořen: {new Date(u.createdAt).toLocaleDateString("cs-CZ")}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setResetUserId(u.id);
                      setResetPasswordVal(generateRandomPassword());
                      setResetError(null);
                    }}
                    className="gap-1.5 text-xs font-semibold min-h-[44px]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Reset hesla</span>
                  </Button>

                  {!isSelf && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={deletingUserId === u.id}
                      onClick={() => handleDeleteUser(u.id, displayTitle)}
                      className="gap-1.5 text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 min-h-[44px]"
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
