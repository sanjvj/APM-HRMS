import { supabase } from "./client";
import { toAppError } from "@/lib/errors";

export type OnboardingStatus = "NOT_STARTED" | "IN_PROGRESS" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
export type DocStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface RequiredDoc { key: string; label: string; required?: boolean }
export interface EssentialItem { item_key: string; item_label: string; issued: boolean; issued_on: string | null; issued_by: string | null; notes: string | null; id: string | null }
export interface OnboardingDoc {
  id: string;
  employee_id: string;
  doc_key: string;
  file_path: string | null;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  status: DocStatus;
  reviewer_id: string | null;
  review_comment: string | null;
  reviewed_at: string | null;
  uploaded_at: string;
}
export interface OnboardingProgress {
  docs: { required: number; approved: number; complete: boolean };
  videos: { total: number; passed: number; complete: boolean; exempt?: boolean };
  essentials: { total: number; issued: number; complete: boolean };
  ready_for_approval: boolean;
}
export type LifecycleStage = "TRAINING" | "ONBOARDING" | "ACTIVE" | "REJECTED";
export interface OnboardingStatusResp {
  employee_id: string | null;
  employee?: { first_name: string; last_name: string; employee_code: string; employment_type: string; is_legacy_employee?: boolean };
  lifecycle_stage?: LifecycleStage;
  rejection_reason_text?: string | null;
  scheduled_deletion_at?: string | null;
  status: OnboardingStatus;
  approved_at: string | null;
  rejection_reason: string | null;
  notes: string | null;
  videos_waived?: boolean;
  videos_waived_reason?: string | null;
  is_approved: boolean;
  progress: OnboardingProgress;
  block_message: string;
}

export type VideoLanguage = "ta" | "hi";
export interface OnboardingVideo {
  id: string;
  title: string;
  description: string | null;
  video_url: string | null;
  storage_path: string | null;
  summary_status: "pending" | "analyzing" | "ready" | "failed";
  min_watch_ratio: number;
  duration_seconds: number | null;
  pass_score: number;
  sort_order: number;
  language: VideoLanguage;
  topic_key: string;
}
export interface OnboardingVideoProgress {
  video_id: string;
  watched: boolean;
  passed: boolean;
  score: number | null;
  attempts: number;
  watched_seconds: number;
}
export interface GeneratedQuiz {
  attempt_token: string;
  questions: Array<{ q: string; options: string[] }>;
  pass_score: number;
}

export interface OnboardingConfig {
  required_docs: RequiredDoc[];
  essentials: { key: string; label: string }[];
  pass_score: number;
  block_message: string;
}

export interface AdminListRow {
  employee: { id: string; first_name: string; last_name: string; employee_code: string; employment_type: string; date_of_joining: string | null; status: string; lifecycle_stage?: LifecycleStage; rejected_at?: string | null; rejection_reason_text?: string | null; scheduled_deletion_at?: string | null; is_legacy_employee?: boolean };
  onboarding: { status: OnboardingStatus; approved_at?: string | null; rejection_reason?: string | null; videos_waived?: boolean; videos_waived_reason?: string | null };
  progress: OnboardingProgress;
}


const BUCKET = "onboarding-docs";

async function invoke<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke<{ data?: T; error?: string }>(
    "onboarding-admin",
    { body: { action, ...body } },
  );
  if (error) throw toAppError(error, "Couldn't reach onboarding service.");
  if (data?.error) throw new Error(data.error);
  return data?.data as T;
}

export const getConfig = () => invoke<OnboardingConfig>("config");
export const getStatus = (employeeId?: string) => invoke<OnboardingStatusResp>("status", { employeeId });
export const listDocuments = (employeeId?: string) => invoke<OnboardingDoc[]>("documents_list", { employeeId });
export const recordDocument = (payload: { employee_id?: string; doc_key: string; file_path: string; original_name?: string; mime_type?: string; size_bytes?: number }) =>
  invoke<OnboardingDoc>("document_record", { payload });
export const getDocSignedUrl = (id: string) => invoke<{ url: string; mime_type: string | null }>("document_signed_url", { id });
export const reviewDocument = (id: string, decision: "APPROVED" | "REJECTED", comment?: string) =>
  invoke<OnboardingDoc>("document_review", { id, decision, comment });
export const listVideos = (employeeId?: string) =>
  invoke<{ videos: OnboardingVideo[]; progress: Record<string, OnboardingVideoProgress> }>("videos_list", { employeeId });
export const submitQuiz = (payload: { employee_id?: string; video_id: string; attempt_token: string; answers: number[] }) =>
  invoke<{ progress: OnboardingVideoProgress; score: number; passed: boolean; total: number; correct: number }>("quiz_submit", { payload });
