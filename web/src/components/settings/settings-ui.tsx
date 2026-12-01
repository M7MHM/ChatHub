"use client"

import type { ReactNode } from "react"
import { ChevronRight, type LucideIcon } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

export const sectionTitle =
  "px-1 text-xs font-semibold tracking-[.08em] text-muted-foreground uppercase rtl:text-[13px] rtl:tracking-normal rtl:normal-case"

export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className={sectionTitle}>{title}</h2>
      <Card className="gap-0 divide-y rounded-3xl border py-0 ring-0">{children}</Card>
    </section>
  )
}

export function RowIcon({ icon: Icon, danger = false }: { icon: LucideIcon; danger?: boolean }) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-lg",
        danger ? "bg-destructive/10 text-destructive" : "bg-brand-soft text-brand-text",
      )}
    >
      <Icon aria-hidden className="size-5" />
    </span>
  )
}

function RowText({ label, sub, danger = false, id }: { label: ReactNode; sub?: ReactNode; danger?: boolean; id?: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span id={id} className={cn("text-[15px] font-medium", danger && "text-destructive")}>
        {label}
      </span>
      {sub && <span className="text-[13px] text-muted-foreground">{sub}</span>}
    </span>
  )
}

export function SettingsRow({
  icon,
  label,
  sub,
  trailing,
  danger = false,
  className,
}: {
  icon: LucideIcon
  label: ReactNode
  sub?: ReactNode
  trailing?: ReactNode
  danger?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex min-h-[68px] items-center gap-4 px-5 py-3.5", className)}>
      <RowIcon icon={icon} danger={danger} />
      <RowText label={label} sub={sub} danger={danger} />
      {trailing}
    </div>
  )
}

export function SettingsButtonRow({
  icon,
  label,
  sub,
  trailing,
  danger = false,
  onClick,
}: {
  icon: LucideIcon
  label: ReactNode
  sub?: ReactNode
  trailing?: ReactNode
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[68px] w-full items-center gap-4 px-5 py-3.5 text-start transition-colors duration-150 hover:bg-accent"
    >
      <RowIcon icon={icon} danger={danger} />
      <RowText label={label} sub={sub} danger={danger} />
      {trailing}
      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
    </button>
  )
}

export function SwitchRow({
  id,
  icon,
  label,
  sub,
  checked,
  disabled,
  onCheckedChange,
}: {
  id: string
  icon: LucideIcon
  label: string
  sub?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex min-h-[68px] items-center gap-4 px-5 py-3.5">
      <RowIcon icon={icon} />
      <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
        <span className="text-[15px] font-medium">{label}</span>
        {sub && <span className="text-[13px] text-muted-foreground">{sub}</span>}
      </label>
      <Switch id={id} size="lg" checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} />
    </div>
  )
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: {
  label: string
  value: T
  options: { value: T; label: string; lang?: string }[]
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
}) {
  return (
    <ToggleGroup
      type="single"
      variant="segmented"
      spacing={1}
      value={value}
      disabled={disabled}
      onValueChange={(next) => next && onChange(next as T)}
      aria-label={label}
      className={cn("w-full rounded-xl border bg-field p-1 sm:w-auto", className)}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} lang={option.lang} className="sm:min-w-20">
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
