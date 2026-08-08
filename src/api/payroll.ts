import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type { PayrollRecord, Employee } from "@/types/domain";

export interface PayrollComponent {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  calculation_type: "FIXED" | "PERCENTAGE" | "FORMULA";
  display_order: number;
  is_taxable: boolean;
  config_json: Record<string, unknown>;
}

export interface PayrollConfig {
  standard_working_days: number;
  lop_base: "GROSS" | "BASIC_HRA";
  allow_manager_view: boolean;
}

export interface PayrollAttendance {
  total_days: number;
  present_days: number;
  leave_days_paid: number;
  lop_days: number;
  fines_paise: number;
}

export interface PayrollLine {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  amount_paise: number;
  note?: string;
}

export interface PayrollCalculation {
  employee_id: string;
  period_year: number;
  period_month: number;
  attendance: PayrollAttendance;
  earnings: PayrollLine[];
  deductions: PayrollLine[];
  gross_paise: number;
  deductions_paise: number;
  net_paise: number;
  warnings: string[];
}

export type PayrollRecordWithEmployee = PayrollRecord & {
  employees?: Pick<Employee, "id" | "first_name" | "last_name" | "employee_code"> | null;
};

async function invokePayroll<T>(action: string, body: Record<string, unknown> = {}, fallback?: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "payroll-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, fallback ?? "Couldn't reach payroll service.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export async function getPayrollConfig(): Promise<{ config: PayrollConfig; components: PayrollComponent[] }> {
  return invokePayroll("config");
}

export async function calculatePayroll(input: {
  employee_id: string;
  year: number;
  month: number;
}): Promise<{ calculation: PayrollCalculation; employee: Employee }> {
  return invokePayroll("calculate", input);
}

export async function processPayroll(input: {
  employee_id: string;
  year: number;
  month: number;
}): Promise<{ record: PayrollRecord; calculation: PayrollCalculation }> {
  return invokePayroll("process", input);
}

export async function listPayroll(filters: {
  year?: number;
  month?: number;
  employee_id?: string;
} = {}): Promise<PayrollRecordWithEmployee[]> {
  return invokePayroll("list", filters);
}

export async function getPayslip(id: string): Promise<PayrollRecordWithEmployee> {
  return invokePayroll("payslip", { id });
}

export async function markPayrollPaid(id: string): Promise<PayrollRecord> {
  return invokePayroll("mark_paid", { id });
}

// Legacy helper kept for callers that want a quick employee-scoped list.
export async function listPayrollForEmployee(employeeId: string): Promise<PayrollRecordWithEmployee[]> {
  return listPayroll({ employee_id: employeeId });
}

export interface EmployeePayrollSettings {
  pf_enabled: boolean;
  esi_enabled: boolean;
  payroll_locked: boolean;
  abscond: boolean;
  abscond_date?: string | null;
  lock_reason?: string | null;
  notes?: string | null;
}

export async function getEmployeePayrollSettings(employee_id: string): Promise<EmployeePayrollSettings> {
  return invokePayroll("settings_get", { employee_id });
}

export async function updateEmployeePayrollSettings(input: {
  employee_id: string;
  patch: Partial<EmployeePayrollSettings>;
}): Promise<EmployeePayrollSettings> {
  return invokePayroll("settings_upsert", input);
}

export type WelfareSource = "LATE" | "SHORT_WORK" | "DISCIPLINARY" | "ABSCOND_FORFEIT" | "OTHER" | "PAYOUT";

export interface WelfareEntry {
  id: string;
  employee_id: string;
  source: WelfareSource;
  amount_paise: number;
  period_year: number;
  period_month: number;
  notes: string | null;
  created_at: string;
  employees?: { id: string; first_name: string; last_name: string; employee_code: string } | null;
}

export interface WelfarePayout {
  id: string;
  payout_date: string;
  beneficiary_employee_id: string | null;
  beneficiary_name: string | null;
  purpose: string;
  amount_paise: number;
  notes: string | null;
  created_at: string;
  employees?: { id: string; first_name: string; last_name: string; employee_code: string } | null;
}

export async function getWelfareSummary(filters: { year?: number; month?: number } = {}): Promise<{
  entries: WelfareEntry[];
  totals: Partial<Record<WelfareSource, number>>;
  grand_total: number;
}> {
  return invokePayroll("welfare_summary", filters);
}

export async function listWelfarePayouts(filters: { year?: number; month?: number } = {}): Promise<{
  entries: WelfarePayout[];
  total: number;
}> {
  return invokePayroll("welfare_payout_list", filters);
}

export async function createWelfarePayout(input: {
  payout_date: string;
  purpose: string;
  amount_paise: number;
  beneficiary_name?: string | null;
  beneficiary_employee_id?: string | null;
  notes?: string | null;
}): Promise<WelfarePayout> {
  return invokePayroll("welfare_payout_create", input);
}

export async function deleteWelfarePayout(id: string): Promise<{ id: string }> {
  return invokePayroll("welfare_payout_delete", { id });
}

// ---------- Absconding protocol ----------
export interface AbscondPreview {
  employee: {
    id: string;
    first_name: string;
    last_name: string;
    employee_code: string;
    employment_type: "R" | "NR";
    employment_status: string | null;
    ctc_paise: number | null;
  };
  pending_paise: number;
  monthly_gross_paise: number;
}

export interface SalarySettlement {
  id: string;
  employee_id: string;
  action_type: "LOCK" | "FORFEIT";
  amount_paise: number;
  prior_status: string | null;
  new_status: string | null;
  acted_by: string | null;
  notes: string | null;
  created_at: string;
  employees?: {
    id: string;
    first_name: string;
    last_name: string;
    employee_code: string;
    employment_type: "R" | "NR" | null;
    employment_status: string | null;
  } | null;
}

export async function abscondPreview(employee_id: string): Promise<AbscondPreview> {
  return invokePayroll("abscond_preview", { employee_id });
}
export async function abscondLock(input: { employee_id: string; notes?: string }): Promise<SalarySettlement> {
  return invokePayroll("abscond_lock", input);
}
export async function abscondForfeit(input: { employee_id: string; confirm: string; notes?: string }): Promise<SalarySettlement> {
  return invokePayroll("abscond_forfeit", input);
}
export async function listSalarySettlements(): Promise<SalarySettlement[]> {
  return invokePayroll("settlements_list");
}


