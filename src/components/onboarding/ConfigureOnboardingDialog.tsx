import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import {
  useAdminOnboardingConfig,
  useAdminVideosList,
  useDeleteVideo,
  useSaveAdminConfig,
  useSaveVideo,
} from "@/features/onboarding";
import type { AdminVideo, RequiredDoc } from "@/api/onboarding";

type EssItem = { key: string; label: string };

export function ConfigureOnboardingDialog({ onClose }: { onClose: () => void }) {
  const cfgQ = useAdminOnboardingConfig();
  const vidsQ = useAdminVideosList();
  const save = useSaveAdminConfig();

  const [docsNR, setDocsNR] = useState<RequiredDoc[]>([]);
  const [docsR, setDocsR] = useState<RequiredDoc[]>([]);
  const [essNR, setEssNR] = useState<EssItem[]>([]);
  const [essR, setEssR] = useState<EssItem[]>([]);
  const [passScore, setPassScore] = useState(70);

  useEffect(() => {
    if (!cfgQ.data) return;
    setDocsNR(cfgQ.data.required_docs.NR);
    setDocsR(cfgQ.data.required_docs.R);
    setEssNR(cfgQ.data.essentials.NR);
    setEssR(cfgQ.data.essentials.R);
    setPassScore(cfgQ.data.pass_score);
  }, [cfgQ.data]);

  async function saveDocs() {
    try {
      await save.mutateAsync({ required_docs: { NR: docsNR, R: docsR } });
      toast({ title: "Documents saved" });
    } catch (e) { toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" }); }
  }
  async function saveEss() {
    try {
      await save.mutateAsync({ essentials: { NR: essNR, R: essR } });
      toast({ title: "Essentials saved" });
    } catch (e) { toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" }); }
  }
  async function savePass() {
    try {
      await save.mutateAsync({ pass_score: passScore });
      toast({ title: "Pass score saved" });
    } catch (e) { toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" }); }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[88dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Configure onboarding</DialogTitle></DialogHeader>

        <Tabs defaultValue="docs">
          <TabsList>
            <TabsTrigger value="docs">Documents</TabsTrigger>
            <TabsTrigger value="essentials">Essentials</TabsTrigger>
            <TabsTrigger value="videos">Videos & quiz</TabsTrigger>
          </TabsList>

          <TabsContent value="docs" className="space-y-6">
            <DocsEditor title="Non-Resident (NR) employees" items={docsNR} onChange={setDocsNR} />
            <DocsEditor title="Resident (R) employees" items={docsR} onChange={setDocsR} />
            <Button onClick={saveDocs} disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save documents
            </Button>
          </TabsContent>

          <TabsContent value="essentials" className="space-y-6">
            <EssEditor title="Non-Resident (NR) employees" items={essNR} onChange={setEssNR} />
            <EssEditor title="Resident (R) employees" items={essR} onChange={setEssR} />
            <Button onClick={saveEss} disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save essentials
            </Button>
          </TabsContent>

          <TabsContent value="videos" className="space-y-4">
            <div className="flex items-end gap-3">
              <div>
                <Label htmlFor="pass">Quiz pass score (%)</Label>
                <Input id="pass" type="number" min={0} max={100} value={passScore}
                  onChange={(e) => setPassScore(Number(e.target.value))} className="w-32" />
              </div>
              <Button variant="outline" onClick={savePass} disabled={save.isPending}>Save pass score</Button>
            </div>
            <VideosEditor videos={vidsQ.data ?? []} loading={vidsQ.isLoading} />
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DocsEditor({ title, items, onChange }: { title: string; items: RequiredDoc[]; onChange: (v: RequiredDoc[]) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button size="sm" variant="outline" onClick={() => onChange([...items, { key: "", label: "", required: true }])}>
          <Plus className="mr-1 h-4 w-4" />Add document
        </Button>
      </div>
      {items.length === 0 && <p className="text-sm text-muted-foreground">No documents configured.</p>}
      {items.map((d, i) => (
        <div key={i} className="grid grid-cols-12 items-center gap-2 rounded-md border p-2">
          <Input className="col-span-3" placeholder="key (e.g. id_proof)" value={d.key}
            onChange={(e) => onChange(items.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} />
          <Input className="col-span-6" placeholder="Label shown to employee" value={d.label}
            onChange={(e) => onChange(items.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
          <label className="col-span-2 flex items-center gap-2 text-xs">
            <Switch checked={d.required !== false}
              onCheckedChange={(v) => onChange(items.map((x, j) => j === i ? { ...x, required: v } : x))} />
            Required
          </label>
          <Button size="icon" variant="ghost" className="col-span-1" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ))}
    </div>
  );
}

function EssEditor({ title, items, onChange }: { title: string; items: EssItem[]; onChange: (v: EssItem[]) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button size="sm" variant="outline" onClick={() => onChange([...items, { key: "", label: "" }])}>
          <Plus className="mr-1 h-4 w-4" />Add essential
        </Button>
      </div>
      {items.length === 0 && <p className="text-sm text-muted-foreground">No essentials configured.</p>}
      {items.map((d, i) => (
        <div key={i} className="grid grid-cols-12 items-center gap-2 rounded-md border p-2">
          <Input className="col-span-4" placeholder="key (e.g. uniform)" value={d.key}
            onChange={(e) => onChange(items.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} />
          <Input className="col-span-7" placeholder="Label shown to HR/employee" value={d.label}
            onChange={(e) => onChange(items.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
          <Button size="icon" variant="ghost" className="col-span-1" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ))}
    </div>
  );
}

type LangCode = "ta" | "hi";
const LANG_LABEL: Record<LangCode, string> = { ta: "Tamil (தமிழ்)", hi: "Hindi (हिन्दी)" };

function blankVideo(language: LangCode, sortOrder: number): AdminVideo {
  return {
    id: "", title: "", description: "", video_url: null, storage_path: null,
    summary_status: "pending", min_watch_ratio: 0.95, duration_seconds: null,
    content_summary: null, pass_score: 70, sort_order: sortOrder, is_active: true,
    language,
    topic_key: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
  };
}

function VideosEditor({ videos, loading }: { videos: AdminVideo[]; loading: boolean }) {
  const [editing, setEditing] = useState<AdminVideo | null>(null);
  const del = useDeleteVideo();

  function statusChip(s: AdminVideo["summary_status"]) {
    const map: Record<string, string> = {
      pending: "bg-muted text-muted-foreground",
      analyzing: "bg-amber-100 text-amber-800",
      ready: "bg-emerald-100 text-emerald-800",
      failed: "bg-destructive/10 text-destructive",
    };
    const label = s === "ready" ? "AI quiz ready" : s === "analyzing" ? "Analyzing…" : s === "failed" ? "Analysis failed" : "Awaiting analysis";
    return <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${map[s] ?? map.pending}`}>{label}</span>;
  }

  function LanguageSection({ lang }: { lang: LangCode }) {
    const list = videos
      .filter((v) => (v.language ?? "ta") === lang)
      .sort((a, b) => a.sort_order - b.sort_order);
    const nextSort = (list.at(-1)?.sort_order ?? 0) + 10;
    return (
      <div className="space-y-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold">{LANG_LABEL[lang]} videos</h4>
          <Button size="sm" onClick={() => setEditing(blankVideo(lang, nextSort))}>
            <Plus className="mr-1 h-4 w-4" />Add {lang === "hi" ? "Hindi" : "Tamil"} video
          </Button>
        </div>
        {list.length === 0 && (
          <p className="text-xs text-muted-foreground">No videos uploaded in this language yet.</p>
        )}
        {list.map((v) => (
          <div key={v.id} className="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-sm">
            <div className="min-w-0">
              <div className="font-medium truncate">{v.title || <span className="text-muted-foreground">(untitled)</span>}</div>
              <div className="truncate text-xs text-muted-foreground">sort {v.sort_order} · {v.storage_path ?? "no file"}</div>
              <div className="mt-1">{statusChip(v.summary_status)}</div>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="outline" onClick={() => setEditing(v)}>Edit</Button>
              <Button size="sm" variant="destructive" onClick={async () => {
                if (!confirm(`Delete "${v.title}"?`)) return;
                try { await del.mutateAsync(v.id); toast({ title: "Deleted" }); }
                catch (e) { toast({ title: "Delete failed", description: (e as Error).message, variant: "destructive" }); }
              }}>Delete</Button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Tamil and Hindi are independent lists. Upload any number of videos per language — they don't need to match. Employees pick a language on their dashboard and watch that list.
      </p>
      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      <LanguageSection lang="ta" />
      <LanguageSection lang="hi" />
      {editing && <VideoEditor video={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function VideoEditor({ video, onClose }: { video: AdminVideo; onClose: () => void }) {
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description ?? "");
  const [storagePath, setStoragePath] = useState(video.storage_path ?? "");
  const [sortOrder, setSortOrder] = useState(video.sort_order);
  const [passScore, setPassScore] = useState(video.pass_score);
  const [minWatchPct, setMinWatchPct] = useState(Math.round((video.min_watch_ratio ?? 0.95) * 100));
  const [isActive, setIsActive] = useState(video.is_active);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [summaryStatus, setSummaryStatus] = useState(video.summary_status);
  const save = useSaveVideo();

  async function onPickFile(file: File) {
    setUploading(true);
    try {
      const { uploadOnboardingVideo } = await import("@/api/onboarding");
      const { storage_path } = await uploadOnboardingVideo(file);
      setStoragePath(storage_path);
      setSummaryStatus("pending");
      toast({ title: "Video uploaded", description: "Save the video, then click ‘Analyze with AI’." });
    } catch (e) {
      toast({ title: "Upload failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  }

  async function onAnalyze() {
    if (!video.id) { toast({ title: "Save the video first", variant: "destructive" }); return; }
    setAnalyzing(true);
    setSummaryStatus("analyzing");
    try {
      const { analyzeVideo } = await import("@/api/onboarding");
      await analyzeVideo(video.id);
      setSummaryStatus("ready");
      toast({ title: "Analysis complete", description: "Quiz will now be generated for employees." });
    } catch (e) {
      setSummaryStatus("failed");
      toast({ title: "Analysis failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setAnalyzing(false);
    }
  }

  async function onSave() {
    try {
      await save.mutateAsync({
        id: video.id || undefined,
        title, description,
        storage_path: storagePath,
        sort_order: sortOrder,
        pass_score: passScore,
        is_active: isActive,
        min_watch_ratio: minWatchPct / 100,
        language: video.language,
      });
      toast({ title: video.id ? "Video updated" : "Video added" });
      onClose();
    } catch (e) { toast({ title: "Save failed", description: (e as Error).message, variant: "destructive" }); }
  }

  const langLabel = video.language === "hi" ? "Hindi" : "Tamil";
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[88dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{video.id ? `Edit ${langLabel} video` : `Add ${langLabel} video`}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <Label>Video file (MP4, max 50 MB)</Label>
            <div className="flex items-center gap-2">
              <Input type="file" accept="video/mp4,video/webm,video/quicktime" disabled={uploading}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickFile(f); }} />
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
            </div>
            {storagePath && <p className="mt-1 truncate text-xs text-muted-foreground">Uploaded: {storagePath}</p>}
          </div>
          <div>
            <Label>Description <span className="text-destructive">*</span> (the AI builds the quiz from this — not from the video)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder={"Write 4–6 bullet points covering what employees must learn, e.g.\n• Wash hands for 20 seconds before handling food\n• Wear hairnet and gloves at all stations\n• Report any cuts or illness to supervisor immediately"}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Minimum 40 characters. {description.trim().length < 40
                ? <span className="text-destructive">{40 - description.trim().length} more needed.</span>
                : <span className="text-emerald-600">Ready for AI analysis.</span>}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label>Sort order</Label>
              <Input type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
            </div>
            <div>
              <Label>Pass score %</Label>
              <Input type="number" min={0} max={100} value={passScore} onChange={(e) => setPassScore(Number(e.target.value))} />
            </div>
            <div>
              <Label>Min watch %</Label>
              <Input type="number" min={50} max={100} value={minWatchPct} onChange={(e) => setMinWatchPct(Number(e.target.value))} />
            </div>
          </div>
          <label className="flex items-center gap-2">
            <Switch checked={isActive} onCheckedChange={setIsActive} />Active
          </label>

          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold">AI analysis</span>
              <span className="text-xs text-muted-foreground">Status: {summaryStatus}</span>
            </div>
            <p className="mb-2 text-xs text-muted-foreground">
              The AI reads your <strong>Description</strong> above and produces the quiz source material. Employees still watch the uploaded video unskippably; the quiz is built from your notes.
            </p>
            <Button size="sm" variant="outline"
              disabled={!video.id || !storagePath || analyzing || description.trim().length < 40}
              onClick={onAnalyze}>
              {analyzing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {summaryStatus === "ready" ? "Re-analyze with AI" : "Analyze with AI"}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={onSave} disabled={save.isPending || uploading || !storagePath}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save video
          </Button>
        </DialogFooter>
      </DialogContent>

    </Dialog>
  );
}
