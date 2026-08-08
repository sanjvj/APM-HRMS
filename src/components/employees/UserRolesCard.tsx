import { useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Shield, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { OptionsSelect } from "@/components/common/OptionsSelect";
import { toast } from "@/hooks/use-toast";
import {
  useAssignUserRole,
  useLocations,
  useRemoveUserRole,
  useRoles,
  useUserRoles,
} from "@/features/employees";
import type { AppRole } from "@/types/domain";

interface Props {
  userId: string;
}

// Seniority order from most → least senior. Used to compute promote/demote targets.
const HIERARCHY: AppRole[] = ["MD", "LEADER", "MANAGER", "SUPERVISOR", "HR", "IC"];

/**
 * Admin card to assign / remove app roles for the linked auth user, and
 * optionally scope the assignment to a branch (location). Backed by the
 * `roles-admin` edge function so MD gating and audit logs are
 * enforced server-side.
 */
export function UserRolesCard({ userId }: Props) {
  const rolesQ = useUserRoles(userId);
  const roleOptions = useRoles();
  const locationsQ = useLocations();
  const assignMut = useAssignUserRole(userId);
  const removeMut = useRemoveUserRole(userId);

  const [role, setRole] = useState<string>("");
  const [locationId, setLocationId] = useState<string>("__none");
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const locationName = (lid: string | null) =>
    lid ? (locationsQ.data ?? []).find((l) => l.id === lid)?.name ?? "—" : "All branches";

  async function onAssign() {
    if (!role) return;
    try {
      await assignMut.mutateAsync({
        role: role as AppRole,
        locationId: locationId === "__none" ? null : locationId,
      });
      toast({ title: "Role assigned" });
      setRole("");
      setLocationId("__none");
    } catch (err) {
      toast({
        title: "Couldn't assign role",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  }

  async function onRemove(roleRowId: string) {
    try {
      await removeMut.mutateAsync(roleRowId);
      toast({ title: "Role removed" });
    } catch (err) {
      toast({
        title: "Couldn't remove role",
        description: (err as Error).message,
        variant: "destructive",
      });
    }
  }

  /** Swap the current role assignment for a new one, preserving branch scope. */
  async function onChangeRole(
    row: { id: string; role: AppRole; location_id: string | null },
    nextRole: AppRole,
    label: "Promoted" | "Demoted" | "Role changed",
  ) {
    if (nextRole === row.role) return;
    setBusyRowId(row.id);
    try {
      await assignMut.mutateAsync({ role: nextRole, locationId: row.location_id });
      await removeMut.mutateAsync(row.id);
      toast({ title: `${label} to ${nextRole}` });
    } catch (err) {
      toast({
        title: "Couldn't change role",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      setBusyRowId(null);
    }
  }

  function neighbor(current: AppRole, direction: -1 | 1): AppRole | null {
    const idx = HIERARCHY.indexOf(current);
    if (idx === -1) return null;
    // -1 = promote (move toward index 0 = more senior); +1 = demote.
    const target = idx + direction;
    return target >= 0 && target < HIERARCHY.length ? HIERARCHY[target] : null;
  }


  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Shield className="h-4 w-4" /> Roles & branch access
        </CardTitle>
        <CardDescription>
          Grant app roles to this login. A branch scopes the role to a specific location.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Existing roles */}
        <div className="space-y-2">
          {rolesQ.isLoading ? (
            <div className="text-sm text-muted-foreground">Loading roles…</div>
          ) : (rolesQ.data ?? []).length === 0 ? (
            <div className="text-sm text-muted-foreground">No roles assigned yet.</div>
          ) : (
            (rolesQ.data ?? []).map((r) => {
              const promoteTo = neighbor(r.role as AppRole, -1);
              const demoteTo = neighbor(r.role as AppRole, 1);
              const rowBusy = busyRowId === r.id;
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/30 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{r.role}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {locationName(r.location_id)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => promoteTo && onChangeRole(r, promoteTo, "Promoted")}
                      disabled={!promoteTo || rowBusy}
                      title={promoteTo ? `Promote to ${promoteTo}` : "Already at top rank"}
                    >
                      {rowBusy ? (
                        <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                      ) : (
                        <ArrowUp className="mr-1 h-4 w-4" />
                      )}
                      Promote{promoteTo ? ` → ${promoteTo}` : ""}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => demoteTo && onChangeRole(r, demoteTo, "Demoted")}
                      disabled={!demoteTo || rowBusy}
                      title={demoteTo ? `Demote to ${demoteTo}` : "Already at lowest rank"}
                    >
                      <ArrowDown className="mr-1 h-4 w-4" />
                      Demote{demoteTo ? ` → ${demoteTo}` : ""}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemove(r.id)}
                      disabled={removeMut.isPending || rowBusy}
                    >
                      <Trash2 className="mr-1 h-4 w-4" /> Remove
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Assign new */}
        <div className="grid gap-3 sm:grid-cols-[1fr,1fr,auto] sm:items-end">
          <div>
            <Label className="text-xs">Role</Label>
            <OptionsSelect
              value={role}
              onValueChange={setRole}
              options={roleOptions.data}
              isLoading={roleOptions.isLoading}
              isError={roleOptions.isError}
              placeholder="Select role"
            />
          </div>
          <div>
            <Label className="text-xs">Branch (optional)</Label>
            <OptionsSelect
              value={locationId}
              onValueChange={setLocationId}
              options={(locationsQ.data ?? []).map((l) => ({ value: l.id, label: l.name }))}
              isLoading={locationsQ.isLoading}
              isError={locationsQ.isError}
              leading={{ value: "__none", label: "All branches" }}
              placeholder="All branches"
            />
          </div>
          <Button onClick={onAssign} disabled={!role || assignMut.isPending}>
            {assignMut.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-2 h-4 w-4" />
            )}
            Assign
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
