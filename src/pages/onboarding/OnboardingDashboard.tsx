import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, FileText, Loader2, Lock as LockIcon, Upload, Video, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "@/hooks/use-toast";
import { useCurrentEmployee } from "@/features/auth";
import {
  useOnboardingConfig,
  useOnboardingDocuments,
  useOnboardingEssentials,
  useOnboardingStatus,
  useOnboardingVideos,
  useSubmitForApproval,
  useSubmitQuiz,
  useUploadDocument,
} from "@/features/onboarding";
import { generateQuiz, getVideoSignedUrl, saveVideoProgress, type GeneratedQuiz, type OnboardingVideo, type QuizLanguage } from "@/api/onboarding";
import { UnskippableVideoPlayer } from "@/components/onboarding/UnskippableVideoPlayer";
import { useEffect } from "react";

const STATUS_TONE: Record<string, string> = {
  NOT_STARTED: "!bg-status-neutral !text-status-neutral-foreground",
  IN_PROGRESS: "!bg-status-pending !text-status-pending-foreground",
  PENDING_APPROVAL: "!bg-status-progress !text-status-progress-foreground",
  APPROVED: "!bg-status-approved !text-status-approved-foreground",
  REJECTED: "!bg-status-rejected !text-status-rejected-foreground",
};

const APPROVED_BADGE_CLASS = "!bg-status-approved !text-status-approved-foreground";

// (URL helpers removed — videos are now self-hosted in private storage)


