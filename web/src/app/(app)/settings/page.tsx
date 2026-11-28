"use client";

import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/page-header";

export default function SettingsPage() {
  const t = useTranslations("nav");
  return <PageHeader title={t("settings")} />;
}
