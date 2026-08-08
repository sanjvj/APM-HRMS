import { useMemo, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { performanceApi } from "@/api/performance";
import { useConfig, useInvalidatePerf } from "@/features/performance/hooks";

interface ConfigRow {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
}

export default function ConfigPage() {
  const { data, isLoading } = useConfig();
  const invalidate = useInvalidatePerf();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const rows = useMemo(() => (data?.data ?? []) as ConfigRow[], [data]);

  const save = async (key: string, description: string | null) => {
    const raw = draft[key];
    if (raw == null) return;
    let value: unknown = raw;
    try { value = JSON.parse(raw); } catch { /* keep as string */ }
    setSavingKey(key);
    try {
      await performanceApi.upsertConfig(key, value, description ?? undefined);
      toast({ title: "Saved" });
      invalidate();
    } catch (e) {
      toast({ title: "Failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Performance configuration</CardTitle></CardHeader>
      <CardContent>
        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No config keys yet.</p>
        ) : (
          <div className="grid gap-4">
            {rows.map((r) => {
              const initial = typeof r.value === "string" ? r.value : JSON.stringify(r.value, null, 2);
              return (
                <div key={r.id} className="grid gap-1.5 rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <Label className="font-mono text-xs">{r.key}</Label>
                    <Button size="sm" variant="outline" onClick={() => save(r.key, r.description)} disabled={savingKey === r.key}>
                      <Save className="h-4 w-4 mr-1" /> Save
                    </Button>
                  </div>
                  {r.description && <p className="text-xs text-muted-foreground">{r.description}</p>}
                  {initial.includes("\n") || initial.length > 60 ? (
                    <Textarea rows={4} defaultValue={initial} className="font-mono text-xs"
                      onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))} />
                  ) : (
                    <Input defaultValue={initial} className="font-mono text-xs"
                      onChange={(e) => setDraft((d) => ({ ...d, [r.key]: e.target.value }))} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
