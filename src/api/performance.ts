import { supabase } from "@/api/client";

async function call<T = unknown>(action: string, payload: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("perf-admin", {
    body: { action, ...payload },
  });
  if (error) throw new Error(error.message);
  if (data && (data as { error?: string }).error) throw new Error((data as { error: string }).error);
  return data as T;
}

export const performanceApi = {
  // config
  listConfig: () => call<{ data: Array<{ id: string; key: string; value: unknown; description: string | null }> }>("config.list"),
  upsertConfig: (key: string, value: unknown, description?: string) =>
    call("config.upsert", { key, value, description }),

  // KRAs
  listKras: () => call<{ data: Array<Record<string, unknown>> }>("kra.list"),
  upsertKra: (payload: Record<string, unknown>) => call("kra.upsert", { payload }),
  deleteKra: (id: string) => call("kra.delete", { id }),
  assignKra: (payload: Record<string, unknown>) => call("kra.assign", { payload }),
  listAssignments: (kra_id?: string) => call<{ data: Array<Record<string, unknown>> }>("kra.assignments", { kra_id }),
  unassignKra: (id: string) => call("kra.unassign", { id }),

  // Skills
  listSkills: () => call<{ data: Array<Record<string, unknown>> }>("skills.list"),
  upsertSkill: (payload: Record<string, unknown>) => call("skills.upsert", { payload }),
  deleteSkill: (id: string) => call("skills.delete", { id }),

  // Cycles
  listCycles: () => call<{ data: Array<Record<string, unknown>> }>("cycles.list"),
  createCycle: (payload: Record<string, unknown>) => call("cycles.create", { payload }),
  openCycle: (id: string) => call("cycles.open", { id }),
  lockCycle: (id: string) => call("cycles.lock", { id }),
  closeCycle: (id: string) => call("cycles.close", { id }),

  // Reviews
  listReviews: (params: { cycle_id?: string; scope?: "mine" | "team" | "all" }) => call<{ data: Array<Record<string, unknown>> }>("reviews.list", params),
  reviewDetail: (id: string) => call<{ data: { review: Record<string, unknown>; kraScores: Array<Record<string, unknown>>; skillScores: Array<Record<string, unknown>>; approvals: Array<Record<string, unknown>> } }>("reviews.detail", { id }),
  saveScores: (payload: Record<string, unknown>) => call("reviews.saveScores", payload),
  submitReview: (id: string, remarks?: string) => call("reviews.submit", { id, remarks }),
  approveReview: (id: string, remarks?: string) => call("reviews.approve", { id, remarks }),
  rejectReview: (id: string, remarks?: string) => call("reviews.reject", { id, remarks }),
  recompute: (id: string) => call("reviews.recompute", { id }),

  // Analytics
  summary: (cycle_id: string) => call<{ data: { total: number; approved: number; pending: number; average: number; byBand: Record<string, number> } }>("analytics.summary", { cycle_id }),
};
