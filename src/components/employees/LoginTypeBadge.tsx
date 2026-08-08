import { KeyRound, Mail, ShieldCheck, ShieldOff } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BADGE_BASE } from "@/lib/employeeColors";

export type LoginType = "NONE" | "EMAIL" | "PIN" | "BOTH";

export function computeLoginType(emp: {
  user_id: string | null;
  code_login_enabled: boolean | null;
}): LoginType {
  const hasEmail = !!emp.user_id;
  const hasPin = !!emp.code_login_enabled;
  if (hasEmail && hasPin) return "BOTH";
  if (hasEmail) return "EMAIL";
  if (hasPin) return "PIN";
  return "NONE";
}

const TONE: Record<LoginType, { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  EMAIL: { label: "Email", Icon: Mail },
  PIN: { label: "PIN", Icon: KeyRound },
  BOTH: { label: "Email + PIN", Icon: ShieldCheck },
  NONE: { label: "No login", Icon: ShieldOff },
};

export function LoginTypeBadge({
  type,
  compact = false,
}: {
  type: LoginType;
  compact?: boolean;
}) {
  const { label, Icon } = TONE[type];
  return (
    <Badge variant="outline" className={`gap-1 ${BADGE_BASE} border border-border bg-transparent text-muted-foreground`}>
      <Icon className="h-3 w-3" />
      {compact ? label.replace(" + ", "+") : label}
    </Badge>
  );
}
