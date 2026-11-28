import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"

const colors = [
  "bg-avatar-1",
  "bg-avatar-2",
  "bg-avatar-3",
  "bg-avatar-4",
  "bg-avatar-5",
  "bg-avatar-6",
  "bg-avatar-7",
  "bg-avatar-8",
] as const

function colorFor(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return colors[hash % colors.length]
}

function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toLocaleUpperCase()
}

export function UserAvatar({
  id,
  name,
  src,
  size,
  onlineLabel,
  dotClassName,
  className,
}: {
  id: string
  name: string
  src?: string | null
  size?: "default" | "sm" | "lg"
  onlineLabel?: string
  dotClassName?: string
  className?: string
}) {
  return (
    <Avatar size={size} className={className}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className={cn(colorFor(id), "text-white")}>{initialsOf(name)}</AvatarFallback>
      {onlineLabel && <AvatarBadge role="img" aria-label={onlineLabel} className={dotClassName} />}
    </Avatar>
  )
}
