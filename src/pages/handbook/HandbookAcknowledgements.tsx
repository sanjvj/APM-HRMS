import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router-compat";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { handbookApi } from "@/api/handbook";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";

export default function HandbookAcknowledgements() {
  const versionsQ = useQuery({
    queryKey: ["handbook", "versions"],
    queryFn: () => handbookApi.list().then((r) => r.versions),
  });
  const [versionId, setVersionId] = useState<string>("all");
  const reportQ = useQuery({
    queryKey: ["handbook", "ack_report", versionId],
    queryFn: () => handbookApi.ackReport(versionId === "all" ? undefined : versionId),
  });
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const items = reportQ.data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((r: any) => {
      const e = r.employees ?? {};
      return [e.employee_code, e.first_name, e.last_name, e.email, r.signed_name]
        .filter(Boolean).join(" ").toLowerCase().includes(q);
    });
  }, [reportQ.data, search]);

  const exportCsv = () => {
    const header = ["Employee code","Name","Email","Version","Language","Signed name","Signed at"];
    const lines = [header.join(",")];
    for (const r of rows) {
      const e = r.employees ?? {};
      const v = r.handbook_versions ?? {};
      lines.push([
        e.employee_code,
        `${e.first_name ?? ""} ${e.last_name ?? ""}`.trim(),
        e.email,
        v.version_label,
        r.language,
        r.signed_name,
        r.signed_at,
      ].map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `handbook-acks-${Date.now()}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const coverage = reportQ.data?.coverage;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title">Handbook acknowledgements</h1>
          <p className="page-subtitle">Track who has signed the handbook.</p>
        </div>
        <Button asChild variant="outline"><Link to="/handbook/admin"><ArrowLeft className="h-4 w-4 mr-1" />Back</Link></Button>
      </header>

      <Card>
        <CardHeader><CardTitle>Filters</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-3 items-end">
          <div className="min-w-[240px]">
            <label className="text-xs text-muted-foreground">Version</label>
            <Select value={versionId} onValueChange={setVersionId}>
              <SelectTrigger><SelectValue placeholder="All versions" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All versions</SelectItem>
                {(versionsQ.data ?? []).map((v) => (
                  <SelectItem key={v.id} value={v.id}>v{v.version_label} · {v.language} · {v.status}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="text-xs text-muted-foreground">Search</label>
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code, name, email…" />
          </div>
          <Button variant="outline" onClick={exportCsv} disabled={!rows.length}>
            <Download className="h-4 w-4 mr-1" /> Export CSV
          </Button>
        </CardContent>
      </Card>

      {coverage && (
        <Card>
          <CardContent className="py-4 flex items-center gap-6 text-sm">
            <div><span className="text-muted-foreground">Active employees:</span> <b>{coverage.total_employees}</b></div>
            <div><span className="text-muted-foreground">Acknowledged:</span> <b>{coverage.acknowledged}</b></div>
            <div><span className="text-muted-foreground">Coverage:</span> <b>{coverage.total_employees ? Math.round((coverage.acknowledged / coverage.total_employees) * 100) : 0}%</b></div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          {reportQ.isLoading ? (
            <div className="p-6 flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          ) : rows.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">No acknowledgements yet.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Language</TableHead>
                  <TableHead>Signed name</TableHead>
                  <TableHead>Signed at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r: any) => {
                  const e = r.employees ?? {};
                  const v = r.handbook_versions ?? {};
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="text-sm font-medium">{e.first_name} {e.last_name}</div>
                        <div className="text-xs text-muted-foreground">{e.employee_code} · {e.email}</div>
                      </TableCell>
                      <TableCell>v{v.version_label}</TableCell>
                      <TableCell>{r.language}</TableCell>
                      <TableCell>{r.signed_name}</TableCell>
                      <TableCell>{format(new Date(r.signed_at), "d MMM yyyy HH:mm")}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
