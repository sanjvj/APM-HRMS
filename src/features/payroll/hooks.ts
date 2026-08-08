import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { payrollApi } from "@/api";

const KEYS = {
  config: ["payroll", "config"] as const,
  list: (f: { year?: number; month?: number; employee_id?: string }) =>
    ["payroll", "list", f] as const,
  payslip: (id: string) => ["payroll", "payslip", id] as const,
  calc: (employee_id: string, year: number, month: number) =>
    ["payroll", "calc", employee_id, year, month] as const,
};

export function usePayrollConfig() {
  return useQuery({
    queryKey: KEYS.config,
    queryFn: payrollApi.getPayrollConfig,
    staleTime: 5 * 60_000,
  });
}

export function usePayrollList(filters: { year?: number; month?: number; employee_id?: string } = {}) {
  return useQuery({
    queryKey: KEYS.list(filters),
    queryFn: () => payrollApi.listPayroll(filters),
  });
}

export function usePayslip(id: string | undefined) {
  return useQuery({
    queryKey: KEYS.payslip(id ?? ""),
    queryFn: () => payrollApi.getPayslip(id!),
    enabled: !!id,
  });
}

export function useCalculatePayroll() {
  return useMutation({
    mutationFn: payrollApi.calculatePayroll,
  });
}

export function useProcessPayroll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.processPayroll,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payroll"] }),
  });
}

export function useMarkPayrollPaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.markPayrollPaid,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payroll"] }),
  });
}

export function useEmployeePayrollSettings(employeeId: string | undefined) {
  return useQuery({
    queryKey: ["payroll", "settings", employeeId],
    queryFn: () => payrollApi.getEmployeePayrollSettings(employeeId!),
    enabled: !!employeeId,
  });
}

export function useUpdateEmployeePayrollSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.updateEmployeePayrollSettings,
    onSuccess: (_d, vars) => qc.invalidateQueries({ queryKey: ["payroll", "settings", vars.employee_id] }),
  });
}

export function useWelfareSummary(filters: { year?: number; month?: number } = {}) {
  return useQuery({
    queryKey: ["payroll", "welfare", filters],
    queryFn: () => payrollApi.getWelfareSummary(filters),
  });
}

export function useWelfarePayouts(filters: { year?: number; month?: number } = {}) {
  return useQuery({
    queryKey: ["payroll", "welfare-payouts", filters],
    queryFn: () => payrollApi.listWelfarePayouts(filters),
  });
}

export function useCreateWelfarePayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.createWelfarePayout,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll", "welfare-payouts"] });
      qc.invalidateQueries({ queryKey: ["payroll", "welfare"] });
    },
  });
}

export function useDeleteWelfarePayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.deleteWelfarePayout,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payroll", "welfare-payouts"] }),
  });
}



export function useAbscondPreview(employeeId: string | undefined) {
  return useQuery({
    queryKey: ["payroll", "abscond-preview", employeeId],
    queryFn: () => payrollApi.abscondPreview(employeeId!),
    enabled: !!employeeId,
  });
}

export function useAbscondLock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.abscondLock,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll"] });
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: ["salary-settlements"] });
    },
  });
}

export function useAbscondForfeit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.abscondForfeit,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payroll"] });
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: ["salary-settlements"] });
    },
  });
}

export function useSalarySettlements() {
  return useQuery({
    queryKey: ["salary-settlements"],
    queryFn: () => payrollApi.listSalarySettlements(),
  });
}
