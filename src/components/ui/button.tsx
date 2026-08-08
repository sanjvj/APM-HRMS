import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold font-sans ring-offset-background transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Primary CTA — metallic gold with reflective sheen
        default:
          "bg-[image:var(--gradient-cta)] text-[hsl(18_50%_14%)] shadow-[var(--shadow-cta)] hover:bg-[image:var(--gradient-cta-hover)] hover:shadow-md",
        cta:
          "bg-[image:var(--gradient-cta)] text-[hsl(18_50%_14%)] shadow-[var(--shadow-cta)] hover:bg-[image:var(--gradient-cta-hover)] hover:shadow-md",
        "cta-outline":
          "border border-[#B89742]/60 bg-transparent text-[#8A6E27] hover:bg-[image:var(--gradient-cta)] hover:text-[hsl(18_50%_14%)]",
        // Legacy gold — kept for medals/badges only, not for CTAs
        gold:
          "bg-gradient-gold text-[hsl(18_42%_12%)] shadow-[0_4px_14px_hsl(var(--gold)/0.30)] hover:brightness-105",
        brand:
          "bg-oxblood text-white hover:bg-oxblood-light shadow-brand",
        destructive:
          "bg-neg text-white hover:brightness-105",
        outline:
          "border border-line-2 bg-transparent text-ink hover:bg-raise",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-raise",
        ghost:
          "hover:bg-raise hover:text-ink text-ink-2",
        link:
          "text-oxblood underline-offset-4 hover:underline",
        pos: "bg-pos text-white hover:brightness-105",
        neg: "bg-neg text-white hover:brightness-105",
        "success-soft":
          "bg-[hsl(var(--pos)/0.12)] text-[hsl(var(--pos))] border border-[hsl(var(--pos)/0.25)] hover:bg-[hsl(var(--pos)/0.18)]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3 text-[13px]",
        xs: "h-7 rounded-md px-2 text-[11px]",
        lg: "h-11 rounded-md px-6 text-[15px]",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
