import { useRef, useState } from "react";
import { format } from "date-fns";
import { Loader2, ScanFace } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CameraView } from "@/components/face/CameraView";
import { ModelLoadingOverlay } from "@/components/face/ModelLoadingOverlay";
import {
  captureFrameJpeg,
  detectAllFacesWithDescriptors,
  loadFaceModels,
  useFaceModels,
  useMyFace,
  useSignedPhoto,
  useUpsertFace,
} from "@/features/face";
import { useCurrentEmployee } from "@/features/auth";

export default function MyPhotoPage() {
  const myFaceQ = useMyFace();
  const face = myFaceQ.data;
  const { data: url, isLoading: urlLoading } = useSignedPhoto(face?.photo_path);
  const empQ = useCurrentEmployee();
  const models = useFaceModels();
  const upsertMut = useUpsertFace();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleCapture() {
    const employeeId = empQ.data?.id;
    if (!employeeId) {
      toast.error("Your employee profile isn't linked yet. Please contact HR.");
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
      const dets = await detectAllFacesWithDescriptors(videoRef.current);
      if (dets.length === 0) throw new Error("No face detected. Try better lighting.");
      if (dets.length > 1) throw new Error("Multiple faces detected. Only you should be in frame.");
      const desc = Array.from(dets[0].descriptor as Float32Array);

      const b64 = captureFrameJpeg(videoRef.current);
      if (!b64) throw new Error("Couldn't capture frame");
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "image/jpeg" });

      await upsertMut.mutateAsync({ employee_id: employeeId, descriptor: desc, photo_blob: blob });
      toast.success(face ? "Face updated." : "Face enrolled. Welcome!");
      setCapturing(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">My face photo</h1>
        <p className="text-sm text-muted-foreground">
          This is the photo used to recognize you at the attendance kiosk.
        </p>
      </div>

      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Enrolled portrait</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {capturing ? (
            <div className="relative aspect-square w-full overflow-hidden rounded-lg border bg-muted">
              {!models.ready && <ModelLoadingOverlay />}
              <CameraView className="absolute inset-0" onReady={(v) => { videoRef.current = v; }} />
            </div>
          ) : (
            <div className="relative aspect-square w-full overflow-hidden rounded-lg border bg-muted">
              {myFaceQ.isLoading || urlLoading ? (
                <Skeleton className="h-full w-full" />
              ) : url ? (
                <img src={url} alt="Your enrolled face" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                  <ScanFace className="h-10 w-10 opacity-60" />
                  <span>You haven't enrolled your face yet.</span>
                </div>
              )}
            </div>
          )}

          {face && !capturing && (
            <p className="text-xs text-muted-foreground">
              Last updated {format(new Date(face.updated_at), "d MMM yyyy, h:mm a")}
            </p>
          )}

          {models.error && capturing && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              Couldn't load face recognition models: {models.error}
            </div>
          )}

          {capturing ? (
            <div className="flex gap-2">
              <Button onClick={handleCapture} disabled={busy} className="flex-1">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Capture &amp; save
              </Button>
              <Button variant="outline" onClick={() => setCapturing(false)} disabled={busy}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="w-full" onClick={() => setCapturing(true)}>
              {face ? "Re-enroll via camera" : "Enroll via camera"}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