export default function OnboardingDashboard() {
  const { t } = useTranslation(["onboarding", "common"]);
  const meQ = useCurrentEmployee();
  const empId = meQ.data?.id;
  const cfgQ = useOnboardingConfig();
  const statusQ = useOnboardingStatus(empId);
  const docsQ = useOnboardingDocuments(empId);
  const videosQ = useOnboardingVideos(empId);
  const essQ = useOnboardingEssentials(empId);
  const upload = useUploadDocument();
  const submit = useSubmitForApproval();

  const [quizFor, setQuizFor] = useState<OnboardingVideo | null>(null);
  const [videoLang, setVideoLang] = useState<"ta" | "hi">(() => {
    if (typeof window === "undefined") return "ta";
    const saved = window.localStorage.getItem("apm.onboarding.lang");
    return saved === "hi" ? "hi" : "ta";
  });
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("apm.onboarding.lang", videoLang);
    }
  }, [videoLang]);

  // Only one video may play at a time — pause every other <video> when one starts.
  useEffect(() => {
    const onPlay = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.tagName !== "VIDEO") return;
      document.querySelectorAll("video").forEach((el) => {
        if (el !== target && !el.paused) el.pause();
      });
    };
    document.addEventListener("play", onPlay, true);
    return () => document.removeEventListener("play", onPlay, true);
  }, []);

  const status = statusQ.data;
  const required = cfgQ.data?.required_docs ?? [];
  const docByKey = new Map((docsQ.data ?? []).map((d) => [d.doc_key, d]));

  const ALLOWED_MIMES = ["application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp"];
  const MAX_BYTES = 20 * 1024 * 1024;

  async function onUpload(file: File, docKey: string) {
    if (!file) return;
    if (!ALLOWED_MIMES.includes(file.type)) {
      toast({
        title: t("toasts.unsupportedFile"),
        description: t("toasts.unsupportedFileDesc"),
        variant: "destructive",
      });
      return;
    }
    if (file.size > MAX_BYTES) {
      toast({
        title: t("toasts.fileTooLarge"),
        description: t("toasts.fileTooLargeDesc"),
        variant: "destructive",
      });
      return;
    }
    const isReplace = docByKey.has(docKey);
    try {
      await upload.mutateAsync({ file, doc_key: docKey });
      toast({
        title: isReplace ? t("toasts.replaced") : t("toasts.uploaded"),
        description: t("toasts.willReview"),
      });
    } catch (e) {
      console.error("[onboarding-upload] failed", docKey, e);
      toast({ title: t("toasts.uploadFailed"), description: (e as Error).message, variant: "destructive" });
    }
  }

  async function onSubmitForApproval() {
    try {
      await submit.mutateAsync(empId);
      toast({ title: t("toasts.submitted"), description: t("toasts.submittedDesc") });
    } catch (e) {
      toast({ title: t("toasts.couldNotSubmit"), description: (e as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {status && (
          <Badge className={STATUS_TONE[status.status]}>{t(`common:status.${status.status}`, status.status.replace("_", " "))}</Badge>
        )}
      </div>

      <>
        {status && (
          <Card>
            <CardHeader><CardTitle>{t("progress.title")}</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <ProgressTile label={t("progress.documents")} done={status.progress?.docs?.approved ?? 0} total={status.progress?.docs?.required ?? 0} />
              <ProgressTile label={t("progress.videosQuiz")} done={status.progress?.videos?.passed ?? 0} total={status.progress?.videos?.total ?? 0} exempt={status.progress?.videos?.exempt} />
              <ProgressTile label={`${t("progress.essentials")} (optional)`} done={status.progress?.essentials?.issued ?? 0} total={status.progress?.essentials?.total ?? 0} />
              {status.rejection_reason && (
                <p className="sm:col-span-3 text-sm text-destructive">{t("progress.rejected", { reason: status.rejection_reason })}</p>
              )}
              {status.progress?.ready_for_approval && status.status !== "APPROVED" && (
                <div className="sm:col-span-3">
                  <Button onClick={onSubmitForApproval} disabled={submit.isPending}>
                    {submit.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t("progress.submit")}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </>

      <Tabs defaultValue="docs">
        <TabsList className="w-full grid grid-cols-3 sm:inline-flex sm:w-auto">
          <TabsTrigger value="docs"><FileText className="mr-2 h-4 w-4" />{t("tabs.documents")}</TabsTrigger>
          <TabsTrigger value="videos"><Video className="mr-2 h-4 w-4" />{t("tabs.videosQuiz")}</TabsTrigger>
          <TabsTrigger value="essentials">{t("tabs.essentials")}</TabsTrigger>
        </TabsList>

        <TabsContent value="docs" className="space-y-3">
          <>
            {required.map((d) => {
              const row = docByKey.get(d.key);
              return (
                <Card key={d.key}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0">
                      <div className="font-medium">{d.label} {d.required === false && <span className="text-xs text-muted-foreground">{t("documents.optional")}</span>}</div>
                      <div className="text-xs text-muted-foreground truncate">{row?.original_name ?? t("documents.notUploaded")}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {row && (
                        <Badge className={`rounded-md px-3 py-1.5 text-sm font-medium ${row.status === "APPROVED" ? APPROVED_BADGE_CLASS : row.status === "REJECTED" ? "!bg-destructive !text-destructive-foreground" : "!bg-status-pending !text-status-pending-foreground"}`}>
                          {t(`common:status.${row.status}`, row.status)}
                        </Badge>
                      )}
                      {(() => {
                        const isUploading = upload.isPending && upload.variables?.doc_key === d.key;
                        return (
                          <Label className={`cursor-pointer ${isUploading ? "pointer-events-none opacity-70" : ""}`}>
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                if (f) onUpload(f, d.key);
                              }}
                              accept="image/*,application/pdf"
                              disabled={upload.isPending}
                            />
                            <span className="inline-flex items-center rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-muted">
                              {isUploading ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("documents.uploading")}</>
                              ) : (
                                <><Upload className="mr-2 h-4 w-4" /> {row ? t("documents.replace") : t("documents.upload")}</>
                              )}
                            </span>
                          </Label>
                        );
                      })()}
                    </div>
                    {row?.review_comment && (
                      <p className="w-full text-xs text-muted-foreground">{t("documents.hrNote", { note: row.review_comment })}</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </>
        </TabsContent>

        <TabsContent value="videos" className="space-y-3">
          <>
            {status?.progress?.videos?.exempt ? (
              <Card>
                <CardContent className="space-y-2 py-6 text-center">
                  <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                  <p className="font-medium">Video training is not required for your account.</p>
                  <p className="text-sm text-muted-foreground">
                    {status.videos_waived
                      ? "HR has waived the video & quiz requirement for you. Please complete your documents to finish onboarding."
                      : "Existing employees are exempt from onboarding videos. Please complete your documents to finish onboarding."}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 px-3 py-2">
                  <span className="text-xs font-medium text-muted-foreground">Language:</span>
                  {([
                    { code: "ta" as const, label: "தமிழ் (Tamil)" },
                    { code: "hi" as const, label: "हिन्दी (Hindi)" },
                  ]).map((l) => (
                    <Button
                      key={l.code}
                      size="sm"
                      variant={videoLang === l.code ? "default" : "outline"}
                      onClick={() => setVideoLang(l.code)}
                    >
                      {l.label}
                    </Button>
                  ))}
                </div>
                {(() => {
                  // Tamil and Hindi are independent lists. Show only videos in the chosen language.
                  const all = videosQ.data?.videos ?? [];
                  const list = all
                    .filter((v) => (v.language ?? "ta") === videoLang)
                    .sort((a, b) => a.sort_order - b.sort_order);
                  if (list.length === 0) {
                    const otherLang = videoLang === "hi" ? "ta" : "hi";
                    const otherHasVideos = all.some((v) => (v.language ?? "ta") === otherLang);
                    return (
                      <Card>
                        <CardContent className="space-y-2 py-6 text-center">
                          <p className="font-medium">No videos available in {videoLang === "hi" ? "Hindi" : "Tamil"} yet.</p>
                          <p className="text-sm text-muted-foreground">
                            {otherHasVideos
                              ? `Switch language above to ${otherLang === "hi" ? "Hindi" : "Tamil"} to start your training.`
                              : "Please check back once HR uploads videos."}
                          </p>
                        </CardContent>
                      </Card>
                    );
                  }
                  return list.map((v, i) => {
                    const prev = i === 0 ? null : list[i - 1];
                    const prevPassed = !prev ? true : !!videosQ.data?.progress?.[prev.id]?.passed;
                    return (
                      <OnbVideoCard
                        key={v.id}
                        video={v}
                        empId={empId!}
                        progress={videosQ.data?.progress?.[v.id]}
                        isUnlocked={prevPassed}
                        onTakeQuiz={() => setQuizFor(v)}
                        t={t}
                      />
                    );
                  });
                })()}
              </>
            )}
          </>
        </TabsContent>



        <TabsContent value="essentials" className="space-y-2">
          <>
            {(essQ.data ?? []).map((e) => (
              <Card key={e.item_key}>
                <CardContent className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <span>{e.item_label}</span>
                  {e.issued ? (
                    <Badge className={APPROVED_BADGE_CLASS}><CheckCircle2 className="mr-1 h-3 w-3" />{t("essentials.issuedOn", { date: e.issued_on })}</Badge>
                  ) : (
                    <Badge variant="outline"><XCircle className="mr-1 h-3 w-3" />{t("essentials.pendingHR")}</Badge>
                  )}
                </CardContent>
              </Card>
            ))}
          </>
        </TabsContent>
      </Tabs>

      {quizFor && empId && (
        <QuizDialog video={quizFor} employeeId={empId} onClose={() => setQuizFor(null)} />
      )}
    </div>
  );
}

function ProgressTile({ label, done, total, exempt }: { label: string; done: number; total: number; exempt?: boolean }) {
  const pct = exempt ? 100 : total === 0 ? 100 : Math.round((done / total) * 100);
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{exempt ? "Not required" : `${done}/${total}`}</span>
      </div>
      <Progress value={pct} />
    </div>
  );
}

function OnbVideoCard({
  video, empId, progress, isUnlocked, onTakeQuiz, t,
}: {
  video: OnboardingVideo;
  empId: string;
  progress?: { passed: boolean; score: number | null; attempts: number; watched_seconds: number };
  isUnlocked: boolean;
  onTakeQuiz: () => void;
  t: ReturnType<typeof useTranslation>["t"];
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    if (!isUnlocked) return;
    if (!video.storage_path) return;
    let alive = true;
    getVideoSignedUrl(video.id)
      .then((r) => alive && setSrc(r.url))
      .catch((e) => alive && setLoadErr((e as Error).message));
    return () => { alive = false; };
  }, [video.id, video.storage_path, isUnlocked]);

  const quizReady = video.summary_status === "ready";
  const canQuiz = isUnlocked && quizReady && (unlocked || progress?.passed);

  return (
    <Card className={!isUnlocked ? "opacity-75" : undefined}>
      <CardContent className="space-y-3 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-medium">{video.title}</div>
            {video.description && <p className="text-sm text-muted-foreground">{video.description}</p>}
          </div>
          {progress?.passed ? (
            <Badge className={APPROVED_BADGE_CLASS}><CheckCircle2 className="mr-1 h-3 w-3" />{t("videos.passedScore", { score: progress.score })}</Badge>
          ) : progress?.attempts ? (
            <Badge className="bg-status-pending text-status-pending-foreground">{t("videos.attemptScore", { n: progress.attempts, score: progress.score ?? 0 })}</Badge>
          ) : null}
        </div>

        {!isUnlocked ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-md border bg-muted/30 text-center">
            <LockIcon className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Complete and pass the previous video to unlock this one.</p>
          </div>
        ) : !video.storage_path ? (
          <p className="text-sm text-muted-foreground">Video file not uploaded yet.</p>
        ) : loadErr ? (
          <p className="text-sm text-destructive">{loadErr}</p>
        ) : !src ? (
          <div className="flex h-40 items-center justify-center rounded-md border bg-muted/30">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <UnskippableVideoPlayer
            src={src}
            initialWatchedSeconds={progress?.watched_seconds ?? 0}
            minWatchRatio={video.min_watch_ratio ?? 0.95}
            onProgress={(watched) => {
              saveVideoProgress({ employee_id: empId, video_id: video.id, watched_seconds: watched }).catch(() => {});
            }}
            onCompleted={() => setUnlocked(true)}
          />
        )}

        {isUnlocked && !quizReady && (
          <p className="text-xs text-muted-foreground">Quiz is being prepared by AI. Please check back shortly.</p>
        )}
        <Button onClick={onTakeQuiz} disabled={!canQuiz}>
          {progress?.passed ? t("videos.retake") : t("videos.take")}
        </Button>
      </CardContent>
    </Card>
  );
}


function QuizDialog({ video, employeeId, onClose }: { video: OnboardingVideo; employeeId: string; onClose: () => void }) {
  const { t, i18n } = useTranslation(["onboarding", "common"]);
  const initialLang: QuizLanguage =
    i18n.language?.startsWith("ta") ? "ta" :
    i18n.language?.startsWith("hi") ? "hi" : "en";
  const [language, setLanguage] = useState<QuizLanguage>(initialLang);
  const [quiz, setQuiz] = useState<GeneratedQuiz | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const submit = useSubmitQuiz();

  useEffect(() => {
    let alive = true;
    setQuiz(null);
    setAnswers([]);
    setLoadErr(null);
    generateQuiz({ employee_id: employeeId, video_id: video.id, language })
      .then((q) => { if (alive) setQuiz(q); })
      .catch((e) => { if (alive) setLoadErr((e as Error).message); });
    return () => { alive = false; };
  }, [video.id, employeeId, language]);


  async function onSubmit() {
    if (!quiz) return;
    try {
      const res = await submit.mutateAsync({ employee_id: employeeId, video_id: video.id, attempt_token: quiz.attempt_token, answers });
      toast({
        title: res.passed ? t("videos.passed") : t("videos.tryAgain"),
        description: t("videos.scoreLine", { score: res.score, correct: res.correct, total: res.total }),
        variant: res.passed ? "default" : "destructive",
      });
      if (res.passed) onClose();
    } catch (e) {
      toast({ title: t("toasts.couldNotSubmit"), description: (e as Error).message, variant: "destructive" });
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{t("videos.quizTitle", { title: video.title })}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-2">
          {([
            { code: "en", label: "English" },
            { code: "ta", label: "தமிழ்" },
            { code: "hi", label: "हिन्दी" },
          ] as { code: QuizLanguage; label: string }[]).map((l) => (
            <Button
              key={l.code}
              type="button"
              size="sm"
              variant={language === l.code ? "default" : "outline"}
              onClick={() => setLanguage(l.code)}
              disabled={submit.isPending}
            >
              {l.label}
            </Button>
          ))}
        </div>
        {loadErr && <p className="text-sm text-destructive">{loadErr}</p>}

        {!quiz && !loadErr && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Generating fresh quiz…
          </div>
        )}
        {quiz && (
          <div className="space-y-4">
            {quiz.questions.map((q, qi) => (
              <div key={qi} className="space-y-2">
                <p className="text-sm font-medium">{qi + 1}. {q.q}</p>
                <RadioGroup
                  value={answers[qi]?.toString() ?? ""}
                  onValueChange={(v) => {
                    const next = answers.slice();
                    next[qi] = Number(v);
                    setAnswers(next);
                  }}
                >
                  {q.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <RadioGroupItem id={`q${qi}o${oi}`} value={oi.toString()} />
                      <Label htmlFor={`q${qi}o${oi}`} className="text-sm font-normal">{opt}</Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common:actions.cancel")}</Button>
          <Button onClick={onSubmit} disabled={!quiz || submit.isPending || answers.length < (quiz?.questions.length ?? 0)}>
            {submit.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("common:actions.submit")}

          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
