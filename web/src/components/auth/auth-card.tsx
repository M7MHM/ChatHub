import type { ReactNode } from "react"

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-7 rounded-3xl border bg-card p-6 sm:p-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[26px]/tight font-bold tracking-[-0.03em] rtl:tracking-normal md:text-[30px]">{title}</h1>
        {subtitle && <p className="text-[15px] text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
