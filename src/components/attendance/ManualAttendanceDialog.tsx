import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { useEmployees } from "@/features/employees";
import { useUpsertAttendance } from "@/features/attendance";
import { attendanceApi } from "@/api";
import { toast } from "@/hooks/use-toast";
import { paiseToRupees } from "@/lib/format";
import type { AttendanceComputed } from "@/api/attendance";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  defaultEmployeeId?: string;
}

/**
 * Manual attendance entry. Calls the edge function to compute status / late /
 * fine in real time so HR sees the outcome before saving.
 */
export function ManualAttendanceDialog({ open, onOpenChange, defaultEmployeeId }: Props) {
  const employeesQ = useEmployees();
  const [employeeId, setEmployeeId] = useState<string>(defaultEmployeeId ?? "");
  const [logDate, setLogDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [checkIn, setCheckIn] = useState<string>("");
  const [checkOut, setCheckOut] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [preview, setPreview] = useState<AttendanceComputed | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const upsertMut = useUpsertAttendance();

  useEffect(() => {
    if (defaultEmployeeId) setEmployeeId(defaultEmployeeId);
  }, [defaultEmployeeId]);

  const employeeOptions = useMemo(
    () =>
      (employeesQ.data ?? []).map((e) => ({
        value: e.id,
        label: `${e.first_name} ${e.last_name} (${e.employee_code})`,
      })),
    [employeesQ.data],
  );

  const toIso = (date: string, time: string) =>
    time ? new Date(`${date}T${time.length === 5 ? `${time}:00` : time}+05:30`).toISOString() : null;

  async function runPreview() {
    if (!employeeId || !logDate) return;
    setPreviewing(true);
    try {
      const res = await attendanceApi.previewAttendance({
        employeeId,
        date: logDate,
        check_in: toIso(logDate, checkIn),
        check_out: toIso(logDate, checkOut),
      });
      setPreview(res.computed);
    } catch (err) {
      toast({ title: "Preview failed", description: (err as Error).message, variant: "destructive" });
    } finally {
      setPreviewing(false);
    }
  }

  async function onSave() {
    if (!employeeId || !logDate) {
      toast({ title: "Missing fields", description: "Employee and date are required.", variant: "destructive" });
      return;
    }
    try {
      await upsertMut.mutateAsync({
        employee_id: employeeId,
        log_date: logDate,
        check_in: toIso(logDate, checkIn),
        check_out: toIso(logDate, checkOut),
        notes: notes || null,
      });
      toast({ title: "Saved", description: "Attendance recorded." });
      onOpenChange(false);
      setPreview(null);
      setCheckIn("");
      setCheckOut("");
      setNotes("");
    } catch (err) {
      toast({ title: "Couldn't save", description: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manual attendance entry</DialogTitle>
          <DialogDescription>
            Use this until biometric integration is live. Status, late minutes and fines are computed by the server using the latest config.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="space-y-1">
            <Label>Employee</Label>
            <OptionsSelect
              value={employeeId}
              onValueChange={setEmployeeId}
              options={employeeOptions}
              isLoading={employeesQ.isLoading}
              isError={employeesQ.isError}
              placeholder="Select employee"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="d">Date</Label>
              <Input id="d" type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ci">Check in</Label>
              <Input id="ci" type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="co">Check out</Label>
              <Input id="co" type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="n">Notes (optional)</Label>
            <Textarea id="n" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>

          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium">Computed result</span>
              <Button size="sm" variant="outline" onClick={runPreview} disabled={!employeeId || !logDate || previewing}>
                {previewing ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : null}
                Preview
              </Button>
            </div>
            {preview ? (
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-muted-foreground">Status:</span> <span className="font-medium">{preview.status}</span></div>
                <div><span className="text-muted-foreground">Late:</span> {preview.late_minutes} min</div>
                <div><span className="text-muted-foreground">Worked:</span> {preview.worked_minutes} / {preview.scheduled_minutes} min</div>
                <div><span className="text-muted-foreground">Fine:</span> {paiseToRupees(preview.fine_paise)}</div>
                <div className="col-span-2 text-muted-foreground">{preview.reason}</div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">Click preview to see status, late, and fine.</p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={onSave} disabled={upsertMut.isPending}>
            {upsertMut.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save attendance
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
