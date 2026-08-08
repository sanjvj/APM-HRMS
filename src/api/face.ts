import { supabase } from "./client";
import { AppError, toAppError } from "@/lib/errors";

export interface KioskDescriptor {
  employee_id: string;
  descriptor: number[];
  employee_code: string | null;
  full_name: string;
  department: string | null;
  avatar_url: string | null;
}

export interface KioskPunchResult {
  punch_type: "IN" | "OUT";
  punched_at: string;
  location_label: string | null;
  employee: {
    id: string;
    full_name: string;
    employee_code: string | null;
    department: string | null;
    avatar_url: string | null;
  };
}

const KIOSK_DEVICE_KEY = (import.meta.env.VITE_KIOSK_DEVICE_KEY as string | undefined) ?? "";
const KIOSK_SESSION_KEY = "apm.kiosk.session_token";
const KIOSK_SESSION_EXPIRES_KEY = "apm.kiosk.session_expires_at";

function kioskHeaders(): Record<string, string> {
  const headers: Record<string, string> = KIOSK_DEVICE_KEY ? { "x-kiosk-key": KIOSK_DEVICE_KEY } : {};
  if (typeof window !== "undefined") {
    const token = localStorage.getItem(KIOSK_SESSION_KEY);
    const expiresAt = localStorage.getItem(KIOSK_SESSION_EXPIRES_KEY);
    if (token && (!expiresAt || Date.now() < new Date(expiresAt).getTime())) {
      headers["x-kiosk-session"] = token;
    }
  }
  return headers;
}

export async function fetchKioskDescriptors(): Promise<KioskDescriptor[]> {
  const { data, error } = await supabase.functions.invoke<{ data: KioskDescriptor[]; error?: string }>(
    "face-kiosk",
    { method: "GET", headers: kioskHeaders() },
  );
  if (error) throw toAppError(error, "Couldn't load enrolled faces.");
  if (data?.error) throw new Error(data.error);
  return data?.data ?? [];
}

export interface KioskPunchThrottled {
  throttled: true;
  retry_after_ms: number;
  last_punched_at: string;
}

export type KioskPunchResponse =
  | ({ throttled?: false } & KioskPunchResult)
  | KioskPunchThrottled;

export async function kioskPunch(input: {
  employee_id: string;
  confidence: number;
  latitude: number | null;
  longitude: number | null;
  snapshot_base64: string | null;
  device_info: string;
}): Promise<KioskPunchResponse> {
  const { data, error } = await supabase.functions.invoke<{ data: KioskPunchResponse; error?: string }>(
    "face-kiosk",
    { method: "POST", body: input, headers: kioskHeaders() },
  );
  if (error) throw toAppError(error, "Couldn't record the punch.");
  if (data?.error) throw new Error(data.error);
  return data!.data;
}

// ---- Authenticated (admin / self) ops ----

export interface FaceDescriptorRow {
  id: string;
  employee_id: string;
  descriptor: number[];
  photo_path: string;
  created_at: string;
  updated_at: string;
}

export async function getDescriptorForEmployee(employeeId: string): Promise<FaceDescriptorRow | null> {
  const { data, error } = await supabase
    .from("face_descriptors")
    .select("*")
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (error) throw toAppError(error, "Couldn't load face record.");
  return (data as FaceDescriptorRow | null) ?? null;
}

export interface EnrolledFaceRow extends FaceDescriptorRow {
  employee: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    employee_code: string | null;
    business_function: { name: string | null } | null;
  } | null;
}

export async function listEnrolledFaces(): Promise<EnrolledFaceRow[]> {
  const { data, error } = await supabase
    .from("face_descriptors")
    .select(
      `id, employee_id, descriptor, photo_path, created_at, updated_at,
       employee:employee_id ( id, first_name, last_name, employee_code,
         business_function:business_function_id ( name ) )`,
    )
    .order("updated_at", { ascending: false });
  if (error) throw toAppError(error, "Couldn't load enrolled faces.");
  return (data as unknown as EnrolledFaceRow[]) ?? [];
}

export async function upsertFaceDescriptor(input: {
  employee_id: string;
  descriptor: number[];
  photo_blob: Blob;
}): Promise<void> {
  // Server-side duplicate guard: block if this face matches another employee.
  const { data: dup, error: dupErr } = await supabase.rpc("find_duplicate_face", {
    _employee_id: input.employee_id,
    _descriptor: input.descriptor,
    _threshold: 0.45,
  });
  if (dupErr) throw toAppError(dupErr, "Couldn't verify face uniqueness.");
  const match = Array.isArray(dup) ? dup[0] : null;
  if (match) {
    const who = match.full_name || "another employee";
    const code = match.employee_code ? ` (${match.employee_code})` : "";
    throw new AppError(
      `This face is already enrolled for ${who}${code}. Please delete that record first or use a different photo.`,
      "FACE_DUPLICATE",
    );
  }

  const path = `${input.employee_id}/portrait.jpg`;
  const { error: upErr } = await supabase.storage
    .from("face-photos")
    .upload(path, input.photo_blob, { contentType: "image/jpeg", upsert: true });
  if (upErr) throw toAppError(upErr, "Couldn't upload the photo.");
  const { error } = await supabase
    .from("face_descriptors")
    .upsert(
      { employee_id: input.employee_id, descriptor: input.descriptor, photo_path: path },
      { onConflict: "employee_id" },
    );
  if (error) throw toAppError(error, "Couldn't save the face descriptor.");
}

export async function deleteFaceDescriptor(employeeId: string): Promise<void> {
  await supabase.storage.from("face-photos").remove([`${employeeId}/portrait.jpg`]);
  const { error } = await supabase
    .from("face_descriptors")
    .delete()
    .eq("employee_id", employeeId);
  if (error) throw toAppError(error, "Couldn't delete the face record.");
}

export async function getSignedPhotoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from("face-photos")
    .createSignedUrl(path, 60 * 60);
  if (error) return null;
  return data?.signedUrl ?? null;
}
