"use client";

import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/page-header";
import { BlockedUsersRow, ChangePasswordRow, DeleteAccountRow } from "@/components/settings/account-sections";
import { LogoutRow } from "@/components/settings/logout-row";
import {
  AppearanceSection,
  LanguageSection,
  NotificationsSection,
  PrivacySection,
} from "@/components/settings/preference-sections";
import { SettingsSection } from "@/components/settings/settings-ui";
import { useMe } from "@/hooks/use-me";

export default function SettingsPage() {
  const t = useTranslations();
  const { data: me } = useMe();

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t("nav.settings")} />
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6">
        <div className="mx-auto flex w-full max-w-2xl animate-pop flex-col gap-8 motion-reduce:animate-none">
          <AppearanceSection />
          <LanguageSection />
          <NotificationsSection />
          <PrivacySection />
          <SettingsSection title={t("settings.sections.account")}>
            <BlockedUsersRow />
            {me && !me.isGuest && <ChangePasswordRow />}
            <LogoutRow />
            <DeleteAccountRow />
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}
