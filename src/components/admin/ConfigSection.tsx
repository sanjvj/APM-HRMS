import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { systemConfigApi } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export type FieldType = "number" | "text" | "boolean" | "json";

export interface ConfigField {
  key: string;
  label: string;
  type: FieldType;
  description?: string;
  /** Display helper, e.g. convert paise <-> rupees. */
  unit?: "paise_to_rupees" | "raw";
  min?: number;
  max?: number;
  step?: number;
}

interface Props {
  title: string;
  description?: string;
  prefix: string;
  fields: ConfigField[];
}

function fromStored(field: ConfigField, raw: unknown): string | boolean {
  if (field.type === "boolean") return Boolean(raw);
  if (field.type === "json") return JSON.stringify(raw ?? null, null, 2);
  if (field.type === "number") {
    const n = Number(raw ?? 0);
    return field.unit === "paise_to_rupees" ? String(n / 100) : String(n);
  }
  return String(raw ?? "");
}

function toStored(field: ConfigField, val: string | boolean): unknown {
  if (field.type === "boolean") return Boolean(val);
  if (field.type === "json") {
    try {
      return JSON.parse(String(val));
    } catch {
      throw new Error(`Invalid JSON for ${field.label}`);
    }
  }
  if (field.type === "number") {
    const n = Number(val);
    if (Number.isNaN(n)) throw new Error(`Invalid number for ${field.label}`);
    return field.unit === "paise_to_rupees" ? Math.round(n * 100) : n;
  }
  return String(val);
}

export function ConfigSection({ title, description, prefix, fields }: Props) {
  const qc = useQueryClient();
  const { data: rows, isLoading } = useQuery({
    queryKey: ["sysconfig", prefix],
    queryFn: () => systemConfigApi.listConfigByPrefix(prefix),
  });

  const [values, setValues] = useState<Record<string, string | boolean>>({});

  useEffect(() => {
    if (!rows) return;
    const map: Record<string, string | boolean> = {};
    const byKey = new Map(rows.map((r) => [r.key, r.value]));
    for (const f of fields) {
      map[f.key] = fromStored(f, byKey.get(f.key));
    }
    setValues(map);
  }, [rows, fields]);

  const save = useMutation({
    mutationFn: async () => {
      const entries = fields.map((f) => ({ key: f.key, value: toStored(f, values[f.key]) }));
      await systemConfigApi.upsertManyGlobalConfig(entries);
    },
    onSuccess: () => {
      toast.success(`${title} saved`);
      qc.invalidateQueries({ queryKey: ["sysconfig", prefix] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key} className="space-y-1.5 rounded-md border p-3">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-sm font-medium">{f.label}</Label>
              {f.unit === "paise_to_rupees" && (
                <span className="text-xs text-muted-foreground">₹</span>
              )}
            </div>
            {f.type === "boolean" ? (
              <div className="pt-1">
                <Switch
                  checked={Boolean(values[f.key])}
                  onCheckedChange={(c) => setValues((v) => ({ ...v, [f.key]: c }))}
                />
              </div>
            ) : f.type === "json" ? (
              <Textarea
                rows={5}
                className="font-mono text-xs"
                value={String(values[f.key] ?? "")}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
            ) : (
              <Input
                type={f.type === "number" ? "number" : "text"}
                step={f.step}
                min={f.min}
                max={f.max}
                value={String(values[f.key] ?? "")}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
            )}
            <p className="text-xs text-muted-foreground">
              {f.description ?? <span className="font-mono">{f.key}</span>}
            </p>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save changes
        </Button>
      </div>
    </div>
  );
}
