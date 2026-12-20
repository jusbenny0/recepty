import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/ForgotPasswordForm";
import { turnstileSiteKey, turnstileZapnuty } from "@/lib/turnstile";

// D7: klíč Turnstile se čte za běhu (stačí restart služby, ne nový build).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Zapomenuté heslo",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm turnstileSiteKey={turnstileZapnuty() ? turnstileSiteKey() : null} />;
}
