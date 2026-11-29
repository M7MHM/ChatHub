import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { useTranslations } from "next-intl"
import { AuthCard } from "@/components/auth/auth-card"
import { Button } from "@/components/ui/button"

export function ComingSoon({ title }: { title: string }) {
  const t = useTranslations("auth.placeholder")

  return (
    <AuthCard title={title} subtitle={t("comingSoon")}>
      <Button asChild variant="outline" size="lg" className="w-full">
        <Link href="/login">
          <ArrowLeft className="rtl:-scale-x-100" />
          {t("backToLogin")}
        </Link>
      </Button>
    </AuthCard>
  )
}
