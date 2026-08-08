import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { statutoryApi } from "@/api/statutory";
import { toast } from "sonner";

export function useStatutoryConfig() {
  return useQuery({
    queryKey: ["statutory", "config"],
    queryFn: () => statutoryApi.getConfig(),
    staleTime: 60_000,
  });
}

export function useStatutoryVersions(scheme?: "ESI" | "PF") {
  return useQuery({
    queryKey: ["statutory", "versions", scheme ?? "ALL"],
    queryFn: () => statutoryApi.listVersions(scheme),
  });
}

export function useCreateStatutoryVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Parameters<typeof statutoryApi.createVersion>[0]) =>
      statutoryApi.createVersion(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["statutory", "versions"] });
      qc.invalidateQueries({ queryKey: ["statutory", "config"] });
      toast.success("Version created");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to create version"),
  });
}

export function useActivateStatutoryVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => statutoryApi.activateVersion(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["statutory", "versions"] });
      qc.invalidateQueries({ queryKey: ["statutory", "config"] });
      toast.success("Version activated");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to activate"),
  });
}

export function useEmployeeStatutory(employeeId: string | undefined) {
  return useQuery({
    queryKey: ["statutory", "employee", employeeId],
    queryFn: () => statutoryApi.getEmployeeStatutory(employeeId!),
    enabled: !!employeeId,
  });
}

export function useUpdateEmployeeStatutory(employeeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { patch: Record<string, unknown>; reason?: string }) =>
      statutoryApi.updateEmployeeStatutory(employeeId, payload.patch, payload.reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["statutory", "employee", employeeId] });
      qc.invalidateQueries({ queryKey: ["statutory", "history", employeeId] });
      toast.success("Statutory settings updated");
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed to update"),
  });
}

export function useEmployeeStatutoryDashboard() {
  return useQuery({
    queryKey: ["statutory", "employee-dashboard"],
    queryFn: () => statutoryApi.employeeDashboard(),
  });
}

export function useStatutoryHrStats() {
  return useQuery({ queryKey: ["statutory", "hr-stats"], queryFn: () => statutoryApi.hrStats() });
}

export function useStatutoryPayrollStats(year: number, month: number) {
  return useQuery({
    queryKey: ["statutory", "payroll-stats", year, month],
    queryFn: () => statutoryApi.payrollStats(year, month),
  });
}

export function useStatutoryExecutiveStats() {
  return useQuery({
    queryKey: ["statutory", "exec-stats"],
    queryFn: () => statutoryApi.executiveStats(),
  });
}

export function useStatutoryHistory(employeeId?: string) {
  return useQuery({
    queryKey: ["statutory", "history", employeeId ?? "all"],
    queryFn: () => statutoryApi.history(employeeId),
  });
}

export function useStatutoryReport(kind: string, year?: number, month?: number, enabled = false) {
  return useQuery({
    queryKey: ["statutory", "report", kind, year, month],
    queryFn: () => statutoryApi.report(kind, year, month),
    enabled,
  });
}
