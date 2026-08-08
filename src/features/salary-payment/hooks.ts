import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { salaryPaymentsApi, type PaymentMode } from "@/api/salaryPayments";

const KEY = ["salary-payment"] as const;

export function useSalaryPaymentConfig(employeeId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, "config", employeeId],
    enabled: !!employeeId,
    queryFn: () => salaryPaymentsApi.getConfig(employeeId!),
  });
}

export function useUpdateSalaryPaymentConfig(employeeId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      payment_mode: PaymentMode;
      bank_name?: string | null;
      account_holder_name?: string | null;
      account_number?: string | null;
      ifsc_code?: string | null;
      bank_branch?: string | null;
      bank_amount_paise?: number;
      cash_amount_paise?: number;
      effective_from?: string | null;
      reason?: string | null;
      notes?: string | null;
    }) => salaryPaymentsApi.updateConfig({ employee_id: employeeId, ...payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...KEY, "config", employeeId] });
      qc.invalidateQueries({ queryKey: [...KEY, "dashboard"] });
    },
  });
}

export function useSalaryPaymentHistory(employeeId?: string) {
  return useQuery({
    queryKey: [...KEY, "history", employeeId ?? "all"],
    queryFn: () => salaryPaymentsApi.listHistory(employeeId),
  });
}

export function useSalaryPaymentDashboard(scope: "employee" | "hr" | "payroll" | "finance" | "executive", employeeId?: string) {
  return useQuery({
    queryKey: [...KEY, "dashboard", scope, employeeId ?? ""],
    queryFn: () => salaryPaymentsApi.dashboard(scope, employeeId),
  });
}

export function useSalaryChangeRequests() {
  return useQuery({ queryKey: [...KEY, "change-requests"], queryFn: () => salaryPaymentsApi.listChangeRequests() });
}
