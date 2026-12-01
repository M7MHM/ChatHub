"use client";

import { MessageSquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { BrandMark } from "@/components/brand-mark";
import { useNewChat } from "@/components/chats/new-chat";
import { Button } from "@/components/ui/button";

export default function ChatsPage() {
  const t = useTranslations("chats");
  const openNewChat = useNewChat();

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-panel bg-chat p-8 text-center">
      <BrandMark className="size-16 rounded-2xl [&_svg]:size-8" />
      <p className="max-w-xs text-[15px] text-muted-foreground">{t("emptyPane")}</p>
      <Button onClick={openNewChat}>
        <MessageSquarePlus aria-hidden />
        {t("newChat")}
      </Button>
    </div>
  );
}
