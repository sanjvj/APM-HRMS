import * as React from "react";
import { cn } from "@/lib/utils";

interface BentoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  as?: "div" | "section";
  padded?: boolean;
}

export const BentoCard = React.forwardRef<HTMLDivElement, BentoCardProps>(
  ({ className, padded = true, as: Tag = "div", ...props }, ref) => {
    return (
      <Tag
        ref={ref as never}
        className={cn(
          "rounded-3xl border bg-card text-card-foreground shadow-xs",
          "border-[hsl(var(--bento-border))]",
          padded && "p-5",
          className,
        )}
        {...props}
      />
    );
  },
);
BentoCard.displayName = "BentoCard";
