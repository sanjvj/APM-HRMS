import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Copy, KeyRound, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { biometricDevicesApi, locationsApi } from "@/api";
import type { BiometricDevice } from "@/api/biometricDevices";
import { useEmployees } from "@/features/employees";
import { toAppError } from "@/lib/errors";
import { toast } from "@/hooks/use-toast";
import { AsyncBoundary } from "@/components/common/AsyncBoundary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { formatDateTimeIST } from "@/lib/format";

const statusVariant: Record<BiometricDevice["status"], "default" | "secondary" | "destructive"> = {
  ACTIVE: "default",
  PAUSED: "secondary",
  REVOKED: "destructive",
};

export function BiometricDevicesSection() {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const devicesQ = useQuery({
    queryKey: ["biometric-devices"],
    queryFn: biometricDevicesApi.listDevices,
  });
  const locationsQ = useQuery({
    queryKey: ["locations"],
    queryFn: () => locationsApi.listLocations(false),
  });
  const punchesQ = useQuery({
    queryKey: ["recent-biometric-punches"],
    queryFn: () => biometricDevicesApi.listRecentPunches(50),
    refetchInterval: 15000,
  });

  const employeesQ = useEmployees();
  const employeeMap = useMemo(
    () => new Map((employeesQ.data ?? []).map((e) => [e.id, e])),
    [employeesQ.data],
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [issuedKey, setIssuedKey] = useState<{ device: BiometricDevice; key: string } | null>(null);
  const [rotatedKey, setRotatedKey] = useState<{ id: string; key: string } | null>(null);

  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: BiometricDevice["status"] }) =>
      biometricDevicesApi.updateDeviceStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["biometric-devices"] }),
    onError: (e) => toast({ title: toAppError(e).message, variant: "destructive" }),
  });

  const rotate = useMutation({
    mutationFn: (id: string) => biometricDevicesApi.rotateDeviceKey(id),
    onSuccess: (key, id) => {
      setRotatedKey({ id, key });
      qc.invalidateQueries({ queryKey: ["biometric-devices"] });
    },
    onError: (e) => toast({ title: toAppError(e).message, variant: "destructive" }),
  });

  const del = useMutation({
    mutationFn: biometricDevicesApi.deleteDevice,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["biometric-devices"] }),
    onError: (e) => toast({ title: toAppError(e).message, variant: "destructive" }),
  });

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: t("devices.copied") });
  };

  const ingestUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/biometric-ingest`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>{t("devices.title")}</CardTitle>
            <CardDescription>{t("devices.description")}</CardDescription>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {t("devices.add")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-md bg-muted/50 p-3 text-sm">
            <p className="font-medium mb-1">{t("devices.endpointLabel")}</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate text-xs">{ingestUrl}</code>
              <Button variant="ghost" size="icon" onClick={() => copy(ingestUrl)}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground mt-2">{t("devices.endpointHint")}</p>
          </div>

          <AsyncBoundary
            isLoading={devicesQ.isLoading}
            isError={devicesQ.isError}
            data={devicesQ.data}
          >
            {(devices) => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("devices.cols.label")}</TableHead>
                    <TableHead>{t("devices.cols.serial")}</TableHead>
                    <TableHead>{t("devices.cols.location")}</TableHead>
                    <TableHead>{t("devices.cols.status")}</TableHead>
                    <TableHead>{t("devices.cols.lastSeen")}</TableHead>
                    <TableHead>{t("devices.cols.keyPrefix")}</TableHead>
                    <TableHead className="text-right">{t("devices.cols.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {devices.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        {t("devices.empty")}
                      </TableCell>
                    </TableRow>
                  )}
                  {devices.map((d) => {
                    const loc = locationsQ.data?.find((l) => l.id === d.location_id);
                    return (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">{d.label}</TableCell>
                        <TableCell className="font-mono text-xs">{d.serial_number}</TableCell>
                        <TableCell>{loc?.name ?? "—"}</TableCell>
                        <TableCell>
                          <Select
                            value={d.status}
                            onValueChange={(v) =>
                              setStatus.mutate({ id: d.id, status: v as BiometricDevice["status"] })
                            }
                          >
                            <SelectTrigger className="h-7 w-[110px]">
                              <SelectValue>
                                <Badge variant={statusVariant[d.status]}>{d.status}</Badge>
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="ACTIVE">ACTIVE</SelectItem>
                              <SelectItem value="PAUSED">PAUSED</SelectItem>
                              <SelectItem value="REVOKED">REVOKED</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-xs">
                          {d.last_seen_at ? formatDateTimeIST(d.last_seen_at) : t("devices.never")}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {d.api_key_prefix}…
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            title={t("devices.rotate")}
                            onClick={() => {
                              if (confirm(t("devices.rotateConfirm"))) rotate.mutate(d.id);
                            }}
                            disabled={rotate.isPending}
                          >
                            {rotate.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <RefreshCw className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title={t("devices.delete")}
                            onClick={() => {
                              if (confirm(t("devices.deleteConfirm"))) del.mutate(d.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </AsyncBoundary>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>{t("devices.recentPunchesTitle", "Recent Punches")}</CardTitle>
            <CardDescription>
              {t("devices.recentPunchesDesc", "Live feed of raw biometric punches received from registered devices. Updates automatically.")}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>Live (15s)</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => punchesQ.refetch()}
              disabled={punchesQ.isFetching}
              title="Refresh now"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${punchesQ.isFetching ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <AsyncBoundary
            isLoading={punchesQ.isLoading}
            isError={punchesQ.isError}
            data={punchesQ.data}
          >
            {(punches) => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("devices.punchCols.time", "Time (IST)")}</TableHead>
                    <TableHead>{t("devices.punchCols.device", "Device Serial")}</TableHead>
                    <TableHead>{t("devices.punchCols.code", "Employee Code")}</TableHead>
                    <TableHead>{t("devices.punchCols.employee", "Resolved Employee")}</TableHead>
                    <TableHead>{t("devices.punchCols.direction", "Direction")}</TableHead>
                    <TableHead>{t("devices.punchCols.status", "Status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {punches.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        {t("devices.recentPunchesEmpty", "No recent biometric punches recorded.")}
                      </TableCell>
                    </TableRow>
                  )}
                  {punches.map((p) => {
                    const emp = p.employee_id ? employeeMap.get(p.employee_id) : null;
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="text-xs font-mono">
                          {formatDateTimeIST(p.punch_time || p.received_at)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {p.serial_number}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold">
                          {p.employee_code}
                        </TableCell>
                        <TableCell>
                          {emp ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium">
                                {emp.first_name} {emp.last_name}
                              </span>
                              <span className="text-xs text-muted-foreground font-mono">
                                ({emp.employee_code})
                              </span>
                            </div>
                          ) : p.employee_id ? (
                            <span className="text-xs font-mono text-muted-foreground">
                              {p.employee_id}
                            </span>
                          ) : (
                            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
                              {t("devices.unmatched", "Unmatched")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-mono text-xs">
                            {p.direction}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {p.processed ? (
                            <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                              {t("devices.processed", "Processed")}
                            </Badge>
                          ) : p.process_error ? (
                            <Badge variant="destructive" title={p.process_error}>
                              {t("devices.failed", "Failed")}
                            </Badge>
                          ) : (
                            <Badge variant="outline">
                              {t("devices.pending", "Pending")}
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </AsyncBoundary>
        </CardContent>
      </Card>

      <CreateDeviceDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        locations={locationsQ.data ?? []}
        onCreated={(res) => setIssuedKey(res)}
      />

      <Dialog open={!!issuedKey} onOpenChange={(o) => !o && setIssuedKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              {t("devices.keyIssuedTitle")}
            </DialogTitle>
            <DialogDescription>{t("devices.keyIssuedDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{t("devices.deviceKey")}</Label>
            <div className="flex gap-2">
              <code className="flex-1 break-all rounded-md bg-muted p-3 text-xs">
                {issuedKey?.key}
              </code>
              <Button variant="outline" size="icon" onClick={() => issuedKey && copy(issuedKey.key)}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setIssuedKey(null)}>{t("devices.done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rotatedKey} onOpenChange={(o) => !o && setRotatedKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5" />
              {t("devices.keyRotatedTitle")}
            </DialogTitle>
            <DialogDescription>{t("devices.keyIssuedDesc")}</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <code className="flex-1 break-all rounded-md bg-muted p-3 text-xs">
              {rotatedKey?.key}
            </code>
            <Button variant="outline" size="icon" onClick={() => rotatedKey && copy(rotatedKey.key)}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setRotatedKey(null)}>{t("devices.done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreateDeviceDialog({
  open,
  onOpenChange,
  locations,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  locations: Array<{ id: string; name: string }>;
  onCreated: (res: { device: BiometricDevice; key: string }) => void;
}) {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const [serial, setSerial] = useState("");
  const [label, setLabel] = useState("");
  const [locationId, setLocationId] = useState<string>("");
  const [vendor, setVendor] = useState("");
  const [notes, setNotes] = useState("");

  const create = useMutation({
    mutationFn: () =>
      biometricDevicesApi.createDevice({
        serial_number: serial,
        label,
        location_id: locationId || null,
        vendor: vendor || null,
        notes: notes || null,
      }),
    onSuccess: ({ device, api_key }) => {
      qc.invalidateQueries({ queryKey: ["biometric-devices"] });
      onOpenChange(false);
      setSerial("");
      setLabel("");
      setLocationId("");
      setVendor("");
      setNotes("");
      onCreated({ device, key: api_key });
    },
    onError: (e) => toast({ title: toAppError(e).message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("devices.addTitle")}</DialogTitle>
          <DialogDescription>{t("devices.addDesc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="dev-label">{t("devices.fields.label")}</Label>
            <Input id="dev-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("devices.placeholders.label")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dev-serial">{t("devices.fields.serial")}</Label>
            <Input id="dev-serial" value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="ZK-AB123456" />
          </div>
          <div className="space-y-1">
            <Label>{t("devices.fields.location")}</Label>
            <Select value={locationId} onValueChange={setLocationId}>
              <SelectTrigger>
                <SelectValue placeholder={t("devices.placeholders.location")} />
              </SelectTrigger>
              <SelectContent>
                {locations.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="dev-vendor">{t("devices.fields.vendor")}</Label>
            <Input id="dev-vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="ZKTeco / eSSL / Matrix" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="dev-notes">{t("devices.fields.notes")}</Label>
            <Textarea id="dev-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("devices.cancel")}
          </Button>
          <Button onClick={() => create.mutate()} disabled={!label || !serial || create.isPending}>
            {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("devices.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
