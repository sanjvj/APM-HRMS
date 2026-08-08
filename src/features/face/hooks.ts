import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteFaceDescriptor,
  fetchKioskDescriptors,
  getDescriptorForEmployee,
  getSignedPhotoUrl,
  kioskPunch,
  listEnrolledFaces,
  upsertFaceDescriptor,
  type KioskPunchResponse,
} from "@/api/face";
import { useCurrentEmployee } from "@/features/auth";

export function useKioskDescriptors() {
  return useQuery({
    queryKey: ["face", "kioskDescriptors"],
    queryFn: fetchKioskDescriptors,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useKioskPunch() {
  return useMutation<KioskPunchResponse, Error, Parameters<typeof kioskPunch>[0]>({
    mutationFn: kioskPunch,
  });
}

export function useEnrolledFaces() {
  return useQuery({ queryKey: ["face", "enrolled"], queryFn: listEnrolledFaces });
}

export function useMyFace() {
  const { data: emp } = useCurrentEmployee();
  return useQuery({
    queryKey: ["face", "mine", emp?.id ?? null],
    queryFn: () => getDescriptorForEmployee(emp!.id),
    enabled: !!emp?.id,
  });
}

export function useDescriptorForEmployee(employeeId: string | null | undefined) {
  return useQuery({
    queryKey: ["face", "byEmployee", employeeId ?? null],
    queryFn: () => getDescriptorForEmployee(employeeId!),
    enabled: !!employeeId,
  });
}

export function useUpsertFace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: upsertFaceDescriptor,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["face"] });
    },
  });
}

export function useDeleteFace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteFaceDescriptor,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["face"] }),
  });
}

export function useSignedPhoto(path: string | null | undefined) {
  return useQuery({
    queryKey: ["face", "signedUrl", path ?? null],
    queryFn: () => getSignedPhotoUrl(path),
    enabled: !!path,
    staleTime: 50 * 60_000,
  });
}
