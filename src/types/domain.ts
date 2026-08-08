/**
 * Domain-level type aliases derived from the generated Supabase types.
 * Always import these instead of poking into supabase/types.ts directly.
 */
import type { Database } from "@/integrations/supabase/types";

export type Tables = Database["public"]["Tables"];
export type Enums = Database["public"]["Enums"];

export type AppRole = Enums["app_role"];
export type EmploymentStatus = Enums["employment_status"];
export type EmploymentType = Enums["employment_type"];
export type AttendanceSource = Enums["attendance_source"];
export type AttendanceStatus = Enums["attendance_status"];
export type LeaveType = Enums["leave_type"];
export type RequestStatus = Enums["request_status"];
export type PayrollStatus = Enums["payroll_status"];
export type DisciplinarySeverity = Enums["disciplinary_severity"];
export type TicketStatus = Enums["ticket_status"];
export type TicketCategory = Enums["ticket_category"];

export type Employee = Tables["employees"]["Row"];
export type EmployeeInsert = Tables["employees"]["Insert"];
export type EmployeeUpdate = Tables["employees"]["Update"];

export type Location = Tables["locations"]["Row"];
export type BusinessFunction = Tables["business_functions"]["Row"];

export type AttendanceLog = Tables["attendance_logs"]["Row"];
export type LeaveRequest = Tables["leave_requests"]["Row"];
export type LeaveBalance = Tables["leave_balances"]["Row"];
export type PayrollRecord = Tables["payroll_records"]["Row"];
export type DisciplinaryLog = Tables["disciplinary_logs"]["Row"];
export type LeaderboardScore = Tables["leaderboard_scores"]["Row"];
export type Appraisal = Tables["appraisals"]["Row"];
export type Bonus = Tables["bonuses"]["Row"];
export type Referral = Tables["referrals"]["Row"];
export type HelpdeskTicket = Tables["helpdesk_tickets"]["Row"];
export type UserRole = Tables["user_roles"]["Row"];
export type Shift = Tables["shifts"]["Row"];
export type EmployeeShift = Tables["employee_shifts"]["Row"];
