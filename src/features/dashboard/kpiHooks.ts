import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toAppError } from "@/lib/errors";

const TERMINAL_TICKET_STATUSES = ["CLOSED", "REJECTED", "CANCELLED", "RESOLVED"];
const OVERDUE_MS = 48 * 60 * 60 * 1000;
/** An outlet is "critically staffed" when active headcount is below this threshold. */
const CRITICAL_HEADCOUNT_THRESHOLD = 3;

export function useOpenTicketsKpi() {
  const q = useQuery({
    queryKey: ["dash", "openTickets"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("helpdesk_tickets")
        .select("created_at", { count: "exact" })
        .not("status_code", "in", `(${TERMINAL_TICKET_STATUSES.join(",")})`);
      if (error) throw toAppError(error);
      const cutoff = Date.now() - OVERDUE_MS;
      const overdue = (data ?? []).filter((r) => new Date(r.created_at).getTime() < cutoff).length;
      return { openTicketsCount: count ?? 0, overdueTicketsCount: overdue };
    },
  });
  return {
    openTicketsCount: q.data?.openTicketsCount ?? 0,
    overdueTicketsCount: q.data?.overdueTicketsCount ?? 0,
    isLoading: q.isLoading,
  };
}

export function useFlightRisksKpi() {
  const q = useQuery({
    queryKey: ["dash", "flightRisks"],
    staleTime: 60_000,
    queryFn: async () => {
      const [exits, highRisk] = await Promise.all([
        supabase
          .from("exit_requests")
          .select("id", { count: "exact", head: true })
          .in("status", ["PENDING_MANAGER", "PENDING_HR"]),
        supabase
          .from("employees")
          .select("id", { count: "exact", head: true })
          .eq("observation_status", "HIGH_RISK")
          .eq("is_deleted", false),
      ]);
      if (exits.error) throw toAppError(exits.error);
      if (highRisk.error) throw toAppError(highRisk.error);
      return { flightRisksCount: (exits.count ?? 0) + (highRisk.count ?? 0) };
    },
  });
  return {
    flightRisksCount: q.data?.flightRisksCount ?? 0,
    isLoading: q.isLoading,
  };
}

/**
 * Counts active outlets whose current headcount is below the critical threshold.
 * Uses `locations` × `employees.location_id` since there's no explicit
 * `minimum_headcount` column yet.
 */
export function useCriticalStaffingKpi() {
  const q = useQuery({
    queryKey: ["dash", "criticalStaffing", CRITICAL_HEADCOUNT_THRESHOLD],
    staleTime: 60_000,
    queryFn: async () => {
      const [locs, emps] = await Promise.all([
        supabase.from("locations").select("id").eq("is_active", true),
        supabase
          .from("employees")
          .select("location_id")
          .eq("is_deleted", false)
          .not("location_id", "is", null),
      ]);
      if (locs.error) throw toAppError(locs.error);
      if (emps.error) throw toAppError(emps.error);

      const counts = new Map<string, number>();
      for (const row of emps.data ?? []) {
        const id = (row as { location_id: string | null }).location_id;
        if (!id) continue;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      const totalOutlets = (locs.data ?? []).length;
      const critical = (locs.data ?? []).filter(
        (l) => (counts.get(l.id) ?? 0) < CRITICAL_HEADCOUNT_THRESHOLD,
      ).length;
      return { criticalStaffingCount: critical, totalOutlets };
    },
  });
  return {
    criticalStaffingCount: q.data?.criticalStaffingCount ?? 0,
    totalOutlets: q.data?.totalOutlets ?? 0,
    threshold: CRITICAL_HEADCOUNT_THRESHOLD,
    isLoading: q.isLoading,
  };
}
