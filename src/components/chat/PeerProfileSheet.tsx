import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router-compat";
import { Briefcase, Building2, CalendarDays, Mail, MapPin, Phone, UserCog } from "lucide-react";
import * as chatApi from "@/api/chat";
import { useHasRole } from "@/features/auth/useRoles";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";

function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function Row({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="break-words text-sm">{value}</p>
      </div>
    </div>
  );
}

export function PeerProfileSheet({
  open,
  onOpenChange,
  userId,
  fallbackName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string | null;
  fallbackName?: string | null;
}) {
  const isExec = useHasRole(["MD", "HR"]);
  const q = useQuery({
    queryKey: ["chat-peer-profile", userId],
    queryFn: () => chatApi.getPeerProfile(userId as string),
    enabled: open && !!userId,
  });
  const p = q.data;
  const name = p?.full_name ?? fallbackName ?? "Contact";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-sm">
        <SheetHeader>
          <SheetTitle>Contact info</SheetTitle>
        </SheetHeader>

        <div className="mt-4 flex flex-col items-center text-center">
          <Avatar className="h-20 w-20">
            <AvatarFallback className="bg-primary/10 text-xl text-primary">{initials(name)}</AvatarFallback>
          </Avatar>
          <h3 className="mt-3 text-lg font-semibold">{name}</h3>
          {p?.employee_code && (
            <Badge variant="secondary" className="mt-1">{p.employee_code}</Badge>
          )}
        </div>

        <Separator className="my-4" />

        {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!q.isLoading && !p && (
          <p className="text-sm text-muted-foreground">No profile details available.</p>
        )}

        {p && (
          <div className="divide-y divide-border">
            <Row icon={Briefcase} label="Designation" value={p.designation} />
            <Row icon={Building2} label="Department" value={p.department} />
            <Row icon={MapPin} label="Location" value={p.location} />
            <Row icon={UserCog} label="Reporting manager" value={p.manager_name} />
            <Row icon={Mail} label="Work email" value={p.email} />
            <Row icon={Phone} label="Phone" value={p.phone} />
            <Row
              icon={CalendarDays}
              label="Date of joining"
              value={p.date_of_joining ? new Date(p.date_of_joining).toLocaleDateString() : null}
            />
          </div>
        )}

        {p && isExec && (
          <Link
            to={`/employees/${p.employee_id}`}
            className="mt-5 inline-block text-sm font-medium text-primary hover:underline"
            onClick={() => onOpenChange(false)}
          >
            View full profile
          </Link>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default PeerProfileSheet;
