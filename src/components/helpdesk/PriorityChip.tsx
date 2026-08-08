import { Badge } from "@/components/ui/badge";
import type { HelpdeskPriority } from "@/api/helpdesk";

const map: Record<HelpdeskPriority, string> = {
  LOW: "bg-slate-100 text-slate-700 border-slate-200",
  MEDIUM: "bg-blue-100 text-blue-700 border-blue-200",
  HIGH: "bg-amber-100 text-amber-800 border-amber-200",
  CRITICAL: "bg-rose-100 text-rose-700 border-rose-200",
};

export function PriorityChip({ priority }: { priority: HelpdeskPriority }) {
  return <Badge variant="outline" className={map[priority]}>{priority}</Badge>;
}

const statusMap: Record<string, string> = {
  OPEN: "bg-blue-50 text-blue-700 border-blue-200",
  ASSIGNED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  IN_PROGRESS: "bg-amber-50 text-amber-700 border-amber-200",
  WAITING_EMPLOYEE: "bg-orange-50 text-orange-700 border-orange-200",
  WAITING_MANAGER: "bg-purple-50 text-purple-700 border-purple-200",
  MANAGER_APPROVED: "bg-violet-50 text-violet-700 border-violet-200",
  WAITING_HR: "bg-purple-50 text-purple-700 border-purple-200",
  HR_APPROVED: "bg-teal-50 text-teal-700 border-teal-200",
  ESCALATED: "bg-red-50 text-red-700 border-red-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CLOSED: "bg-slate-100 text-slate-600 border-slate-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  CANCELLED: "bg-stone-100 text-stone-600 border-stone-200",
  REOPENED: "bg-sky-50 text-sky-700 border-sky-200",
};

export function StatusChip({ status }: { status: string }) {
  return <Badge variant="outline" className={statusMap[status] ?? "bg-muted"}>{status.split("_").join(" ")}</Badge>;
}
