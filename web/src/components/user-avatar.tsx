import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { fileUrl } from "@/lib/api"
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

const textColors = [
  "text-avatar-1",
  "text-avatar-2",
  "text-avatar-3",
  "text-avatar-4",
  "text-avatar-5",
  "text-avatar-6",
  "text-avatar-7",
  "text-avatar-8",
] as const

function toneOf(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return hash % colors.length
}

const colorFor = (id: string) => colors[toneOf(id)]

export const avatarTextColor = (id: string) => textColors[toneOf(id)]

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
  const image = fileUrl(src)

  return (
    <Avatar size={size} className={className}>
      {image && <AvatarImage src={image} alt="" />}
      <AvatarFallback className={cn(colorFor(id), "text-white")}>{initialsOf(name)}</AvatarFallback>
      {onlineLabel && <AvatarBadge role="img" aria-label={onlineLabel} className={dotClassName} />}
    </Avatar>
  )
}
