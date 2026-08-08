import { supabase } from "./client";
import { toAppError } from "@/lib/errors";
import type {
  AppRole,
  Employee,
  EmployeeInsert,
  EmployeeUpdate,
  EmploymentStatus,
} from "@/types/domain";

export interface EmployeeListFilters {
  locationId?: string | null;
  intendedRole?: AppRole | null;
  status?: EmploymentStatus | null;
  search?: string | null;
  includeArchived?: boolean;
}

async function invokeEmployees<T>(
  action: string,
  body: Record<string, unknown> = {},
  fallback?: (err: unknown) => string,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "employees-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, fallback?.(error) ?? "Couldn't load employee data. Please try again.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export async function listEmployees(filters: EmployeeListFilters = {}): Promise<Employee[]> {
  return invokeEmployees<Employee[]>("list", { filters });
}

export async function getEmployeeById(id: string): Promise<Employee | null> {
  return invokeEmployees<Employee | null>("get", { id });
}

export async function getMyEmployee(_userId?: string): Promise<Employee | null> {
  const { data, error } = await supabase.functions.invoke<{
    employee?: Employee | null;
    error?: string;
  }>("current-auth-profile", { method: "GET" });
  if (error) throw toAppError(error, "Couldn’t load your employee profile. Please try again.");
  if (data?.error) throw new Error(data.error);
  return data?.employee ?? null;
}

export async function createEmployee(payload: EmployeeInsert): Promise<Employee> {
  return invokeEmployees<Employee>("create", { payload }, friendlyEmployeeError);
}

export async function createEmployeeLogin(input: {
  email: string;
  password?: string;
  employeeId?: string;
}): Promise<{ id: string; email: string; employee_id: string; temporary_password?: string }> {
  return invokeEmployees<{ id: string; email: string; employee_id: string; temporary_password?: string }>(
    "create-auth-user",
    input,
  );
}

export async function updateEmployee(id: string, patch: EmployeeUpdate): Promise<Employee> {
  return invokeEmployees<Employee>("update", { id, patch }, friendlyEmployeeError);
}

export async function softDeleteEmployee(id: string): Promise<void> {
  await invokeEmployees<{ id: string }>("soft-delete", { id });
}

export async function restoreEmployee(id: string): Promise<Employee> {
  return invokeEmployees<Employee>("restore", { id });
}

export interface AuthUserSummary {
  id: string;
  email: string | null;
}

export interface UnlinkedAuthUser extends AuthUserSummary {
  created_at: string;
}

export class EmailMismatchError extends Error {
  employeeEmail: string | null;
  authEmail: string | null;
  constructor(employeeEmail: string | null, authEmail: string | null) {
    super("EMAIL_MISMATCH");
    this.name = "EmailMismatchError";
    this.employeeEmail = employeeEmail;
    this.authEmail = authEmail;
  }
}

export async function linkEmployeeToUser(
  employeeId: string,
  userId: string,
  options: { allowEmailMismatch?: boolean } = {},
): Promise<Employee> {
  // Bypass invokeEmployees so we can surface the structured EMAIL_MISMATCH
  // payload to the UI for an admin override prompt.
  const { data, error } = await supabase.functions.invoke<{
    data?: Employee;
    error?: string;
    details?: { employee_email: string | null; auth_email: string | null };
  }>("employees-admin", {
    body: {
      action: "link",
      id: employeeId,
      userId,
      allowEmailMismatch: options.allowEmailMismatch ?? false,
    },
  });
  if (error) throw toAppError(error, "Couldn't link this user. Please try again.");
  if (data?.error === "EMAIL_MISMATCH") {
    throw new EmailMismatchError(
      data.details?.employee_email ?? null,
      data.details?.auth_email ?? null,
    );
  }
  if (data?.error) throw new Error(data.error);
  return data?.data as Employee;
}

export async function unlinkEmployeeUser(employeeId: string): Promise<Employee> {
  return invokeEmployees<Employee>("unlink", { id: employeeId });
}

export async function lookupAuthUser(
  query: { userId?: string; email?: string },
): Promise<AuthUserSummary | null> {
  return invokeEmployees<AuthUserSummary | null>("lookup-user", query);
}

export async function listUnlinkedAuthUsers(): Promise<UnlinkedAuthUser[]> {
  return invokeEmployees<UnlinkedAuthUser[]>("list-unlinked-users");
}

export async function deleteAuthUser(userId: string): Promise<{ id: string }> {
  return invokeEmployees<{ id: string }>("delete-auth-user", { userId });
}

export async function clearAllUnlinkedAuthUsers(): Promise<{ deleted: number; failed: Array<{ id: string; error: string }> }> {
  return invokeEmployees("clear-all-unlinked");
}

export async function bulkProvisionLogin(id: string, pin: string): Promise<{ identifier: string; secret: string }> {
  return invokeEmployees("bulk-provision-login", { id, password: pin });
}

export async function clearMustChangePassword(): Promise<{ ok: true }> {
  return invokeEmployees("clear-must-change-password");
}

export async function setMyPin(pin: string): Promise<{ ok: true }> {
  return invokeEmployees("set-my-pin", { pin });
}

export async function setEmployeePin(
  id: string,
  pin?: string,
): Promise<{ pin: string }> {
  return invokeEmployees<{ pin: string }>("set-pin", { id, pin });
}

export async function disableCodeLogin(id: string): Promise<Employee> {
  return invokeEmployees<Employee>("disable-code-login", { id });
}

export async function revealEmployeePin(id: string): Promise<{ pin: string | null; reason?: string }> {
  return invokeEmployees<{ pin: string | null; reason?: string }>("reveal-pin", { id });
}

export async function setEmployeePassword(id: string, password: string): Promise<{ ok: true }> {
  return invokeEmployees<{ ok: true }>("set-password", { id, password });
}

export async function setEmployeeLoginEmail(id: string, email: string): Promise<{ ok: true; email: string }> {
  return invokeEmployees<{ ok: true; email: string }>("set-email", { id, email });
}

export async function revealEmployeePassword(id: string): Promise<{ password: string | null; reason?: string }> {
  return invokeEmployees<{ password: string | null; reason?: string }>("reveal-password", { id });
}

function friendlyEmployeeError(err: unknown): string {
  const msg = (err as { message?: string } | undefined)?.message?.toLowerCase() ?? "";
  if (msg.includes("employees_email_active_uidx") || msg.includes("duplicate key") && msg.includes("email"))
    return "An employee with this email already exists.";
  if (msg.includes("employees_employee_code_active_uidx"))
    return "This employee code is already in use.";
  if (msg.includes("own manager")) return "Employee cannot be their own manager.";
  if (msg.includes("own reporting tree"))
    return "You can't assign a manager who reports to this employee.";
  if (msg.includes("manager does not exist"))
    return "Selected manager does not exist.";
  return "Couldn't save the employee. Please review the form and try again.";
}
