import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { AuthNotice } from "@/components/auth/auth-notice";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { QueryProvider } from "@/components/query-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const brandName = "text-xl font-bold tracking-[-0.02em] rtl:tracking-normal";

function PreviewBubble({ out = false, last = false, children }: { out?: boolean; last?: boolean; children: ReactNode }) {
  return (
    <p
      className={cn(
        "max-w-[80%] rounded-2xl px-3 py-2 text-[14px]/[1.45]",
        out ? "self-end bg-white text-brand-strong" : "self-start bg-white/12 text-white backdrop-blur-sm",
        last && (out ? "rounded-ee-md" : "rounded-es-md"),
      )}
    >
      {children}
    </p>
  );
}

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations();

  return (
    <div className="min-h-dvh bg-background min-[860px]:grid min-[860px]:grid-cols-2">
      <aside className="sticky top-4 m-4 hidden h-[calc(100dvh-2rem)] self-start flex-col justify-between gap-8 overflow-hidden rounded-4xl bg-brand-art p-10 text-white min-[860px]:flex">
        <div className="flex items-center gap-2.5">
          <BrandMark className="bg-white/15" />
          <span className={brandName}>{t("common.appName")}</span>
        </div>

        <div className="flex flex-col gap-8">
          <div className="flex max-w-md flex-col gap-4">
            <h2 className="text-[40px]/[1.1] font-bold tracking-[-0.03em] rtl:tracking-normal">
              {t("auth.art.headline")}
            </h2>
            <p className="text-[15px]/[1.6] text-white/75">{t("auth.art.copy")}</p>
          </div>
          <div aria-hidden className="flex max-w-sm flex-col gap-1.5">
            <PreviewBubble last>{t("auth.art.preview.m1")}</PreviewBubble>
            <PreviewBubble out>{t("auth.art.preview.m2")}</PreviewBubble>
            <PreviewBubble out last>
              {t("auth.art.preview.m3")}
            </PreviewBubble>
          </div>
        </div>

        <p className="text-[13px] text-white/60">{t("auth.art.footer")}</p>
      </aside>

      <div className="flex min-h-dvh flex-col px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] min-[860px]:px-8">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5 min-[860px]:hidden">
            <BrandMark />
            <span className={brandName}>{t("common.appName")}</span>
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>
        <main className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-[420px] animate-pop motion-reduce:animate-none">
            <QueryProvider>{children}</QueryProvider>
          </div>
        </main>
      </div>
      <AuthNotice />
    </div>
  );
}
