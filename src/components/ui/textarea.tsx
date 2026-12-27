import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-24 w-full resize-y rounded-sm border border-input bg-background px-3.5 py-3 text-[0.9375rem] text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive-text aria-invalid:ring-1 aria-invalid:ring-destructive-text",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
