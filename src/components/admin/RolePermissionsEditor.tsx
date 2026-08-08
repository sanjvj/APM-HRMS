import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { rolePermissionsApi } from "@/api";
import { PERMISSION_ACTIONS, type PermissionAction, type RolePermissionRow } from "@/api/rolePermissions";
import type { AppRole } from "@/types/domain";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";

const MODULES: { key: string; label: string }[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "employees", label: "Employees" },
  { key: "chat", label: "Chat" },
  { key: "onboarding", label: "Onboarding" },
  { key: "referrals", label: "Referral Hub" },
  { key: "resignations", label: "Resignations" },
  { key: "attendance", label: "Time & Attendance" },
  { key: "leaves", label: "Leaves" },
  { key: "payroll", label: "Payroll" },
  { key: "projects", label: "Projects" },
  { key: "appraisal", label: "Appraisal" },
  { key: "leaderboard", label: "Leaderboard" },
  { key: "disciplinary", label: "Discipline & Awards" },
  { key: "helpdesk", label: "Helpdesk" },
  { key: "handbook", label: "Handbooks & SOPs" },
  { key: "face_kiosk", label: "Face Kiosk & Biometrics" },
  { key: "admin_settings", label: "Admin Settings" },
];
const ROLES: readonly AppRole[] = ["MD", "HR", "LEADER", "MANAGER", "SUPERVISOR", "IC"] as const;

export function RolePermissionsEditor() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["role_permissions"],
    queryFn: rolePermissionsApi.listRolePermissions,
  });

  const update = useMutation({
    mutationFn: async (input: { role: AppRole; module: string; permissions: RolePermissionRow["permissions"] }) => {
      await rolePermissionsApi.upsertRolePermission(input.role, input.module, input.permissions);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["role_permissions"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }

  const lookup = new Map<string, RolePermissionRow["permissions"]>();
  for (const r of data ?? []) lookup.set(`${r.role}::${r.module_name}`, r.permissions);

  function toggle(role: AppRole, module: string, action: PermissionAction, val: boolean) {
    const current = lookup.get(`${role}::${module}`) ?? {};
    const next = { ...current, [action]: val };
    update.mutate({ role, module, permissions: next });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Role permissions</h2>
        <p className="text-sm text-muted-foreground">
          Toggle what each role can do per module. MD always overrides.
        </p>
      </div>
      {ROLES.map((role) => (
        <Card key={role}>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{role}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background z-10">
                  <tr className="text-left text-muted-foreground">
                    <th className="py-1 pr-4">Module</th>
                    {PERMISSION_ACTIONS.map((a) => (
                      <th key={a} className="px-2 capitalize">{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MODULES.map((m) => {
                    const perms = lookup.get(`${role}::${m.key}`) ?? {};
                    return (
                      <tr key={m.key} className="border-t">
                        <td className="py-2 pr-4 font-medium">{m.label}</td>
                        {PERMISSION_ACTIONS.map((a) => (
                          <td key={a} className="px-2">
                            <Checkbox
                              checked={role === "MD" ? true : Boolean(perms[a])}
                              disabled={role === "MD" || update.isPending}
                              onCheckedChange={(v) => toggle(role, m.key, a, Boolean(v))}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
