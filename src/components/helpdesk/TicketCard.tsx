import { Link } from "@/lib/router-compat";
import { Card, CardContent } from "@/components/ui/card";
import type { HelpdeskTicketRow } from "@/api/helpdesk";
import { PriorityChip, StatusChip } from "./PriorityChip";
import { SLABadge } from "./SLABadge";
import { formatDistanceToNow } from "date-fns";

export function TicketCard({ t }: { t: HelpdeskTicketRow }) {
  return (
    <Link to={`/helpdesk/ticket/${t.id}`} className="block">
      <Card className="hover:shadow-md transition-shadow">
        <CardContent className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-muted-foreground">{t.ticket_code}</span>
            <PriorityChip priority={t.priority} />
          </div>
          <div className="font-medium line-clamp-2">{t.subject}</div>
          <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
            <span>{t.category?.name ?? "—"}</span>
            <span>·</span>
            <span>{t.employees?.full_name}</span>
            <span>·</span>
            <span>{formatDistanceToNow(new Date(t.created_at), { addSuffix: true })}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <StatusChip status={t.status_code} />
            <SLABadge dueAt={t.sla_resolution_by} breached={t.sla_breached} />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
