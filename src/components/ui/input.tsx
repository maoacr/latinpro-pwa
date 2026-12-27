import * as React from "react"
import { cn } from "cn"

/* Form field per ADR-0031: the `input` border token (#4A6494) gives 3:1 contrast. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-sm border border-input bg-background px-3.5 text-[0.9375rem] text-foreground transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive-text aria-invalid:ring-1 aria-invalid:ring-destructive-text",
        className
      )}
      {...props}
    />
  )
}

export { Input }
