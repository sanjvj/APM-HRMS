import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { employeesApi } from "@/api";
import type { ResolvedRow, CredentialRow } from "@/lib/bulkTemplate";

/**
 * Default 4-digit PIN handed to every bulk-uploaded employee. They sign in
 * with their APM code + this PIN and are then forced to pick a fresh 4-digit
 * PIN on their first successful login.
 */
export const DEFAULT_BULK_PIN = "2026";
// Backwards-compat re-export (still imported by BulkUploadDialog).
export const DEFAULT_EMAIL_PASSWORD = DEFAULT_BULK_PIN;

export interface ImportProgress {
  done: number;
  total: number;
  current?: string;
}

export interface ImportFailure {
  rowIndex: number;
  name: string;
  message: string;
}

export interface ImportSummary {
  credentials: CredentialRow[];
  failures: ImportFailure[];
}

/**
 * Runs the bulk import row-by-row. Every uploaded employee is provisioned
 * with an APM-code auth account and the shared default PIN (`2026`), so no
 * HR approval step is needed. `must_change_password = true` is set so the
 * app forces them to choose their own 4-digit PIN on first sign-in.
 */
export function useBulkImportEmployees() {
  const qc = useQueryClient();
  const [progress, setProgress] = useState<ImportProgress>({ done: 0, total: 0 });

  const mutation = useMutation({
    mutationFn: async (rows: ResolvedRow[]): Promise<ImportSummary> => {
      const ready = rows.filter((r) => r.resolved);
      setProgress({ done: 0, total: ready.length });
      const credentials: CredentialRow[] = [];
      const failures: ImportFailure[] = [];

      for (let i = 0; i < ready.length; i++) {
        const row = ready[i];
        const p = row.resolved!;
        const name = `${p.first_name} ${p.last_name}`;
        setProgress({ done: i, total: ready.length, current: name });

        try {
          const created = await employeesApi.createEmployee(p as never);
          const { identifier, secret } = await employeesApi.bulkProvisionLogin(
            created.id,
            DEFAULT_BULK_PIN,
          );
          credentials.push({
            employee_code: created.employee_code,
            name,
            login_kind: "code_pin",
            identifier,
            secret,
          });
        } catch (err) {
          failures.push({
            rowIndex: row.rowIndex,
            name,
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }

      setProgress({ done: ready.length, total: ready.length });
      return { credentials, failures };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["employees"] }),
  });

  return { ...mutation, progress };
}
