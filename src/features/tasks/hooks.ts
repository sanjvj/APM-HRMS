import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tasksApi, type Task, type TaskInput } from "@/api/tasks";

const KEY = ["tasks"] as const;
const projectKey = (projectId: string) => ["tasks", "project", projectId] as const;

export function useTasks() {
  return useQuery({ queryKey: KEY, queryFn: () => tasksApi.list() });
}

export function useProjectTasks(projectId: string | undefined) {
  return useQuery({
    queryKey: projectKey(projectId ?? "none"),
    queryFn: () => tasksApi.listByProject(projectId!),
    enabled: !!projectId,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskInput) => tasksApi.create(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateTask(projectId?: string) {
  const qc = useQueryClient();
  const scoped = projectId ? projectKey(projectId) : null;
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<TaskInput> }) =>
      tasksApi.update(id, input),
    onMutate: async ({ id, input }) => {
      if (!scoped) return {};
      await qc.cancelQueries({ queryKey: scoped });
      const previous = qc.getQueryData<Task[]>(scoped);
      qc.setQueryData<Task[]>(scoped, (old) =>
        (old ?? []).map((t) => (t.id === id ? { ...t, ...(input as Partial<Task>) } : t)),
      );
      return { previous };
    },
    onError: (_e, _vars, ctx) => {
      if (scoped && ctx?.previous) qc.setQueryData(scoped, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => tasksApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
