import { useTranslations } from "next-intl";
import { ComingSoon } from "@/components/auth/coming-soon";

export default function ForgotPasswordPage() {
  const t = useTranslations("auth");
  return <ComingSoon title={t("forgotTitle")} />;
}
