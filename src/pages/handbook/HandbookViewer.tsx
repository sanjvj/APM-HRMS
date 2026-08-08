import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Globe2, Loader2, Lock, ShieldCheck, X } from "lucide-react";
import { handbookApi, type HandbookVersion, type HandbookLanguage } from "@/api/handbook";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

import { toast } from "sonner";
import { format } from "date-fns";

// pdf.js via ESM CDN
const PDFJS_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs";

type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<any>;
  getOutline: () => Promise<any[]>;
};

let pdfjsPromise: Promise<any> | null = null;
async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* @vite-ignore */ PDFJS_URL).then((m) => {
      m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      return m;
    });
  }
  return pdfjsPromise;
}

type OutlineItem = { title: string; page: number | null; children: OutlineItem[] };

async function flattenOutline(pdf: any, items: any[]): Promise<OutlineItem[]> {
  const out: OutlineItem[] = [];
  for (const it of items ?? []) {
    let page: number | null = null;
    try {
      if (it.dest) {
        const dest = typeof it.dest === "string" ? await pdf.getDestination(it.dest) : it.dest;
        if (dest?.[0]) {
          const ref = dest[0];
          page = (await pdf.getPageIndex(ref)) + 1;
        }
      }
    } catch { /* ignore */ }
    out.push({
      title: it.title ?? "",
      page,
      children: it.items?.length ? await flattenOutline(pdf, it.items) : [],
    });
  }
  return out;
}

function useDisableSave() {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["s", "p", "u"].includes(k)) {
        e.preventDefault();
        toast.warning("Downloading, printing and saving are disabled for the handbook.");
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);
}

function Watermark({ text }: { text: string }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{
        backgroundImage:
          `repeating-linear-gradient(-30deg, transparent 0 140px, transparent 140px 280px)`,
      }}
    >
      <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-24 opacity-[0.09] rotate-[-24deg]">
        {Array.from({ length: 30 }).map((_, i) => (
          <span key={i} className="text-xl font-semibold whitespace-nowrap">
            {text}
          </span>
        ))}
      </div>
    </div>
  );
}

