"use client";

import { useTranslations } from "next-intl";
import { BrandMark } from "@/components/brand-mark";

export default function ChatsPage() {
  const t = useTranslations("chats");

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-panel bg-chat p-8 text-center">
      <BrandMark className="size-16 rounded-2xl [&_svg]:size-8" />
      <p className="max-w-xs text-[15px] text-muted-foreground">{t("emptyPane")}</p>
    </div>
  );
}
