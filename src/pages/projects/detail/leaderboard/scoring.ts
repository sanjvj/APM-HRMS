import type { Task, TaskPriority } from "@/api/tasks";

export type Outcome = "EARLY" | "ON_TIME" | "LATE" | "OVERDUE_OPEN" | "DROPPED" | "OPEN";

export type TaskScore = {
  outcome: Outcome;
  points: number;
};

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  CRITICAL: 1.5,
  HIGH: 1.25,
  MEDIUM: 1,
  LOW: 0.75,
};

const DAY_MS = 86_400_000;

function dayDiff(aIso: string, bIso: string) {
  const a = Date.parse(`${aIso}T00:00:00Z`);
  const b = Date.parse(`${bIso}T00:00:00Z`);
  return Math.round((a - b) / DAY_MS);
}

function toDay(ts: string) {
  return new Date(ts).toISOString().slice(0, 10);
}

/** Score a single task by how it landed against its due date. */
export function scoreTask(
  task: Pick<Task, "status" | "priority" | "due_date"> & { completed_at?: string | null },
  todayIso: string = new Date().toISOString().slice(0, 10),
): TaskScore {
  const weight = PRIORITY_WEIGHT[task.priority] ?? 1;
  const w = (n: number) => Math.round(n * weight * 10) / 10;

  if (task.status === "DROPPED") return { outcome: "DROPPED", points: w(-2) };

  if (task.status === "COMPLETED") {
    if (!task.due_date || !task.completed_at) return { outcome: "ON_TIME", points: w(8) };
    const diff = dayDiff(task.due_date, toDay(task.completed_at)); // >0 = days early
    if (diff > 0) return { outcome: "EARLY", points: w(10 + Math.min(diff, 5)) };
    if (diff === 0) return { outcome: "ON_TIME", points: w(8) };
    const late = -diff;
    return { outcome: "LATE", points: w(Math.max(3 - 2 * late, -6)) };
  }

  if (task.due_date && task.due_date < todayIso) {
    return { outcome: "OVERDUE_OPEN", points: w(-3) };
  }
  return { outcome: "OPEN", points: 0 };
}

export type Breakdown = {
  total: number;
  early: number;
  onTime: number;
  late: number;
  overdue: number;
  completed: number;
  score: number;
};

function emptyBreakdown(): Breakdown {
  return { total: 0, early: 0, onTime: 0, late: 0, overdue: 0, completed: 0, score: 0 };
}

function apply(b: Breakdown, s: TaskScore) {
  b.total += 1;
  b.score += s.points;
  if (s.outcome === "EARLY") {
    b.early += 1;
    b.completed += 1;
  } else if (s.outcome === "ON_TIME") {
    b.onTime += 1;
    b.completed += 1;
  } else if (s.outcome === "LATE") {
    b.late += 1;
    b.completed += 1;
  } else if (s.outcome === "OVERDUE_OPEN") {
    b.overdue += 1;
  }
}

export type Ranked<T> = T & { rank: number } & Breakdown;

function finish<T extends { key: string }>(map: Map<string, T & { b: Breakdown }>): Ranked<T>[] {
  return [...map.values()]
    .map(({ b, ...rest }) => ({ ...(rest as unknown as T), ...b, score: Math.round(b.score) }))
    .sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      const rx = x.total ? x.completed / x.total : 0;
      const ry = y.total ? y.completed / y.total : 0;
      if (ry !== rx) return ry - rx;
      return y.early - x.early;
    })
    .map((row, i) => ({ ...row, rank: i + 1 }));
}

type TaskLike = Pick<Task, "status" | "priority" | "due_date" | "department_id" | "assigned_to"> & {
  completed_at?: string | null;
  assignee?: Task["assignee"];
};

export function rankDepartments(
  tasks: TaskLike[],
  departments: { id: string; name: string }[],
  todayIso?: string,
) {
  const map = new Map<string, { key: string; id: string; name: string; b: Breakdown }>();
  for (const t of tasks) {
    if (!t.department_id) continue;
    const dept = departments.find((d) => d.id === t.department_id);
    if (!dept) continue;
    let row = map.get(dept.id);
    if (!row) {
      row = { key: dept.id, id: dept.id, name: dept.name, b: emptyBreakdown() };
      map.set(dept.id, row);
    }
    apply(row.b, scoreTask(t, todayIso));
  }
  return finish(map);
}

export function rankPeople(tasks: TaskLike[], departments: { id: string; name: string }[], todayIso?: string) {
  const map = new Map<
    string,
    { key: string; id: string; name: string; deptCount: Map<string, number>; b: Breakdown }
  >();
  for (const t of tasks) {
    if (!t.assigned_to || !t.assignee) continue;
    let row = map.get(t.assigned_to);
    if (!row) {
      row = {
        key: t.assigned_to,
        id: t.assigned_to,
        name: `${t.assignee.first_name} ${t.assignee.last_name ?? ""}`.trim(),
        deptCount: new Map(),
        b: emptyBreakdown(),
      };
      map.set(t.assigned_to, row);
    }
    if (t.department_id) row.deptCount.set(t.department_id, (row.deptCount.get(t.department_id) ?? 0) + 1);
    apply(row.b, scoreTask(t, todayIso));
  }
  const ranked = finish(map);
  return ranked.map((r) => {
    const top = [...(r as unknown as { deptCount: Map<string, number> }).deptCount.entries()].sort(
      (a, b) => b[1] - a[1],
    )[0];
    const deptName = top ? (departments.find((d) => d.id === top[0])?.name ?? null) : null;
    const { deptCount: _drop, ...rest } = r as unknown as Record<string, unknown> & {
      deptCount: Map<string, number>;
    };
    void _drop;
    return { ...(rest as unknown as Omit<typeof r, "deptCount">), deptName };
  });
}
