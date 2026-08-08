import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  employeesApi,
  locationsApi,
  businessFunctionsApi,
  systemConfigApi,
  rolesApi,
} from "@/api";
import type {
  AppRole,
  Employee,
  EmployeeInsert,
  EmployeeUpdate,
} from "@/types/domain";
import type { EmployeeListFilters } from "@/api/employees";
import type { EnumOption } from "@/api/systemConfig";

const KEYS = {
  list: (f: EmployeeListFilters) => ["employees", "list", f] as const,
  detail: (id: string) => ["employees", "detail", id] as const,
  locations: ["locations"] as const,
  businessFunctions: ["businessFunctions"] as const,
  enumOptions: (name: string) => ["enum_options", name] as const,
};

export function useEmployees(filters: EmployeeListFilters = {}) {
  return useQuery({
    queryKey: KEYS.list(filters),
    queryFn: () => employeesApi.listEmployees(filters),
  });
}

export function useEmployee(id: string | undefined) {
  return useQuery({
    queryKey: KEYS.detail(id ?? "none"),
    queryFn: () => employeesApi.getEmployeeById(id!),
    enabled: !!id,
  });
}

export function useLocations() {
  return useQuery({ queryKey: KEYS.locations, queryFn: () => locationsApi.listLocations() });
}

export function useBusinessFunctions() {
  return useQuery({
    queryKey: KEYS.businessFunctions,
    queryFn: () => businessFunctionsApi.listBusinessFunctions(),
  });
}

/**
 * Generic dynamic option lists driven by `system_config`. Each list lives
 * under `enum_options.<name>` so options can change without a frontend rebuild.
 */
function useEnumOptions(name: string) {
  return useQuery<EnumOption[]>({
    queryKey: KEYS.enumOptions(name),
    queryFn: () => systemConfigApi.getEnumOptions(name),
    staleTime: 5 * 60 * 1000,
  });
}

export const useRoles = () => useEnumOptions("app_role");
export const useEmployeeStatuses = () => useEnumOptions("employment_status");
export const useEmploymentTypes = () => useEnumOptions("employment_type");

export function useCreateEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: EmployeeInsert) => employeesApi.createEmployee(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useUpdateEmployee(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: EmployeeUpdate) => employeesApi.updateEmployee(id, patch),
    onSuccess: (data: Employee) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.setQueryData(KEYS.detail(id), data);
      // Role changes propagate to the login's permissions — refresh anything
      // that renders a role.
      qc.invalidateQueries({ queryKey: ["user-roles"] });
      qc.invalidateQueries({ queryKey: ["authProfile"] });
      qc.invalidateQueries({ queryKey: ["roles"] });
      qc.invalidateQueries({ queryKey: ["role_permissions"] });
      qc.invalidateQueries({ queryKey: ["employee"] });
    },

  });
}

export function useSoftDeleteEmployee(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => employeesApi.softDeleteEmployee(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useRestoreEmployee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => employeesApi.restoreEmployee(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useLinkEmployeeUser(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { userId: string; allowEmailMismatch?: boolean }) => {
      const args = typeof input === "string" ? { userId: input } : input;
      return employeesApi.linkEmployeeToUser(id, args.userId, {
        allowEmailMismatch: args.allowEmailMismatch,
      });
    },
    onSuccess: (data: Employee) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.setQueryData(KEYS.detail(id), data);
    },
  });
}

export function useCreateEmployeeAuthUser(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; password?: string }) =>
      employeesApi.createEmployeeLogin({ ...input, employeeId: id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      qc.invalidateQueries({ queryKey: ["auth-user"] });
    },
  });
}

export function useUnlinkedAuthUsers(enabled = true) {
  return useQuery({
    queryKey: ["unlinked-auth-users"],
    queryFn: () => employeesApi.listUnlinkedAuthUsers(),
    enabled,
    staleTime: 30 * 1000,
  });
}

export function useUnlinkEmployeeUser(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => employeesApi.unlinkEmployeeUser(id),
    onSuccess: (data: Employee) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.setQueryData(KEYS.detail(id), data);
    },
  });
}

export function useDeleteAuthUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => employeesApi.deleteAuthUser(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: ["unlinked-auth-users"] });
      qc.invalidateQueries({ queryKey: ["auth-user"] });
    },
  });
}

export function useClearAllUnlinkedAuthUsers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => employeesApi.clearAllUnlinkedAuthUsers(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["unlinked-auth-users"] });
      qc.invalidateQueries({ queryKey: ["employees"] });
    },
  });
}

export function useSetEmployeePin(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pin?: string) => employeesApi.setEmployeePin(id, pin),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
    },
  });
}

export function useDisableCodeLogin(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => employeesApi.disableCodeLogin(id),
    onSuccess: (data: Employee) => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.setQueryData(KEYS.detail(id), data);
    },
  });
}

export function useRevealPin(id: string) {
  return useMutation({
    mutationFn: () => employeesApi.revealEmployeePin(id),
  });
}

export function useSetEmployeePassword(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => employeesApi.setEmployeePassword(id, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEYS.detail(id) }),
  });
}

export function useSetEmployeeLoginEmail(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => employeesApi.setEmployeeLoginEmail(id, email),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["employees"] });
      qc.invalidateQueries({ queryKey: KEYS.detail(id) });
      qc.invalidateQueries({ queryKey: ["auth-user"] });
    },
  });
}

export function useRevealEmployeePassword(id: string) {
  return useMutation({
    mutationFn: () => employeesApi.revealEmployeePassword(id),
  });
}

/** Resolve the auth user attached to an employee so the profile can show the linked email. */
export function useAuthUser(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["auth-user", userId ?? "none"],
    queryFn: async () => {
      try {
        return await employeesApi.lookupAuthUser({ userId: userId! });
      } catch {
        // Non-admins (e.g. self-view) may not be allowed to look up the auth
        // user. Treat as "unknown" rather than crashing the profile page.
        return null;
      }
    },
    enabled: !!userId,
    staleTime: 60 * 1000,
    retry: false,
    throwOnError: false,
  });
}

/** List the role assignments (with optional branch) for an auth user. */
export function useUserRoles(userId: string | null | undefined) {
  return useQuery({
    queryKey: ["user-roles", userId ?? "none"],
    queryFn: () => rolesApi.listUserRoles(userId!),
    enabled: !!userId,
  });
}

/** Invalidate every cache that depends on a user's app roles. */
function invalidateRoleDependentCaches(qc: ReturnType<typeof useQueryClient>, userId: string) {
  qc.invalidateQueries({ queryKey: ["user-roles", userId] });
  qc.invalidateQueries({ queryKey: ["authProfile"] });
  qc.invalidateQueries({ queryKey: ["roles"] });
  qc.invalidateQueries({ queryKey: ["role_permissions"] });
  qc.invalidateQueries({ queryKey: ["employees"] });
  qc.invalidateQueries({ queryKey: ["employee"] });
}

export function useAssignUserRole(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ role, locationId }: { role: AppRole; locationId: string | null }) =>
      rolesApi.assignUserRole(userId, role, locationId),
    onSuccess: () => invalidateRoleDependentCaches(qc, userId),
  });
}

export function useRemoveUserRole(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (roleRowId: string) => rolesApi.removeUserRole(roleRowId),
    onSuccess: () => invalidateRoleDependentCaches(qc, userId),
  });
}

