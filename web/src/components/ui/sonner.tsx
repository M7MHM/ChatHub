"use client"

import { Check, CircleAlert } from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const bottom = "calc(env(safe-area-inset-bottom) + 96px)"

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-center"
      offset={{ bottom }}
      mobileOffset={{ bottom, left: 0, right: 0 }}
      icons={{
        success: <Check className="size-4" />,
        error: <CircleAlert className="size-4 text-destructive" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "inset-x-0 mx-auto flex w-fit! max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-foreground px-[18px] py-[11px] text-sm font-medium text-background shadow-pop *:transition-opacity *:duration-300 [&[data-expanded=false][data-front=false]>*]:opacity-0",
          icon: "flex shrink-0",
          content: "min-w-0",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
