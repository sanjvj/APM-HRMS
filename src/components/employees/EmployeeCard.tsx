import { Link } from "@/lib/router-compat";
import { ArchiveRestore, Mail, MapPin } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { LoginTypeBadge, computeLoginType } from "@/components/employees/LoginTypeBadge";
import { roleBadgeClass, departmentBadgeClass } from "@/lib/employeeColors";

interface Props {
  employee: any;
  departmentName?: string | null;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  canManage: boolean;
  showArchived: boolean;
  isSuperAdmin: boolean;
  onRestore: (id: string) => void;
}

function initials(first?: string | null, last?: string | null) {
  return `${(first?.[0] ?? "").toUpperCase()}${(last?.[0] ?? "").toUpperCase()}` || "?";
}

export function EmployeeCard({
  employee: e,
  departmentName,
  selected,
  onToggleSelect,
  canManage,
  showArchived,
  isSuperAdmin,
  onRestore,
}: Props) {
  return (
    <Card
      className={`group relative overflow-hidden transition-all hover:shadow-md ${
        selected ? "ring-2 ring-primary" : ""
      }`}
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start gap-3">
          {canManage && !showArchived && (
            <Checkbox
              className="mt-1"
              checked={selected}
              onCheckedChange={() => onToggleSelect(e.id)}
              aria-label={`Select ${e.first_name} ${e.last_name}`}
            />
          )}
          <Avatar className="h-11 w-11 shrink-0">
            <AvatarFallback className="bg-primary/10 text-primary font-medium">
              {initials(e.first_name, e.last_name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <Link
              to={`/employees/${e.id}`}
              className="block truncate font-semibold hover:underline"
            >
              {e.first_name} {e.last_name}
            </Link>
            <div className="font-mono text-xs text-muted-foreground">{e.employee_code}</div>
            {e.designation && (
              <div className="truncate text-xs text-muted-foreground">{e.designation}</div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {e.intended_role && (
            <Badge className={roleBadgeClass(e.intended_role)}>
              {e.intended_role}
            </Badge>
          )}
          {(departmentName || e.business_function_name || e.department) && (
            <Badge
              className={departmentBadgeClass(
                departmentName || e.business_function_name || e.department,
              )}
            >
              {departmentName || e.business_function_name || e.department}
            </Badge>
          )}
          <Badge variant="secondary" className="text-[10px]">{e.status}</Badge>
          <Badge variant="outline" className="text-[10px]">{e.employment_type}</Badge>
          <LoginTypeBadge type={computeLoginType(e)} compact />
        </div>

        <div className="space-y-1 text-xs text-muted-foreground">
          {e.email && (
            <div className="flex items-center gap-1.5 truncate">
              <Mail className="h-3 w-3 shrink-0" />
              <span className="truncate">{e.email}</span>
            </div>
          )}
          {e.location_name && (
            <div className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{e.location_name}</span>
            </div>
          )}
        </div>

        {!e.policy_type && !showArchived && (
          <div className="rounded-md bg-amber-50 px-2 py-1 text-[10px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Missing policy
          </div>
        )}

        {showArchived && isSuperAdmin && (
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            onClick={() => onRestore(e.id)}
          >
            <ArchiveRestore className="mr-2 h-4 w-4" />
            Restore
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
