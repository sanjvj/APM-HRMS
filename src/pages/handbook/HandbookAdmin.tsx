import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, CheckCircle2, Loader2, Trash2, Upload, Users } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import { handbookApi, type HandbookLanguage, type HandbookSourceKind } from "@/api/handbook";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { format } from "date-fns";

const BUCKET = "handbook";

export default function HandbookAdmin() {
  const qc = useQueryClient();
  const versionsQ = useQuery({
    queryKey: ["handbook", "versions"],
    queryFn: () => handbookApi.list().then((r) => r.versions),
  });

  const [label, setLabel] = useState("1.0");
  const [language, setLanguage] = useState<HandbookLanguage>("EN");
  const [summary, setSummary] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const uploadMut = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Select a file");
      if (file.size > 25 * 1024 * 1024) throw new Error("File must be under 25 MB");
      const kind: HandbookSourceKind = file.name.toLowerCase().endsWith(".docx") ? "DOCX" : "PDF";
      setUploading(true);
      const init = await handbookApi.uploadInit(file.name, kind, language, label.trim());
      const up = await supabase.storage.from(BUCKET).uploadToSignedUrl(init.path, init.token, file, {
        contentType: file.type || (kind === "PDF" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      });
      if (up.error) throw up.error;
      await handbookApi.finalize({
        version_label: label.trim(),
        language,
        source_kind: kind,
        storage_path: init.path,
        change_summary: summary.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Uploaded. Publish when ready.");
      setFile(null);
      setSummary("");
      qc.invalidateQueries({ queryKey: ["handbook", "versions"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Upload failed"),
    onSettled: () => setUploading(false),
  });

  const publishMut = useMutation({
    mutationFn: (id: string) => handbookApi.publish(id),
    onSuccess: () => { toast.success("Published"); qc.invalidateQueries({ queryKey: ["handbook"] }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });
  const archiveMut = useMutation({
    mutationFn: (id: string) => handbookApi.archive(id),
    onSuccess: () => { toast.success("Archived"); qc.invalidateQueries({ queryKey: ["handbook"] }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });
  const deleteMut = useMutation({
    mutationFn: (id: string) => handbookApi.delete(id),
    onSuccess: () => { toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["handbook"] }); },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const grouped = useMemo(() => {
    const g: Record<string, typeof versionsQ.data> = {} as any;
    for (const v of versionsQ.data ?? []) {
      (g[v.version_label] ||= [] as any).push(v);
    }
    return g;
  }, [versionsQ.data]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Handbook administration</h1>
          <p className="page-subtitle">Upload PDF/DOCX handbooks per language, publish, and track acknowledgements.</p>
        </div>
        <Button asChild variant="outline"><Link to="/handbook/admin/acknowledgements"><Users className="h-4 w-4 mr-1" />Acknowledgements</Link></Button>
      </header>

      <Card>
        <CardHeader><CardTitle>Upload new version</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <Label>Version label</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. 2.0" />
          </div>
          <div>
            <Label>Language</Label>
            <Select value={language} onValueChange={(v) => setLanguage(v as HandbookLanguage)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="EN">English</SelectItem>
                <SelectItem value="HI">हिन्दी</SelectItem>
                <SelectItem value="TA">தமிழ்</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label>File (PDF or DOCX, ≤ 25 MB)</Label>
            <Input type="file" accept="application/pdf,.pdf,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <div className="md:col-span-4">
            <Label>What changed (optional)</Label>
            <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} placeholder="Summary shown to employees" />
          </div>
          <div className="md:col-span-4 flex justify-end">
            <Button disabled={uploading || !file || !label.trim()} onClick={() => uploadMut.mutate()}>
              {uploading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
              Upload
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Versions</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {versionsQ.isLoading && (
            <div className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          )}
          {Object.keys(grouped).length === 0 && !versionsQ.isLoading && (
            <p className="text-sm text-muted-foreground">No versions uploaded yet.</p>
          )}
          {Object.entries(grouped).map(([lbl, items]) => (
            <div key={lbl} className="rounded-md border">
              <div className="px-3 py-2 border-b bg-muted/30 text-sm font-medium">v{lbl}</div>
              <ul className="divide-y">
                {items!.map((v) => (
                  <li key={v.id} className="px-3 py-2 flex flex-wrap items-center gap-3 justify-between">
                    <div className="flex items-center gap-3">
                      <Badge variant="outline">{v.language}</Badge>
                      <Badge variant="outline">{v.source_kind}</Badge>
                      <StatusBadge status={v.status} />
                      <span className="text-xs text-muted-foreground">
                        Uploaded {format(new Date(v.created_at), "d MMM yyyy")}
                        {v.published_at && ` • Published ${format(new Date(v.published_at), "d MMM yyyy")}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {v.status === "DRAFT" && (
                        <Button size="sm" onClick={() => publishMut.mutate(v.id)}>
                          <CheckCircle2 className="h-4 w-4 mr-1" /> Publish
                        </Button>
                      )}
                      {v.status === "PUBLISHED" && (
                        <Button size="sm" variant="outline" onClick={() => archiveMut.mutate(v.id)}>
                          <Archive className="h-4 w-4 mr-1" /> Archive
                        </Button>
                      )}
                      {v.status !== "PUBLISHED" && (
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => {
                          if (confirm("Delete this version? File will be removed.")) deleteMut.mutate(v.id);
                        }}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    DRAFT: "bg-amber-100 text-amber-800",
    PUBLISHED: "bg-emerald-100 text-emerald-800",
    ARCHIVED: "bg-muted text-muted-foreground",
  };
  return <Badge className={`${map[status]} hover:${map[status]}`}>{status}</Badge>;
}