export const markVideoWatched = (payload: { employee_id?: string; video_id: string }) =>
  invoke<OnboardingVideoProgress>("video_mark_watched", { payload });
export const saveVideoProgress = (payload: { employee_id?: string; video_id: string; watched_seconds: number }) =>
  invoke<OnboardingVideoProgress>("video_progress_save", { payload });
export const getVideoSignedUrl = (id: string) => invoke<{ url: string }>("video_signed_url", { id });
export type QuizLanguage = "en" | "ta" | "hi";
export const generateQuiz = (payload: { employee_id?: string; video_id: string; language?: QuizLanguage }) =>
  invoke<GeneratedQuiz>("quiz_generate", { payload });
export const listEssentials = (employeeId?: string) => invoke<EssentialItem[]>("essentials_list", { employeeId });
export const issueEssential = (payload: { employee_id: string; item_key: string; item_label: string; issued: boolean; notes?: string }) =>
  invoke<EssentialItem>("essential_issue", { payload });
export const submitForApproval = (employeeId?: string) => invoke("submit_for_approval", { employeeId });
export const approve = (employeeId: string) => invoke("approve", { employeeId });
export const reject = (employeeId: string, reason: string) => invoke("reject", { employeeId, reason });
export const revoke = (employeeId: string) => invoke("revoke", { employeeId });
export const adminList = () => invoke<AdminListRow[]>("admin_list");
export const waiveVideos = (employeeId: string, reason: string) =>
  invoke("videos_waive", { employeeId, waive: true, reason });
export const restoreVideos = (employeeId: string) =>
  invoke("videos_waive", { employeeId, waive: false });

// Training-phase HR decisions
export const trainingApprove = (employeeId: string) => invoke("training_approve", { employeeId });
export const trainingReject = (employeeId: string, reason: string) =>
  invoke<{ ok: true; scheduled_deletion_at: string }>("training_reject", { employeeId, reason });
export const trainingUndoApproval = (employeeId: string) => invoke("training_undo_approval", { employeeId });
export const trainingUndoRejection = (employeeId: string) => invoke("training_undo_rejection", { employeeId });
export const trainingForceDelete = (employeeId: string) => invoke("training_force_delete", { employeeId });



// ----- Admin configuration -----
export interface AdminConfig {
  required_docs: { NR: RequiredDoc[]; R: RequiredDoc[] };
  essentials: { NR: { key: string; label: string }[]; R: { key: string; label: string }[] };
  pass_score: number;
  block_message: string;
}
export interface AdminVideo extends OnboardingVideo {
  is_active: boolean;
  content_summary: string | null;
}
export const getAdminConfig = () => invoke<AdminConfig>("config_admin_get");
export const saveAdminConfig = (payload: Partial<{
  required_docs: { NR?: RequiredDoc[]; R?: RequiredDoc[] };
  essentials: { NR?: { key: string; label: string }[]; R?: { key: string; label: string }[] };
  pass_score: number;
  block_message: string;
}>) => invoke<{ ok: true; updated: string[] }>("config_admin_save", { payload });
export const listAdminVideos = () => invoke<AdminVideo[]>("videos_admin_list");
export const saveVideo = (payload: Partial<AdminVideo> & { title: string; storage_path: string }) =>
  invoke<AdminVideo>("video_save", { payload });
export const deleteVideo = (id: string) => invoke<{ ok: true }>("video_delete", { id });
export const analyzeVideo = (id: string) => invoke<{ ok: true; summary_status: string }>("video_analyze", { id });

/** Upload a file via the edge function (avoids storage RLS issues with asymmetric JWTs). */
export async function uploadDocViaFunction(input: { file: File; doc_key: string; employee_id?: string }): Promise<OnboardingDoc> {
  const file = input.file;
  if (file.size > 20 * 1024 * 1024) throw new Error("File too large (max 20MB)");
  const buf = await file.arrayBuffer();
  // Convert to base64 in chunks to avoid stack overflow on large files
  let binary = "";
  const bytes = new Uint8Array(buf);
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  const file_b64 = btoa(binary);
  return invoke<OnboardingDoc>("document_upload", {
    payload: {
      employee_id: input.employee_id,
      doc_key: input.doc_key,
      original_name: file.name,
      mime_type: file.type || "application/octet-stream",
      file_b64,
    },
  });
}

/** Upload onboarding video directly to private bucket (admin only via RLS). */
export async function uploadOnboardingVideo(file: File): Promise<{ storage_path: string }> {
  if (file.size > 50 * 1024 * 1024) throw new Error("Video too large (max 50MB)");
  const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("onboarding-videos").upload(path, file, {
    contentType: file.type || "video/mp4",
    upsert: false,
  });
  if (error) throw toAppError(error, "Couldn't upload the video.");
  return { storage_path: path };
}

