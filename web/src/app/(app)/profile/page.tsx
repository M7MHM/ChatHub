"use client";

import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/page-header";
import { ProfileView } from "@/components/profile/profile-view";

export default function ProfilePage() {
  const t = useTranslations("nav");

  return (
    <div className="flex h-full flex-col">
      <PageHeader title={t("profile")} />
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6">
        <div className="mx-auto w-full max-w-2xl animate-pop motion-reduce:animate-none">
          <ProfileView />
        </div>
      </div>
    </div>
  );
}
