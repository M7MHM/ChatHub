"use client";

import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/page-header";
import { LogoutRow } from "@/components/settings/logout-row";
import { Card } from "@/components/ui/card";

const sectionTitle =
  "px-1 text-xs font-semibold tracking-[.08em] text-muted-foreground uppercase rtl:text-[13px] rtl:tracking-normal rtl:normal-case";

export default function SettingsPage() {
  const t = useTranslations();

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t("nav.settings")} />
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-6 md:px-6">
        <section className="mx-auto flex w-full max-w-2xl flex-col gap-3">
          <h2 className={sectionTitle}>{t("settings.sections.account")}</h2>
          <Card className="gap-0 divide-y rounded-3xl border py-0 ring-0">
            <LogoutRow />
          </Card>
        </section>
      </div>
    </div>
  );
}
