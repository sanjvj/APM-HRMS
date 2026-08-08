import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Loader2, X, MapPin, UserCog, CircleDot, Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import {
  useEmployees,
  useEmployeeStatuses,
  useLocations,
  useBulkUpdateEmployees,
  useBulkSoftDeleteEmployees,
} from "@/features/employees";
import { useModulePermissions } from "@/features/auth";
import type { BulkResult } from "@/features/employees/useBulkEmployeeActions";
import type { EmploymentStatus } from "@/types/domain";

type Mode = null | "status" | "location" | "manager" | "archive";

interface Props {
  selectedIds: string[];
  clearSelection: () => void;
}

export function EmployeesBulkBar({ selectedIds, clearSelection }: Props) {
  const { can } = useModulePermissions("employees");
  const canEdit = can("edit");
  const canDelete = can("delete");
  const [mode, setMode] = useState<Mode>(null);
  const update = useBulkUpdateEmployees();
  const softDelete = useBulkSoftDeleteEmployees();
  const busy = update.isPending || softDelete.isPending;
  const count = selectedIds.length;

  function reportResult(r: BulkResult, verb: string) {
    if (r.failed.length === 0) {
      toast.success(`${verb} ${r.ok} ${r.ok === 1 ? "employee" : "employees"}.`);
    } else {
      toast.error(`${verb} ${r.ok}, ${r.failed.length} failed. ${r.failed[0]?.message ?? ""}`);
    }
    setMode(null);
    if (r.ok > 0) clearSelection();
  }

  if (!canEdit || count === 0) return null;

  return (
    <>
      <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-md border bg-card/95 px-3 py-2 shadow-xs backdrop-blur">
        <span className="text-sm font-medium">{count} selected</span>
        <Button size="sm" variant="ghost" onClick={clearSelection} disabled={busy}>
          <X className="mr-1 h-3.5 w-3.5" /> Clear
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("status")}>
            <CircleDot className="mr-1.5 h-4 w-4" /> Set status
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("location")}>
            <MapPin className="mr-1.5 h-4 w-4" /> Set location
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setMode("manager")}>
            <UserCog className="mr-1.5 h-4 w-4" /> Set manager
          </Button>
          {canDelete && (
            <Button size="sm" variant="outline" className="text-destructive" disabled={busy} onClick={() => setMode("archive")}>
              <Archive className="mr-1.5 h-4 w-4" /> Archive
            </Button>
          )}
          {busy && <Loader2 className="ml-1 h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
      </div>

      {mode === "status" && (
        <SetStatusDialog
          count={count}
          onCancel={() => setMode(null)}
          onSubmit={async (status) => {
            const r = await update.mutateAsync({ ids: selectedIds, patch: { status } });
            reportResult(r, "Updated");
          }}
        />
      )}

      {mode === "location" && (
        <SetLocationDialog
          count={count}
          onCancel={() => setMode(null)}
          onSubmit={async (location_id) => {
            const r = await update.mutateAsync({ ids: selectedIds, patch: { location_id } });
            reportResult(r, "Updated");
          }}
        />
      )}

      {mode === "manager" && (
        <SetManagerDialog
          count={count}
          excludeIds={selectedIds}
          onCancel={() => setMode(null)}
          onSubmit={async (reporting_manager_id) => {
            const r = await update.mutateAsync({ ids: selectedIds, patch: { reporting_manager_id } });
            reportResult(r, "Updated");
          }}
        />
      )}

      {mode === "archive" && (
        <AlertDialog open onOpenChange={(o) => !o && setMode(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Archive {count} {count === 1 ? "employee" : "employees"}?</AlertDialogTitle>
              <AlertDialogDescription>
                Archived employees are hidden from lists but their history (attendance, payroll, leaves) is kept intact.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                onClick={async () => {
                  const r = await softDelete.mutateAsync({ ids: selectedIds });
                  reportResult(r, "Archived");
                }}
              >
                Archive
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}

function SetStatusDialog({ count, onCancel, onSubmit }: { count: number; onCancel: () => void; onSubmit: (s: EmploymentStatus) => Promise<void> }) {
  const statusesQ = useEmployeeStatuses();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set status for {count} {count === 1 ? "employee" : "employees"}</DialogTitle>
          <DialogDescription>Applied immediately to every selected employee.</DialogDescription>
        </DialogHeader>
        <OptionsSelect
          value={value}
          onValueChange={setValue}
          options={statusesQ.data}
          isLoading={statusesQ.isLoading}
          isError={statusesQ.isError}
          placeholder="Choose status"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button
            disabled={!value || busy}
            onClick={async () => {
              setBusy(true);
              try { await onSubmit(value as EmploymentStatus); } finally { setBusy(false); }
            }}
          >
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SetLocationDialog({ count, onCancel, onSubmit }: { count: number; onCancel: () => void; onSubmit: (id: string | null) => Promise<void> }) {
  const locationsQ = useLocations();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const options = useMemo(
    () => (locationsQ.data ?? []).map((l) => ({ value: l.id, label: l.name })),
    [locationsQ.data],
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set location for {count} {count === 1 ? "employee" : "employees"}</DialogTitle>
          <DialogDescription>Reassigns every selected employee to this outlet.</DialogDescription>
        </DialogHeader>
        <OptionsSelect
          value={value}
          onValueChange={setValue}
          options={options}
          isLoading={locationsQ.isLoading}
          isError={locationsQ.isError}
          leading={{ value: "__NONE__", label: "— No location —" }}
          placeholder="Choose outlet"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button
            disabled={!value || busy}
            onClick={async () => {
              setBusy(true);
              try { await onSubmit(value === "__NONE__" ? null : value); } finally { setBusy(false); }
            }}
          >
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SetManagerDialog({ count, excludeIds, onCancel, onSubmit }: { count: number; excludeIds: string[]; onCancel: () => void; onSubmit: (id: string | null) => Promise<void> }) {
  const employeesQ = useEmployees({});
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const excludeSet = useMemo(() => new Set(excludeIds), [excludeIds]);
  const options = useMemo(
    () =>
      (employeesQ.data ?? [])
        .filter((e) => !excludeSet.has(e.id))
        .map((e) => ({ value: e.id, label: `${e.first_name} ${e.last_name} (${e.employee_code})` })),
    [employeesQ.data, excludeSet],
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set manager for {count} {count === 1 ? "employee" : "employees"}</DialogTitle>
          <DialogDescription>
            Selected employees are excluded from the list to prevent self-management. Circular reporting chains are blocked by the database.
          </DialogDescription>
        </DialogHeader>
        <OptionsSelect
          value={value}
          onValueChange={setValue}
          options={options}
          isLoading={employeesQ.isLoading}
          isError={employeesQ.isError}
          leading={{ value: "__NONE__", label: "— No manager —" }}
          placeholder="Choose manager"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button
            disabled={!value || busy}
            onClick={async () => {
              setBusy(true);
              try { await onSubmit(value === "__NONE__" ? null : value); } finally { setBusy(false); }
            }}
          >
            {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
