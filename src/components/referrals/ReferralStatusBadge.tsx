import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { REFERRAL_STATUS_TINT } from "@/features/referrals/hooks";

export function ReferralStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn("border-0 font-medium", REFERRAL_STATUS_TINT[status] ?? "bg-muted", className)}>
      {status.split("_").join(" ")}
    </Badge>
  );
}

export const rupees = (paise?: number | null) =>
  paise == null ? "—" : `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