function SignaturePad({ value, onChange }: { value: string; onChange: (svg: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const pointsRef = useRef<Array<Array<[number, number]>>>([]);

  const redraw = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (const stroke of pointsRef.current) {
      ctx.beginPath();
      stroke.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    }
  }, []);

  const toSvg = useCallback(() => {
    const c = canvasRef.current!;
    const paths = pointsRef.current
      .map((s) => s.map(([x, y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(" "))
      .map((d) => `<path d="${d}" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round"/>`)
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}">${paths}</svg>`;
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = (e.target as HTMLCanvasElement).getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as [number, number];
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        width={480}
        height={140}
        className="w-full h-36 border rounded-md bg-background touch-none"
        onPointerDown={(e) => {
          drawing.current = true;
          pointsRef.current.push([pos(e)]);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          pointsRef.current[pointsRef.current.length - 1].push(pos(e));
          redraw();
        }}
        onPointerUp={() => {
          drawing.current = false;
          onChange(toSvg());
        }}
        onPointerLeave={() => (drawing.current = false)}
      />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>Draw your signature above</span>
        <button
          type="button"
          className="text-xs underline"
          onClick={() => {
            pointsRef.current = [];
            redraw();
            onChange("");
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}

export default function HandbookViewer() {
  useDisableSave();
  const empQ = useCurrentEmployee();
  const employee = empQ.data;
  const qc = useQueryClient();

  const versionsQ = useQuery({
    queryKey: ["handbook", "versions"],
    queryFn: () => handbookApi.list().then((r) => r.versions),
  });
  const acksQ = useQuery({
    queryKey: ["handbook", "my_acks"],
    queryFn: () => handbookApi.myAcks().then((r) => r.acks),
  });

  const published = useMemo(
    () => (versionsQ.data ?? []).filter((v) => v.status === "PUBLISHED"),
    [versionsQ.data],
  );

  const [language, setLanguage] = useState<HandbookLanguage>("EN");
  const [versionLabel, setVersionLabel] = useState<string | null>(null);

  // Group by label so language changes stay on the same handbook
  const labels = useMemo(() => {
    const set = new Set(published.map((v) => v.version_label));
    return Array.from(set);
  }, [published]);

  useEffect(() => {
    if (!versionLabel && labels.length) setVersionLabel(labels[0]);
  }, [labels, versionLabel]);

  const selected: HandbookVersion | undefined = useMemo(() => {
    if (!versionLabel) return undefined;
    const same = published.filter((v) => v.version_label === versionLabel);
    return same.find((v) => v.language === language) ?? same[0];
  }, [published, versionLabel, language]);

  const langMissing = !!versionLabel && !published.find((v) => v.version_label === versionLabel && v.language === language);

  const signedQ = useQuery({
    queryKey: ["handbook", "signed", selected?.id],
    queryFn: () => handbookApi.readSignedUrl(selected!.id),
    enabled: !!selected,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });

  // PDF state
  const [pdf, setPdf] = useState<PdfDoc | null>(null);
  const [outline, setOutline] = useState<OutlineItem[]>([]);
  const [pageNum, setPageNum] = useState(1);
  const [renderScale, setRenderScale] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? 0.9 : 1.4,
  );
  const [textIndex, setTextIndex] = useState<Array<{ page: number; text: string }>>([]);
  const [search, setSearch] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visited, setVisited] = useState<Set<number>>(new Set([1]));

  // Load PDF whenever a fresh signed URL arrives
  useEffect(() => {
    if (!signedQ.data || signedQ.data.kind !== "PDF") return;
    let cancelled = false;
    setPdfLoading(true);
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const loading = pdfjs.getDocument({ url: signedQ.data!.url, disableRange: false });
        const doc = await loading.promise;
        if (cancelled) return;
        setPdf(doc);
        setPageNum(1);
        setVisited(new Set([1]));
        const rawOutline = (await doc.getOutline().catch(() => [])) ?? [];
        setOutline(await flattenOutline(doc, rawOutline));
        // build lightweight text index (first ~200 pages)
        const idx: Array<{ page: number; text: string }> = [];
        const N = Math.min(doc.numPages, 200);
        for (let p = 1; p <= N; p++) {
          const page = await doc.getPage(p);
          const tc = await page.getTextContent();
          const t = (tc.items as any[]).map((i) => i.str).join(" ").toLowerCase();
          idx.push({ page: p, text: t });
        }
        if (!cancelled) setTextIndex(idx);
      } catch (e) {
        console.error(e);
        toast.error("Could not load handbook file");
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [signedQ.data]);

  // Render current page
  useEffect(() => {
    if (!pdf || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: renderScale });
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext("2d")!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const task = page.render({ canvasContext: ctx, viewport });
      await task.promise;
      if (!cancelled) setVisited((s) => new Set(s).add(pageNum));
    })();
    return () => { cancelled = true; };
  }, [pdf, pageNum, renderScale]);

  const searchHits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2 || !textIndex.length) return [];
    return textIndex.filter((r) => r.text.includes(q)).slice(0, 50);
  }, [search, textIndex]);

  const readPercent = pdf ? Math.round((visited.size / pdf.numPages) * 100) : 0;
  const currentAck = acksQ.data?.find((a) => a.version_id === selected?.id);
  const canAcknowledge = !!selected && !currentAck && pdf && readPercent >= 95;

  const [ackOpen, setAckOpen] = useState(false);
  const [ackName, setAckName] = useState(
    [employee?.first_name, employee?.last_name].filter(Boolean).join(" "),
  );
  const [ackSig, setAckSig] = useState("");
  const [ackAgree, setAckAgree] = useState(false);

  const ackMut = useMutation({
    mutationFn: () => handbookApi.recordAck(selected!.id, ackName, ackSig),
    onSuccess: () => {
      toast.success("Handbook acknowledged");
      qc.invalidateQueries({ queryKey: ["handbook", "my_acks"] });
      setAckOpen(false);
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to save acknowledgement"),
  });

  const watermarkText = `${employee?.employee_code ?? ""} • ${
    [employee?.first_name, employee?.last_name].filter(Boolean).join(" ") || "APM staff"
  } • ${format(new Date(), "yyyy-MM-dd HH:mm")}`;

  if (versionsQ.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading handbook…
      </div>
    );
  }

  if (!published.length) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-2">
          <BookOpen className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No handbook has been published yet. Please check back later.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" /> Employee Handbook
          </h1>
          <p className="page-subtitle">Read-only viewer. Downloading, printing and saving are disabled.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Select value={versionLabel ?? ""} onValueChange={setVersionLabel}>
            <SelectTrigger className="flex-1 min-w-[140px] sm:flex-none sm:w-[180px]">
              <SelectValue placeholder="Version" />
            </SelectTrigger>
            <SelectContent>
              {labels.map((l) => (
                <SelectItem key={l} value={l}>v{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={language} onValueChange={(v) => setLanguage(v as HandbookLanguage)}>
            <SelectTrigger className="flex-1 min-w-[110px] sm:flex-none sm:w-[130px]">
              <Globe2 className="h-4 w-4 mr-1" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EN">English</SelectItem>
              <SelectItem value="HI">हिन्दी</SelectItem>
              <SelectItem value="TA">தமிழ்</SelectItem>
            </SelectContent>
          </Select>
          {currentAck ? (
            <Badge className="gap-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
              <CheckCircle2 className="h-3.5 w-3.5" /> Acknowledged
            </Badge>
          ) : (
            <Button size="sm" disabled={!canAcknowledge} onClick={() => setAckOpen(true)} className="gap-1 w-full sm:w-auto">
              <ShieldCheck className="h-4 w-4" /> Acknowledge
            </Button>
          )}
        </div>
      </header>

      {langMissing && (
        <div className="rounded-md border bg-amber-50 text-amber-900 text-sm px-3 py-2">
          This handbook has not been published in the selected language yet. Showing the available version.
        </div>
      )}

      {selected?.change_summary && (
        <Card>
          <CardContent className="py-3 text-sm">
            <span className="font-medium mr-1">What changed in v{selected.version_label}:</span>
            <span className="text-muted-foreground">{selected.change_summary}</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-2 sm:p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button size="icon" variant="outline" onClick={() => setPageNum((p) => Math.max(1, p - 1))} disabled={pageNum <= 1}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="text-sm tabular-nums">
                Page {pageNum} / {pdf?.numPages ?? "—"}
              </div>
              <Button size="icon" variant="outline" onClick={() => setPageNum((p) => Math.min(pdf?.numPages ?? p, p + 1))} disabled={!pdf || pageNum >= pdf.numPages}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Lock className="h-3.5 w-3.5" /> read only
              <span className="hidden sm:inline">• progress {readPercent}%</span>
              <Button size="sm" variant="ghost" onClick={() => setRenderScale((s) => Math.max(0.8, +(s - 0.2).toFixed(1)))}>−</Button>
              <span className="tabular-nums">{Math.round(renderScale * 100)}%</span>
              <Button size="sm" variant="ghost" onClick={() => setRenderScale((s) => Math.min(2.4, +(s + 0.2).toFixed(1)))}>+</Button>
            </div>
          </div>

          <div
            className="relative mx-auto w-full overflow-auto bg-muted/40 rounded-md border"
            style={{ maxHeight: "calc(100vh - 220px)", minHeight: "60vh" }}
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
          >
            {(pdfLoading || !pdf) && (
              <div className="flex h-[60vh] items-center justify-center text-muted-foreground gap-2">
                <Loader2 className="h-5 w-5 animate-spin" /> Preparing document…
              </div>
            )}
            <div className="relative inline-block min-w-full text-center">
              <canvas
                ref={canvasRef}
                className="block mx-auto max-w-full h-auto select-none"
                style={{ userSelect: "none" }}
              />
              <Watermark text={watermarkText} />
            </div>
          </div>
        </CardContent>
      </Card>


      <AckDialog
        open={ackOpen}
        onOpenChange={setAckOpen}
        name={ackName}
        setName={setAckName}
        sig={ackSig}
        setSig={setAckSig}
        agree={ackAgree}
        setAgree={setAckAgree}
        submitting={ackMut.isPending}
        onSubmit={() => {
          if (!ackName.trim()) return toast.error("Please type your full name");
          if (!ackSig) return toast.error("Please draw your signature");
          if (!ackAgree) return toast.error("Please confirm you have read the handbook");
          ackMut.mutate();
        }}
        versionLabel={selected?.version_label ?? ""}
      />
    </div>
  );
}

function OutlineNode({ node, onJump }: { node: OutlineItem; onJump: (page: number) => void }) {
  return (
    <li>
      <button
        className="text-left w-full rounded-sm px-2 py-1 hover:bg-accent"
        onClick={() => node.page && onJump(node.page)}
      >
        {node.title}
        {node.page && <span className="text-muted-foreground text-xs ml-1">p.{node.page}</span>}
      </button>
      {node.children.length > 0 && (
        <ul className="pl-3 border-l ml-2">
          {node.children.map((c, i) => (
            <OutlineNode key={i} node={c} onJump={onJump} />
          ))}
        </ul>
      )}
    </li>
  );
}

function highlightSnippet(text: string, q: string) {
  const i = text.indexOf(q.toLowerCase());
  if (i < 0) return text.slice(0, 90) + "…";
  const start = Math.max(0, i - 30);
  return (start > 0 ? "…" : "") + text.slice(start, i + q.length + 60) + "…";
}

function AckDialog(props: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  name: string;
  setName: (v: string) => void;
  sig: string;
  setSig: (v: string) => void;
  agree: boolean;
  setAgree: (v: boolean) => void;
  submitting: boolean;
  onSubmit: () => void;
  versionLabel: string;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" /> Acknowledge handbook v{props.versionLabel}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Full name</Label>
            <Input value={props.name} onChange={(e) => props.setName(e.target.value)} placeholder="Type your full name" />
          </div>
          <div>
            <Label>Signature</Label>
            <SignaturePad value={props.sig} onChange={props.setSig} />
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={props.agree} onCheckedChange={(v) => props.setAgree(v === true)} />
            <span>I confirm I have read and understood the Employee Handbook.</span>
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            <X className="h-4 w-4 mr-1" /> Cancel
          </Button>
          <Button onClick={props.onSubmit} disabled={props.submitting}>
            {props.submitting ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-1" />}
            Sign & Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
