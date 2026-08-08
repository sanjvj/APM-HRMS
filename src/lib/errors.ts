/**
 * Centralized error handling. Never expose raw Postgres / Supabase
 * error strings to the UI — translate to safe, user-friendly messages.
 */
import type { PostgrestError } from "@supabase/supabase-js";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string = "APP_ERROR",
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

const FRIENDLY: Record<string, string> = {
  "23505": "This record already exists.",
  "23503": "Related record is missing or has been removed.",
  "23514": "Some values are invalid for this action.",
  "42501": "You don't have permission to perform this action.",
  PGRST301: "You don't have permission to view this data.",
};

export function toAppError(err: unknown, fallback = "Something went wrong. Please try again."): AppError {
  if (err instanceof AppError) return err;

  const pg = err as Partial<PostgrestError> | undefined;
  if (pg?.code && FRIENDLY[pg.code]) {
    return new AppError(FRIENDLY[pg.code], pg.code, err);
  }
  if (pg?.message?.toLowerCase().includes("row-level security")) {
    return new AppError("You don't have permission to perform this action.", "RLS_DENIED", err);
  }
  if (pg?.message?.toLowerCase().includes("invalid status transition")) {
    return new AppError("This action is not allowed in the current state.", "INVALID_TRANSITION", err);
  }

  // Log raw error for devs, never to UI
  if (import.meta.env.DEV) console.error("[toAppError]", err);
  return new AppError(fallback, "UNKNOWN", err);
}
