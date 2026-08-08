import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Pencil, Trash2, RotateCcw } from "lucide-react";
import { locationsApi, businessFunctionsApi } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type Kind = "location" | "function";

interface Row {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  description?: string | null;
}

interface FormState {
  id?: string;
  name: string;
  code: string;
  city: string;
  state: string;
  address: string;
  description: string;
}

const EMPTY: FormState = { name: "", code: "", city: "", state: "", address: "", description: "" };

function useList(kind: Kind) {
  return useQuery({
    queryKey: [kind, "all"],
    queryFn: async (): Promise<Row[]> => {
      if (kind === "location") return (await locationsApi.listLocations(true)) as Row[];
      return (await businessFunctionsApi.listBusinessFunctions(true)) as Row[];
    },
  });
}

export function MasterDataEditor({ kind, title, description }: { kind: Kind; title: string; description: string }) {
  const qc = useQueryClient();
  const { data, isLoading } = useList(kind);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [confirmDel, setConfirmDel] = useState<Row | null>(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: [kind, "all"] });
    qc.invalidateQueries({ queryKey: kind === "location" ? ["locations"] : ["businessFunctions"] });
  };

  const save = useMutation({
    mutationFn: async (f: FormState) => {
      if (kind === "location") {
        const payload = { name: f.name, code: f.code, city: f.city || null, state: f.state || null, address: f.address || null };
        if (f.id) return locationsApi.updateLocation(f.id, payload);
        return locationsApi.createLocation(payload);
      } else {
        const payload = { name: f.name, code: f.code, description: f.description || null };
        if (f.id) return businessFunctionsApi.updateBusinessFunction(f.id, payload);
        return businessFunctionsApi.createBusinessFunction(payload);
      }
    },
    onSuccess: () => {
      toast.success(`${title} saved`);
      setOpen(false);
      setForm(EMPTY);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reactivate = useMutation({
    mutationFn: async (row: Row) => {
      if (kind === "location") return locationsApi.updateLocation(row.id, { is_active: true });
      return businessFunctionsApi.updateBusinessFunction(row.id, { is_active: true });
    },
    onSuccess: () => {
      toast.success("Reactivated");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (row: Row) => {
      if (kind === "location") return locationsApi.deleteLocation(row.id);
      return businessFunctionsApi.deleteBusinessFunction(row.id);
    },
    onSuccess: () => {
      toast.success("Deactivated");
      setConfirmDel(null);
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openCreate = () => {
    setForm(EMPTY);
    setOpen(true);
  };
  const openEdit = (r: Row) => {
    setForm({
      id: r.id,
      name: r.name,
      code: r.code,
      city: r.city ?? "",
      state: r.state ?? "",
      address: r.address ?? "",
      description: r.description ?? "",
    });
    setOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="mr-2 h-4 w-4" /> Add new
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <div className="grid gap-2">
          {(data ?? []).map((row) => (
            <Card key={row.id} className={row.is_active ? "" : "opacity-60"}>
              <CardContent className="flex items-center justify-between gap-4 p-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium truncate">{row.name}</span>
                    <Badge variant="outline" className="font-mono text-xs">{row.code}</Badge>
                    {!row.is_active && <Badge variant="secondary">Inactive</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {kind === "location"
                      ? [row.city, row.state, row.address].filter(Boolean).join(" · ") || "—"
                      : row.description || "—"}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {row.is_active ? (
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDel(row)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => reactivate.mutate(row)} disabled={reactivate.isPending}>
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          {(data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No entries yet.</p>
          )}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit" : "Add"} {title.toLowerCase()}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="grid gap-1.5">
              <Label>Code</Label>
              <Input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} />
            </div>
            {kind === "location" ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label>City</Label>
                    <Input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label>State</Label>
                    <Input value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label>Address</Label>
                  <Textarea rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
                </div>
              </>
            ) : (
              <div className="grid gap-1.5">
                <Label>Description</Label>
                <Textarea rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              onClick={() => save.mutate(form)}
              disabled={save.isPending || !form.name.trim() || !form.code.trim()}
            >
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate {confirmDel?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will hide it from selection. Existing employees keep their assignment. You can reactivate it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmDel && del.mutate(confirmDel)}
            >
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
