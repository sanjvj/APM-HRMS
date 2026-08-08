import { useMutation, useQueryClient } from "@tanstack/react-query";
import { employeesApi } from "@/api";
import type { EmployeeUpdate } from "@/types/domain";

export interface BulkResult {
  ok: number;
  failed: Array<{ id: string; message: string }>;
}

async function runBatched<T>(ids: string[], worker: (id: string) => Promise<T>, concurrency = 6): Promise<BulkResult> {
  const result: BulkResult = { ok: 0, failed: [] };
  let i = 0;
  async function lane() {
    while (i < ids.length) {
      const id = ids[i++];
      try {
        await worker(id);
        result.ok += 1;
      } catch (e) {
        result.failed.push({ id, message: e instanceof Error ? e.message : String(e) });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, lane));
  return result;
}

export function useBulkUpdateEmployees() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, patch }: { ids: string[]; patch: EmployeeUpdate }) =>
      runBatched(ids, (id) => employeesApi.updateEmployee(id, patch)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}

export function useBulkSoftDeleteEmployees() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ids }: { ids: string[] }) =>
      runBatched(ids, (id) => employeesApi.softDeleteEmployee(id)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });
}
