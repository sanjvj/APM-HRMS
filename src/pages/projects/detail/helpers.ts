export function departmentSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function taskDuration(task: { created_at: string; due_date: string | null; status: string }) {
  if (!task.due_date) return { label: "No due date set", overdue: false };
  const due = new Date(`${task.due_date}T23:59:59`);
  const now = new Date();
  const done = task.status === "COMPLETED" || task.status === "DROPPED";
  if (done) return { label: `Due ${due.toLocaleDateString()}`, overdue: false };
  const diffMs = now.getTime() - due.getTime();
  if (diffMs <= 0) {
    const days = Math.ceil(-diffMs / 86_400_000);
    return { label: `${days}d left`, overdue: false };
  }
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  const pad = (n: number) => `${n}`.padStart(2, "0");
  return { label: `Overdue ${days}d ${pad(hours)}:${pad(mins)}`, overdue: true };
}

export function assigneeName(t: { assignee?: { first_name: string; last_name: string | null } | null }) {
  if (!t.assignee) return null;
  return `${t.assignee.first_name} ${t.assignee.last_name ?? ""}`.trim();
}
