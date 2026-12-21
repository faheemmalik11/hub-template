import { useEffect, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, Lock } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { LanguageSwitch } from "@/components/layout/language-switch";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CodeInput } from "@/components/auth/code-input";
import { TwoFactorPanel } from "@/components/auth/two-factor-dialog";
import { useMfaGate, useMfaRequirement } from "@/components/auth/use-mfa-gate";
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  useAuth,
  type AuthResult,
} from "@/lib/auth";
import { verifyWithAnyFactor } from "@/lib/mfa";
import { checkRegion } from "@/lib/api/region.functions";
import { brandVars } from "@/config/brand";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

function useRegionGate(enabled: boolean) {
  const [state, setState] = useState<{
    checked: boolean;
    blocked: boolean;
    country: string | null;
  }>({ checked: false, blocked: false, country: null });

  useEffect(() => {
    if (!enabled) {
      setState({ checked: false, blocked: false, country: null });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const verdict = await checkRegion();
        if (!cancelled) {
          setState({ checked: true, blocked: !verdict.allowed, country: verdict.country });
        }
      } catch {
        if (!cancelled) setState({ checked: true, blocked: false, country: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return { checking: enabled && !state.checked, blocked: state.blocked, country: state.country };
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { ready, user, mustChangePassword } = useAuth();
  const mfaRequirement = useMfaRequirement(!!ready && !!user);
  const mfa = useMfaGate(ready && user ? user.email : null, mfaRequirement.required);
  const region = useRegionGate(
    !!ready &&
      !!user &&
      !mfaRequirement.checking &&
      !mfa.checking &&
      !mfa.needsCode &&
      !mfa.needsSetup &&
      !mustChangePassword,
  );

  // Was an empty full-screen div; on a slow connection that read as a dead page (docs/audit/papierkorb/trash/ISSUES.md #8).
  if (!ready || mfaRequirement.checking || mfa.checking || region.checking) {
    return <AppSkeleton />;
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (mfa.needsCode) {
    return <TwoFactorChallengeScreen onVerified={mfa.recheck} />;
  }

  if (mfa.needsSetup) {
    return <TwoFactorSetupScreen onEnrolled={mfa.recheck} />;
  }

  // Checked ahead of AppShell: no window where the real app is briefly reachable with a temp password still active.
  if (mustChangePassword) {
    return <SetNewPasswordScreen />;
  }

  if (region.blocked) {
    return <RegionBlockedScreen country={region.country} />;
  }

  return <AppShell>{children}</AppShell>;
}

function AppSkeleton() {
  return (
    <div className="flex min-h-screen bg-background" aria-busy="true" aria-live="polite">
      <div className="hidden w-64 shrink-0 flex-col gap-4 border-r border-border/80 p-3 md:flex">
        <div className="flex h-14 items-center px-1">
          <Logo className="h-7" />
        </div>
        <div className="flex flex-col gap-1.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border/80 px-4">
          <Skeleton className="size-5" />
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="w-full min-w-0 px-4 py-4 sm:px-6">
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3 lg:col-span-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-full min-h-56 rounded-2xl" />
          </div>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            <Skeleton className="h-48 rounded-2xl lg:col-span-2" />
            <Skeleton className="h-48 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

function useAuthErrorText() {
  const { t } = useTranslation();
  return (result: AuthResult, fallbackKey: string) => {
    if (result.code && result.code !== "unknown") return t(`auth.error.${result.code}`);
    return result.raw ?? t(fallbackKey);
  };
}

function PasswordInput({ className, ...props }: ComponentProps<typeof Input>) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className={cn("pr-10", className)} />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function LoginScreen() {
  const { t } = useTranslation();
  const errorText = useAuthErrorText();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await login(email, password);
    setSubmitting(false);
    if (!result.ok) setError(errorText(result, "auth.login.failed"));
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-dark p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <Logo variant="white" className="h-10" />
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-tight text-white">
            {t("auth.login.panelTitleLine1")}
            <br />
            {t("auth.login.panelTitleLine2")}
          </p>
          <p className="mt-4 text-sm text-white/75">{t("auth.login.panelSubtitle", brandVars())}</p>
        </div>
        <div className="relative text-xs uppercase tracking-brand text-white/60">
          {t("auth.panelFooter", brandVars())}
        </div>
      </div>

      <div className="relative flex items-center justify-center bg-background px-6 py-12">
        <div className="absolute right-6 top-6">
          <LanguageSwitch />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo className="h-7" />
          </div>
          <h1 className="font-display text-3xl text-foreground">{t("auth.login.heading")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("auth.login.subheading", brandVars())}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t("auth.login.email")}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                maxLength={EMAIL_MAX_LENGTH}
                placeholder={t("auth.login.emailPlaceholder", brandVars())}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t("auth.login.password")}</Label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                maxLength={PASSWORD_MAX_LENGTH}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              type="submit"
              className="w-full gap-2"
              disabled={submitting || !email.trim() || !password}
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {submitting ? t("auth.login.submitting") : t("auth.login.submit")}
              {!submitting && <ArrowRight className="size-4" />}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

function SetNewPasswordScreen() {
  const { t } = useTranslation();
  const errorText = useAuthErrorText();
  const { user, logout, completePasswordChange } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordTooShort = password.length > 0 && password.length < PASSWORD_MIN_LENGTH;
  const passwordsDiffer = confirm.length > 0 && confirm !== password;
  const canSubmit = password.length >= PASSWORD_MIN_LENGTH && confirm === password && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const result = await completePasswordChange(password);
    setSubmitting(false);
    if (!result.ok) setError(errorText(result, "auth.setPassword.failed"));
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-dark p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <Logo variant="white" className="h-7" />
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-tight text-white">
            {t("auth.setPassword.panelTitleLine1")}
            <br />
            {t("auth.setPassword.panelTitleLine2")}
          </p>
          <p className="mt-4 text-sm text-white/75">{t("auth.setPassword.panelSubtitle")}</p>
        </div>
        <div className="relative text-xs uppercase tracking-brand text-white/60">
          {t("auth.panelFooter", brandVars())}
        </div>
      </div>

      <div className="relative flex items-center justify-center bg-background px-6 py-12">
        <div className="absolute right-6 top-6">
          <LanguageSwitch />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo className="h-7" />
          </div>
          <div className="mb-8 flex items-center gap-2 text-muted-foreground">
            <Lock className="size-4" />
            <span className="text-xs uppercase tracking-brand">{t("auth.setPassword.kicker")}</span>
          </div>
          <h1 className="font-display text-3xl text-foreground">{t("auth.setPassword.heading")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("auth.setPassword.hint", { email: user?.email })}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">{t("auth.setPassword.newPassword")}</Label>
              <PasswordInput
                id="new-password"
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                aria-invalid={passwordTooShort}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
              />
              <p
                className={cn(
                  "text-xs",
                  passwordTooShort ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {t("auth.setPassword.minLengthNote")}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">{t("auth.setPassword.confirmPassword")}</Label>
              <PasswordInput
                id="confirm-password"
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                aria-invalid={passwordsDiffer}
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  setError(null);
                }}
              />
            </div>
            {passwordsDiffer && (
              <p className="text-sm text-destructive">{t("auth.setPassword.mismatch")}</p>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full gap-2" disabled={!canSubmit}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {submitting ? t("auth.setPassword.submitting") : t("auth.setPassword.submit")}
              {!submitting && <ArrowRight className="size-4" />}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => void logout()}
            className="mt-6 text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {t("auth.setPassword.logout")}
          </button>
        </div>
      </div>
    </div>
  );
}

function TwoFactorChallengeScreen({ onVerified }: { onVerified: () => void }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(entered: string) {
    setSubmitting(true);
    setError(null);
    const result = await verifyWithAnyFactor(entered);
    setSubmitting(false);
    if (!result.ok) {
      const errorCode = String((result.error as { code?: string })?.code ?? "").toLowerCase();
      setError(
        errorCode === "over_request_rate_limit"
          ? t("auth.mfa.errorTooManyAttempts")
          : errorCode === "mfa_challenge_expired"
            ? t("auth.mfa.errorExpired")
            : t("auth.mfa.errorWrongCode"),
      );
      setCode("");
      return;
    }
    onVerified();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await submit(code);
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-dark p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <Logo variant="white" className="h-7" />
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-tight text-white">
            {t("auth.mfa.panelTitleLine1")}
            <br />
            {t("auth.mfa.panelTitleLine2")}
          </p>
          <p className="mt-4 text-sm text-white/75">{t("auth.mfa.panelSubtitle")}</p>
        </div>
        <div className="relative text-xs uppercase tracking-brand text-white/60">
          {t("auth.panelFooter", brandVars())}
        </div>
      </div>

      <div className="relative flex items-center justify-center bg-background px-6 py-12">
        <div className="absolute right-6 top-6">
          <LanguageSwitch />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo className="h-7" />
          </div>
          <div className="mb-8 flex items-center gap-2 text-muted-foreground">
            <Lock className="size-4" />
            <span className="text-xs uppercase tracking-brand">{t("auth.mfa.kicker")}</span>
          </div>
          <h1 className="font-display text-3xl text-foreground">{t("auth.mfa.heading")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("auth.mfa.hint", { email: user?.email })}
          </p>
          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            <div className="space-y-3">
              <Label htmlFor="totp-code">{t("auth.mfa.code")}</Label>
              <CodeInput
                value={code}
                onChange={(v) => {
                  setCode(v);
                  setError(null);
                }}
                onComplete={(entered) => void submit(entered)}
                disabled={submitting}
                autoFocus
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              type="submit"
              className="w-full gap-2"
              disabled={submitting || code.length !== 6}
            >
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {submitting ? t("auth.mfa.submitting") : t("auth.mfa.submit")}
              {!submitting && <ArrowRight className="size-4" />}
            </Button>
          </form>

          <button
            type="button"
            onClick={() => void logout()}
            className="mt-6 text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {t("auth.mfa.logout")}
          </button>
        </div>
      </div>
    </div>
  );
}

function TwoFactorSetupScreen({ onEnrolled }: { onEnrolled: () => void }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-dark p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <Logo variant="white" className="h-7" />
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-tight text-white">
            {t("auth.mfa.panelTitleLine1")}
            <br />
            {t("auth.mfa.panelTitleLine2")}
          </p>
          <p className="mt-4 text-sm text-white/75">{t("auth.mfa.panelSubtitle")}</p>
        </div>
        <div className="relative text-xs uppercase tracking-brand text-white/60">
          {t("auth.panelFooter", brandVars())}
        </div>
      </div>

      <div className="relative flex items-center justify-center overflow-y-auto bg-background px-6 py-12">
        <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
          <LanguageSwitch />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo className="h-7" />
          </div>
          <div className="mb-8 flex items-center gap-2 text-muted-foreground">
            <Lock className="size-4" />
            <span className="text-xs uppercase tracking-brand">{t("auth.mfa.kicker")}</span>
          </div>
          <h1 className="font-display text-3xl text-foreground">{t("auth.mfa.setupHeading")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("auth.mfa.setupHint", { email: user?.email })}
          </p>

          <div className="mt-8">
            <TooltipProvider delayDuration={200}>
              <TwoFactorPanel autoStart onEnrolled={onEnrolled} />
            </TooltipProvider>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="mt-6 text-xs text-muted-foreground underline-offset-2 hover:underline"
          >
            {t("auth.mfa.logout")}
          </button>
        </div>
      </div>
    </div>
  );
}

function RegionBlockedScreen({ country }: { country: string | null }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="absolute right-6 top-6">
        <LanguageSwitch />
      </div>
      <div className="w-full max-w-sm">
        <Logo className="h-7" />
        <div className="mt-8 flex items-center gap-2 text-muted-foreground">
          <Lock className="size-4" />
          <span className="text-xs uppercase tracking-brand">{t("auth.region.kicker")}</span>
        </div>
        <h1 className="mt-2 font-display text-3xl text-foreground">{t("auth.region.heading")}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {country ? t("auth.region.bodyWithCountry", { country }) : t("auth.region.body")}
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          {t("auth.region.howTo", { email: user?.email })}
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-8 text-xs text-muted-foreground underline-offset-2 hover:underline"
        >
          {t("auth.region.logout")}
        </button>
      </div>
    </div>
  );
}
