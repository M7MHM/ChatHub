"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  SessionError,
  continueAsGuest,
  getAccessToken,
  getSession,
  isGuest,
  login,
  logout,
  subscribe,
} from "@/lib/session";

const serverSession = () => null;

const labelClass = "flex flex-col gap-1.5 text-[13px] font-semibold";
const inputClass = "h-11 rounded-xl bg-field px-3.5 text-base md:text-[15px]";

function describe(cause: unknown): string {
  if (cause instanceof SessionError) {
    return cause.code ? `${cause.status} ${cause.code}: ${cause.message}` : `${cause.status}: ${cause.message}`;
  }
  return cause instanceof Error ? cause.message : String(cause);
}

export default function DevSessionPage() {
  const t = useTranslations();
  const locale = useLocale();
  const session = useSyncExternalStore(subscribe, getSession, serverSession);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAccessToken()
      .catch((cause: unknown) => setError(describe(cause)))
      .finally(() => setChecking(false));
  }, []);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(describe(cause));
    } finally {
      setBusy(false);
    }
  }

  function onLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(() => login(identifier, password));
  }

  const expiresAt = session
    ? new Intl.DateTimeFormat(locale, { timeStyle: "medium", numberingSystem: "latn" }).format(
        new Date(session.accessTokenExpiresAtUtc),
      )
    : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 py-8">
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-[-0.02em] rtl:tracking-normal">{t("devSession.title")}</h1>
          <span className="rounded-full bg-destructive/15 px-2.5 py-0.5 text-xs font-semibold text-destructive uppercase rtl:normal-case">
            {t("devSession.temporary")}
          </span>
        </div>
        <p className="text-[13px] text-muted-foreground">{t("devSession.subtitle")}</p>
      </header>

      <section className="rounded-3xl border bg-card p-5 text-[15px]">
        {checking ? (
          <p className="text-muted-foreground">{t("devSession.checking")}</p>
        ) : session ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-muted-foreground">{t("devSession.displayName")}</dt>
            <dd className="min-w-0 truncate font-medium">
              <bdi>{session.user.displayName}</bdi>
            </dd>
            <dt className="text-muted-foreground">{t("devSession.guest")}</dt>
            <dd className="font-medium">{isGuest(session.user) ? t("devSession.yes") : t("devSession.no")}</dd>
            <dt className="text-muted-foreground">{t("devSession.expiresAt")}</dt>
            <dd className="font-medium">{expiresAt}</dd>
          </dl>
        ) : (
          <p className="text-muted-foreground">{t("devSession.signedOut")}</p>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        <Button variant="outline" disabled={busy} onClick={() => run(continueAsGuest)}>
          {t("auth.continueAsGuest")}
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => run(getAccessToken)}>
          {t("devSession.getToken")}
        </Button>
        <Button variant="destructive" disabled={busy} onClick={() => run(logout)}>
          {t("devSession.logout")}
        </Button>
      </div>

      <form onSubmit={onLogin} className="flex flex-col gap-3">
        <label className={labelClass}>
          {t("auth.identifier.label")}
          <Input
            dir="ltr"
            autoComplete="username"
            placeholder={t("auth.identifier.placeholder")}
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          {t("devSession.password")}
          <Input
            type="password"
            dir="ltr"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClass}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {t("auth.signIn")}
        </Button>
      </form>

      {error && (
        <p role="alert" dir="ltr" className="text-[13px] text-destructive wrap-break-word">
          {error}
        </p>
      )}
    </main>
  );
}
