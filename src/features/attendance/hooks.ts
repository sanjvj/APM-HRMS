import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { attendanceApi, shiftsApi } from "@/api";
import { supabase } from "@/integrations/supabase/client";
import type { AttendanceLog, EmployeeShift, Shift } from "@/types/domain";

export interface FacePunch {
  id: string;
  employee_id: string;
  punch_type: "IN" | "OUT" | string;
  punched_at: string;
}

export interface DayPunchSummary {
  punches: FacePunch[];
  firstIn: string | null;
  lastOut: string | null;
  lastPunch: FacePunch | null;
  isCurrentlyIn: boolean;
  workedMinutes: number;
  breakMinutes: number;
  openSinceMinutes: number; // minutes since last IN if currently in (live)
}

export function summarizeDayPunches(punches: FacePunch[], now: Date = new Date()): DayPunchSummary {
  const sorted = [...punches].sort((a, b) => a.punched_at.localeCompare(b.punched_at));
  let worked = 0;
  let brk = 0;
  let firstIn: string | null = null;
  let lastOut: string | null = null;
  let openIn: string | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i];
    if (p.punch_type === "IN") {
      if (!firstIn) firstIn = p.punched_at;
      openIn = p.punched_at;
      // gap from previous OUT to this IN = break
      const prev = sorted[i - 1];
      if (prev && prev.punch_type === "OUT") {
        brk += Math.max(0, (new Date(p.punched_at).getTime() - new Date(prev.punched_at).getTime()) / 60000);
      }
    } else if (p.punch_type === "OUT") {
      lastOut = p.punched_at;
      if (openIn) {
        worked += Math.max(0, (new Date(p.punched_at).getTime() - new Date(openIn).getTime()) / 60000);
        openIn = null;
      }
    }
  }
  const isCurrentlyIn = openIn !== null;
  let openSince = 0;
  if (isCurrentlyIn && openIn) {
    openSince = Math.max(0, (now.getTime() - new Date(openIn).getTime()) / 60000);
    worked += openSince;
  }
  return {
    punches: sorted,
    firstIn,
    lastOut,
    lastPunch: sorted[sorted.length - 1] ?? null,
    isCurrentlyIn,
    workedMinutes: Math.floor(worked),
    breakMinutes: Math.floor(brk),
    openSinceMinutes: Math.floor(openSince),
  };
}

export function useFacePunches(input: { employeeId?: string; fromDate: string; toDate: string }) {
  return useQuery({
    queryKey: ["face_punches", input.employeeId ?? "all", input.fromDate, input.toDate],
    queryFn: async (): Promise<FacePunch[]> => {
      // punched_at is timestamptz; compare against ISO of day boundaries in local time
      const fromIso = new Date(`${input.fromDate}T00:00:00`).toISOString();
      const toIso = new Date(`${input.toDate}T23:59:59.999`).toISOString();
      let q = supabase
        .from("face_attendance_logs")
        .select("id, employee_id, punch_type, punched_at")
        .gte("punched_at", fromIso)
        .lte("punched_at", toIso)
        .order("punched_at", { ascending: true });
      if (input.employeeId) q = q.eq("employee_id", input.employeeId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as FacePunch[];
    },
    enabled: !!input.fromDate && !!input.toDate,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}

const KEYS = {
  list: (employeeId: string, from: string, to: string) =>
    ["attendance", "list", employeeId || "all", from, to] as const,
  config: ["attendance", "config"] as const,
  shifts: ["shifts"] as const,
  empShifts: (id: string) => ["employee_shifts", id] as const,
  currentShift: (id: string) => ["employee_shift_current", id] as const,
  permissions: (from: string, to: string) => ["late_permissions", from, to] as const,
  fineState: (id: string, y: number, m: number) => ["fine_state", id, y, m] as const,
};

export function usePermissions(input: { fromDate: string; toDate: string }) {
  return useQuery({
    queryKey: KEYS.permissions(input.fromDate, input.toDate),
    queryFn: () => attendanceApi.listPermissions(input),
    enabled: !!input.fromDate && !!input.toDate,
  });
}

export function useDecidePermission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: attendanceApi.decidePermission,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["late_permissions"] }),
  });
}

export function useCompensatePermission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: attendanceApi.compensatePermission,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["late_permissions"] }),
  });
}

export function useFineState(input: { employeeId?: string; year?: number; month?: number }) {
  const id = input.employeeId ?? "self";
  const y = input.year ?? new Date().getFullYear();
  const m = input.month ?? new Date().getMonth() + 1;
  return useQuery({
    queryKey: KEYS.fineState(id, y, m),
    queryFn: () => attendanceApi.getFineState(input),
  });
}

export function useAttendance(input: { employeeId?: string; fromDate: string; toDate: string }) {
  return useQuery({
    queryKey: KEYS.list(input.employeeId ?? "", input.fromDate, input.toDate),
    queryFn: () => attendanceApi.listAttendance(input),
    enabled: !!input.fromDate && !!input.toDate,
  });
}

export function useAttendanceConfig() {
  return useQuery({
    queryKey: KEYS.config,
    queryFn: attendanceApi.getAttendanceConfig,
    staleTime: 5 * 60_000,
  });
}

export function useUpsertAttendance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: attendanceApi.upsertAttendance,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["attendance"] }),
  });
}

export function useShifts() {
  return useQuery<Shift[]>({ queryKey: KEYS.shifts, queryFn: shiftsApi.listShifts });
}

export function useEmployeeShifts(employeeId: string | undefined) {
  return useQuery<EmployeeShift[]>({
    queryKey: KEYS.empShifts(employeeId ?? ""),
    queryFn: () => shiftsApi.listEmployeeShifts(employeeId!),
    enabled: !!employeeId,
  });
}

export function useCurrentEmployeeShift(employeeId: string | undefined) {
  return useQuery({
    queryKey: KEYS.currentShift(employeeId ?? ""),
    queryFn: () => shiftsApi.getCurrentEmployeeShift(employeeId!),
    enabled: !!employeeId,
  });
}

export function useAssignShift(employeeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: shiftsApi.assignShift,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.empShifts(employeeId) });
      qc.invalidateQueries({ queryKey: KEYS.currentShift(employeeId) });
    },
  });
}

export function useEndShiftAssignment(employeeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, effectiveTo }: { id: string; effectiveTo: string }) =>
      shiftsApi.endShiftAssignment(id, effectiveTo),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEYS.empShifts(employeeId) });
      qc.invalidateQueries({ queryKey: KEYS.currentShift(employeeId) });
    },
  });
}
