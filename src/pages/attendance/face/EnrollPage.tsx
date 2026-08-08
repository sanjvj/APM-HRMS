import { useMemo, useRef, useState } from "react";
import { Loader2, Trash2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CameraView } from "@/components/face/CameraView";
import { ModelLoadingOverlay } from "@/components/face/ModelLoadingOverlay";
import {
  captureFrameJpeg,
  detectAllFacesWithDescriptors,
  loadFaceModels,
  useDeleteFace,
  useEnrolledFaces,
  useFaceModels,
  useUpsertFace,
} from "@/features/face";
import { useEmployees } from "@/features/employees";
import { useSignedPhoto } from "@/features/face/hooks";
import { format } from "date-fns";

function ThumbCell({ path }: { path: string }) {
  const { data: url } = useSignedPhoto(path);
  return (
    <div className="h-10 w-10 overflow-hidden rounded-full bg-muted">
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null}
    </div>
  );
}

export default function EnrollPage() {
  const models = useFaceModels();
  const employeesQ = useEmployees();
  const enrolledQ = useEnrolledFaces();
  const upsertMut = useUpsertFace();
  const deleteMut = useDeleteFace();

  const [selectedEmpId, setSelectedEmpId] = useState<string>("");
  const [activeTab, setActiveTab] = useState("enroll");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const employees = employeesQ.data ?? [];
  const enrolled = enrolledQ.data ?? [];
  const enrolledIds = useMemo(() => new Set(enrolled.map((e) => e.employee_id)), [enrolled]);
  const unenrolled = employees.filter((e) => !enrolledIds.has(e.id));

  const filteredEnrolled = enrolled.filter((row) => {
    if (!search) return true;
    const s = search.toLowerCase();
    const name = `${row.employee?.first_name ?? ""} ${row.employee?.last_name ?? ""}`.toLowerCase();
    return name.includes(s)
      || (row.employee?.employee_code ?? "").toLowerCase().includes(s)
      || (row.employee?.business_function?.name ?? "").toLowerCase().includes(s);
  });

  function beginEnrollment(employeeId: string) {
    setSelectedEmpId(employeeId);
    setActiveTab("enroll");
  }

  async function handleEnroll() {
    if (!selectedEmpId) {
      toast.error("Select an employee first");
      return;
    }
    setBusy(true);
    try {
      if (!models.ready) {
        try {
          await loadFaceModels();
        } catch (err) {
          throw new Error((err as Error).message ?? "Couldn't load face recognition models");
        }
      }
      if (!videoRef.current) throw new Error("Camera not ready");
      const source: HTMLVideoElement = videoRef.current;
      const dets = await detectAllFacesWithDescriptors(source);
      if (dets.length === 0) throw new Error("No face detected. Try better lighting.");
      if (dets.length > 1) throw new Error("Multiple faces detected. Only one person should be in frame.");
      const desc = Array.from(dets[0].descriptor as Float32Array);

      const b64 = captureFrameJpeg(videoRef.current);
      if (!b64) throw new Error("Couldn't capture frame");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "image/jpeg" });

      await upsertMut.mutateAsync({ employee_id: selectedEmpId, descriptor: desc, photo_blob: blob });
      const emp = employees.find((e) => e.id === selectedEmpId);
      toast.success(`Face enrolled for ${emp?.first_name ?? ""} ${emp?.last_name ?? ""}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }


  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Face Enrollment</h1>
        <p className="text-sm text-muted-foreground">Manage face recognition data for attendance kiosk.</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="enroll">Enroll new face</TabsTrigger>
          <TabsTrigger value="list">
            Enrolled <Badge variant="secondary" className="ml-2">{enrolled.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="unenrolled">
            Unenrolled <Badge variant="secondary" className="ml-2">{unenrolled.length}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="enroll" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Enroll new face</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Employee</label>
                  <Select value={selectedEmpId} onValueChange={setSelectedEmpId}>
                    <SelectTrigger><SelectValue placeholder="Choose employee" /></SelectTrigger>
                    <SelectContent>
                      {employees.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.employee_code} — {e.first_name} {e.last_name}
                          {enrolledIds.has(e.id) ? " (re-enroll)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="relative aspect-video w-full max-w-2xl overflow-hidden rounded-lg border bg-muted">
                {!models.ready && <ModelLoadingOverlay />}
                <CameraView className="absolute inset-0" onReady={(v) => { videoRef.current = v; }} />
              </div>

              <p className="text-xs text-muted-foreground">
                Position the employee's face clearly in the camera frame, then click Capture &amp; enroll.
              </p>


              {models.error && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  <span>Couldn't load face recognition models: {models.error}</span>
                  <Button size="sm" variant="outline" onClick={() => { void loadFaceModels().then(() => window.location.reload()); }}>
                    Retry
                  </Button>
                </div>
              )}

              <div className="flex items-center gap-3">
                <Button onClick={handleEnroll} disabled={busy || !selectedEmpId}>
                  {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Capture &amp; enroll
                </Button>
                <span className="text-xs text-muted-foreground">
                  {!selectedEmpId
                    ? "Pick an employee to continue"
                    : !models.ready && !models.error
                    ? "Loading face recognition models…"
                    : null}
                </span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="list" className="space-y-3">
          <Input placeholder="Search by name, code or department" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-md" />
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Photo</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Enrolled on</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEnrolled.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell><ThumbCell path={row.photo_path} /></TableCell>
                    <TableCell>
                      <div className="font-medium">{row.employee?.first_name} {row.employee?.last_name}</div>
                      <div className="text-xs text-muted-foreground">{row.employee?.employee_code}</div>
                    </TableCell>
                    <TableCell>{row.employee?.business_function?.name ?? "—"}</TableCell>
                    <TableCell>{format(new Date(row.updated_at), "d MMM yyyy")}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => beginEnrollment(row.employee_id)}>
                        <RefreshCw className="mr-2 h-4 w-4" /> Re-enroll
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="sm" className="text-destructive">
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete face record?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This employee will no longer be recognized at the kiosk until they re-enroll.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => deleteMut.mutate(row.employee_id)}>
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredEnrolled.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">No enrolled faces.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="unenrolled">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unenrolled.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <div className="font-medium">{e.first_name} {e.last_name}</div>
                      <div className="text-xs text-muted-foreground">{e.employee_code}</div>
                    </TableCell>
                    <TableCell>{(e as { business_function?: { name?: string } }).business_function?.name ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => beginEnrollment(e.id)}>Enroll now</Button>
                    </TableCell>
                  </TableRow>
                ))}
                {unenrolled.length === 0 && (
                  <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">All employees are enrolled.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
