import { Badge } from "@/components/ui/badge";
import { differenceInMinutes } from "date-fns";
import { Clock, AlertTriangle } from "lucide-react";

export function SLABadge({ dueAt, breached }: { dueAt: string | null; breached: boolean }) {
  if (!dueAt) return null;
  const mins = differenceInMinutes(new Date(dueAt), new Date());
  const label = mins <= 0 ? "SLA breached" : mins < 60 ? `${mins}m left` : mins < 1440 ? `${Math.floor(mins / 60)}h left` : `${Math.floor(mins / 1440)}d left`;
  const cls = mins <= 0 || breached
    ? "bg-rose-50 text-rose-700 border-rose-200"
    : mins < 120
    ? "bg-amber-50 text-amber-800 border-amber-200"
    : "bg-emerald-50 text-emerald-700 border-emerald-200";
  return (
    <Badge variant="outline" className={cls}>
      {mins <= 0 || breached ? <AlertTriangle className="mr-1 h-3 w-3" /> : <Clock className="mr-1 h-3 w-3" />}
      {label}
    </Badge>
  );
}
