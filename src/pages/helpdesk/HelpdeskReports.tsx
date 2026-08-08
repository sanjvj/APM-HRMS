import { useQuery } from "@tanstack/react-query";
import { helpdeskApi } from "@/api/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";

function toCsv(rows: any[]) {
  if (!rows.length) return "";
  const cols = ["ticket_code", "subject", "priority", "status_code", "category", "department", "raised_by", "sla_breached", "escalation_level", "first_response_at", "resolved_at", "closed_at", "rating", "created_at"];
  const flat = rows.map((r) => ({
    ticket_code: r.ticket_code, subject: r.subject, priority: r.priority, status_code: r.status_code,
    category: r.category?.name ?? "", department: r.category?.department ?? "",
    raised_by: r.employees?.full_name ?? "", sla_breached: r.sla_breached, escalation_level: r.escalation_level,
    first_response_at: r.first_response_at ?? "", resolved_at: r.resolved_at ?? "", closed_at: r.closed_at ?? "",
    rating: r.rating ?? "", created_at: r.created_at,
  }));
  const header = cols.join(",");
  const body = flat.map((row) => cols.map((c) => `"${String((row as any)[c] ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  return header + "\n" + body;
}

export default function HelpdeskReports() {
  const q = useQuery({ queryKey: ["helpdesk", "report"], queryFn: helpdeskApi.report });
  const rows = q.data ?? [];
  const download = () => {
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `helpdesk-tickets-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Helpdesk reports</h1>
        <Button onClick={download} disabled={!rows.length}><Download className="mr-1 h-4 w-4" /> Export CSV</Button>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">All tickets ({rows.length})</CardTitle></CardHeader>
        <CardContent className="overflow-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted text-left"><tr>
              <th className="p-2">Code</th><th className="p-2">Subject</th><th className="p-2">Priority</th><th className="p-2">Status</th>
              <th className="p-2">Category</th><th className="p-2">Raised by</th><th className="p-2">SLA</th><th className="p-2">Rating</th>
            </tr></thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r.ticket_code} className="border-b">
                  <td className="p-2 font-mono">{r.ticket_code}</td>
                  <td className="p-2">{r.subject}</td>
                  <td className="p-2">{r.priority}</td>
                  <td className="p-2">{r.status_code}</td>
                  <td className="p-2">{r.category?.name ?? "-"}</td>
                  <td className="p-2">{r.employees?.full_name}</td>
                  <td className="p-2">{r.sla_breached ? "Breached" : "OK"}</td>
                  <td className="p-2">{r.rating ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
