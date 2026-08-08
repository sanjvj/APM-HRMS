import { AlertTriangle } from "lucide-react";
import { Link, useLocation } from "@/lib/router-compat";
import { useCurrentEmployee } from "@/features/auth";
import { useMyFace } from "@/features/face";

export function FaceEnrollmentBanner() {
  const { pathname } = useLocation();
  const empQ = useCurrentEmployee();
  const faceQ = useMyFace();

  if (!empQ.data) return null;
  if (faceQ.isLoading) return null;
  if (faceQ.data) return null;
  if (pathname.startsWith("/attendance/face/enroll")) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/40 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" />
        <span>Face enrollment required. Please enroll your face to use attendance.</span>
      </div>
      <Link
        to="/attendance/face/enroll"
        className="rounded-md bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-700"
      >
        Enroll Now →
      </Link>
    </div>
  );
}
