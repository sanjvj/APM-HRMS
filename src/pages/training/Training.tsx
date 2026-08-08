import { useEffect, useState } from "react";
import { GraduationCap, Loader2, LogOut } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCurrentEmployee } from "@/features/auth";
import { useOnboardingVideos } from "@/features/onboarding";
import { supabase } from "@/api/client";
import { getVideoSignedUrl, type OnboardingVideo } from "@/api/onboarding";
import { UnskippableVideoPlayer } from "@/components/onboarding/UnskippableVideoPlayer";

export default function Training() {
  const meQ = useCurrentEmployee();
  const empId = meQ.data?.id;
  const videosQ = useOnboardingVideos(empId);

  const videos = videosQ.data?.videos ?? [];

  async function signOut() {
    await supabase.auth.signOut();
    window.location.replace("/login");
  }

  return (
    <div className="space-y-6">
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-primary/10 p-2 text-primary">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Training library</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Watch each training video end-to-end. Skipping forward is disabled; you can pause and rewind as needed.
              </p>
            </div>
          </div>
        </CardHeader>
      </Card>

      {videos.length === 0 && (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
          No training videos are configured yet. Please check back shortly.
        </CardContent></Card>
      )}

      <div className="space-y-3">
        {videos.map((v) => (
          <VideoCard key={v.id} video={v} />
        ))}
      </div>

      <div className="flex justify-end">
        <Button variant="ghost" onClick={signOut}>
          <LogOut className="mr-2 h-4 w-4" />Sign out
        </Button>
      </div>
    </div>
  );
}

function VideoCard({ video }: { video: OnboardingVideo }) {
  const [src, setSrc] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    if (!video.storage_path) return;
    let alive = true;
    getVideoSignedUrl(video.id)
      .then((r) => alive && setSrc(r.url))
      .catch((e) => alive && setLoadErr((e as Error).message));
    return () => { alive = false; };
  }, [video.id, video.storage_path]);

  return (
    <Card>
      <CardContent className="space-y-3 py-4">
        <div>
          <div className="font-medium">{video.title}</div>
          {video.description && <p className="text-sm text-muted-foreground">{video.description}</p>}
        </div>

        {!video.storage_path ? (
          <p className="text-sm text-muted-foreground">Video file not uploaded yet.</p>
        ) : loadErr ? (
          <p className="text-sm text-destructive">Couldn't load video: {loadErr}</p>
        ) : !src ? (
          <div className="flex h-40 items-center justify-center rounded-md border bg-muted/30">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <UnskippableVideoPlayer src={src} />
        )}
      </CardContent>
    </Card>
  );
}
