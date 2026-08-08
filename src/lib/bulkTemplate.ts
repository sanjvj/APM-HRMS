/**
 * Bulk employee upload — template generation, file parsing, row validation.
 *
 * Template layout mirrors the operations spreadsheet the HR team already
 * maintains, so uploading it directly "just works":
 *
 *   S.No | Name | Designation | Location | Phone | Employment Type |
 *   Date of Joining | Business Department | Sub Department | Category |
 *   Reporting to | Final Authorized Person
 *
 * Role permission resolution rules (in order):
 *   1. If Designation contains "HR" → intended_role = HR.
 *   2. Otherwise Category → intended_role via CATEGORY_TO_ROLE.
 *   3. If neither yields a match, the row errors out.
 */
import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { Employee, Location, BusinessFunction } from "@/types/domain";
import type { EnumOption } from "@/api/systemConfig";

/** Columns as they appear (and must appear) in the uploaded sheet. */
export const BULK_COLUMNS = [
  "S.No",
  "Name",
  "Designation",
  "Location",
  "Phone",
  "Employment Type",
  "Date of Joining",
  "Business Department",
  "Sub Department",
  "Category",
  "Reporting to",
  "Final Authorized Person",
] as const;

export type BulkColumn = (typeof BULK_COLUMNS)[number];

/** Header aliases → canonical BULK_COLUMNS name. Case-insensitive, trimmed. */
const HEADER_ALIASES: Record<string, BulkColumn> = {
  "s.no": "S.No",
  "s.n": "S.No",
  "sno": "S.No",
  "sr no": "S.No",
  "name": "Name",
  "employee name": "Name",
  "designation": "Designation",
  "location": "Location",
  "outlet": "Location",
  "branch": "Location",
  "phone": "Phone",
  "mobile": "Phone",
  "contact": "Phone",
  "employment type": "Employment Type",
  "type": "Employment Type",
  "date of joining": "Date of Joining",
  "doj": "Date of Joining",
  "joining date": "Date of Joining",
  "business vertical": "Business Department",
  "vertical": "Business Department",
  "department": "Business Department",
  "sub department": "Sub Department",
  "sub-department": "Sub Department",
  "category": "Category",
  "role": "Category",
  "reporting to": "Reporting to",
  "reports to": "Reporting to",
  "manager": "Reporting to",
  "final authorized person": "Final Authorized Person",
  "final authorised person": "Final Authorized Person",
  "authorized person": "Final Authorized Person",
};

/** Category label (as typed by HR) → app_role enum value. */
const CATEGORY_TO_ROLE: Record<string, string> = {
  "individual contributor": "IC",
  "ic": "IC",
  "individual": "IC",
  "staff": "IC",
  "supervisor": "SUPERVISOR",
  "manager": "MANAGER",
  "leader": "LEADER",
  "team leader": "LEADER",
  "hr": "HR",
  "human resources": "HR",
  "md": "MD",
  "managing director": "MD",
};

const REQUIRED: BulkColumn[] = [
  "Name",
  "Phone",
  "Employment Type",
  "Location",
  "Business Department",
  "Date of Joining",
];

/** Sample rows shipped inside the downloadable template. */
const SAMPLE_ROWS: Record<BulkColumn, string>[] = [
  {
    "S.No": "1",
    "Name": "Arun Pandi A",
    "Designation": "Asst Manager",
    "Location": "Bypass Branch",
    "Phone": "9965218205",
    "Employment Type": "R",
    "Date of Joining": "11.07.2022",
    "Business Department": "Operations",
    "Sub Department": "Service",
    "Category": "Manager",
    "Reporting to": "Mr. Sujan (MD)",
    "Final Authorized Person": "Mr. Sujan (MD)",
  },
  {
    "S.No": "2",
    "Name": "Priya HR",
    "Designation": "HR Executive",
    "Location": "Corporate Office",
    "Phone": "9876500001",
    "Employment Type": "R",
    "Date of Joining": "01.04.2024",
    "Business Department": "Human Resources",
    "Sub Department": "People Ops",
    "Category": "Individual Contributor",
    "Reporting to": "Mr. Sujan (MD)",
    "Final Authorized Person": "Mr. Sujan (MD)",
  },
  {
    "S.No": "3",
    "Name": "Kameshwaran",
    "Designation": "Captain",
    "Location": "Bypass Branch",
    "Phone": "7806982139",
    "Employment Type": "R",
    "Date of Joining": "22.06.2026",
    "Business Department": "Operations",
    "Sub Department": "Service",
    "Category": "Individual Contributor",
    "Reporting to": "Mr. Arun Pandi",
    "Final Authorized Person": "Mr. Sujan (MD)",
  },
];

export interface RawRow {
  rowIndex: number; // 1-based, matches spreadsheet row (header is row 1)
  raw: Record<string, string>;
}

export interface ResolvedRow {
  rowIndex: number;
  raw: Record<string, string>;
  // Resolved fields ready for createEmployee()
  resolved: {
    first_name: string;
    last_name: string;
    phone: string;
    biometric_user_id?: string | null;
    employment_type: string;
    intended_role: string;
    location_id: string;
    business_function_id: string;
    date_of_joining: string;
    email: string | null;
    reporting_manager_id: string | null;
    designation: string | null;
    ctc_paise: number | null;
    religion: string | null;
    is_legacy_employee: boolean;
  } | null;
  errors: string[];
  warnings: string[];
  loginKind: "email" | "code_pin";
}

/* ---------- Template downloads ---------- */

function templateRows(): string[][] {
  return [
    BULK_COLUMNS.slice(),
    ...SAMPLE_ROWS.map((row) => BULK_COLUMNS.map((c) => row[c])),
  ];
}

export function downloadCsvTemplate() {
  const csv = Papa.unparse(templateRows());
  triggerDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
    "apm-employees-template.csv",
  );
}

export function downloadXlsxTemplate() {
  const ws = XLSX.utils.aoa_to_sheet(templateRows());
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Employees");
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  triggerDownload(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    "apm-employees-template.xlsx",
  );
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- File parsing ---------- */

export async function parseFile(file: File): Promise<RawRow[]> {
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "csv") return parseCsv(file);
  if (ext === "xlsx" || ext === "xls") return parseXlsx(file);
  throw new Error("Unsupported file type. Upload a .csv or .xlsx file.");
}

function parseCsv(file: File): Promise<RawRow[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => canonicalHeader(h),
      complete: (res) => {
        resolve(
          res.data.map((raw, i) => ({
            rowIndex: i + 2,
            raw: normalizeRow(raw),
          })),
        );
      },
      error: (err) => reject(err),
    });
  });
}

async function parseXlsx(file: File): Promise<RawRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: "",
    raw: false,
  });
  return rows.map((raw, i) => {
    const remapped: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      remapped[canonicalHeader(k)] = v;
    }
    return { rowIndex: i + 2, raw: normalizeRow(remapped) };
  });
}

function canonicalHeader(h: string): string {
  const key = String(h ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return HEADER_ALIASES[key] ?? h.trim();
}

function normalizeRow(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[k.trim()] = v == null ? "" : String(v).trim();
  }
  return out;
}

/* ---------- Helpers ---------- */

function splitName(full: string): { first: string; last: string } {
  const parts = full.replace(/\s+/g, " ").trim().split(" ");
  if (parts.length === 0 || !parts[0]) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

/** Accept DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD. Returns YYYY-MM-DD. */
function normalizeDate(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (!m) return null;
  const dd = m[1].padStart(2, "0");
  const mm = m[2].padStart(2, "0");
  let yyyy = m[3];
  if (yyyy.length === 2) yyyy = (parseInt(yyyy) > 50 ? "19" : "20") + yyyy;
  const d = new Date(`${yyyy}-${mm}-${dd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return `${yyyy}-${mm}-${dd}`;
}

function normalizePhone(input: string): string {
  return input.replace(/[^0-9+]/g, "");
}

/** Fuzzy match a name against a Map of name→id. Tries exact → lowercased →
 *  space/punct-stripped equality. Returns undefined if nothing matches. */
function fuzzyLookup(name: string, map: Map<string, string>): string | undefined {
  if (!name) return undefined;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const direct = map.get(name.toLowerCase());
  if (direct) return direct;
  const target = norm(name);
  for (const [k, id] of map.entries()) {
    if (norm(k) === target) return id;
  }
  // "By Pass" ↔ "Bypass Branch" style: substring either way
  for (const [k, id] of map.entries()) {
    const nk = norm(k);
    if (nk.includes(target) || target.includes(nk)) return id;
  }
  return undefined;
}

/** Category → role, with HR designation override. */
function resolveRole(
  category: string,
  designation: string,
  validRoles: Set<string>,
): { role: string | null; note?: string } {
  const desig = designation.toLowerCase();
  if (/(^|[^a-z])hr([^a-z]|$)/.test(desig) || desig.includes("human resource")) {
    return { role: "HR", note: "Designation is HR → forced HR role" };
  }
  const cat = category.trim().toLowerCase();
  const mapped = CATEGORY_TO_ROLE[cat];
  if (mapped && validRoles.has(mapped)) return { role: mapped };
  // Try exact match against enum values (e.g. user typed "MANAGER").
  const upper = category.trim().toUpperCase();
  if (validRoles.has(upper)) return { role: upper };
  return { role: null };
}

/* ---------- Validation / resolution ---------- */

export interface ValidationContext {
  locations: Location[];
  businessFunctions: BusinessFunction[];
  employees: Employee[];
  roles: EnumOption[];
  employmentTypes: EnumOption[];
}

export function validateRows(rows: RawRow[], ctx: ValidationContext): ResolvedRow[] {
  const locByName = new Map(ctx.locations.map((l) => [l.name.toLowerCase(), l.id]));
  const bfByName = new Map(
    ctx.businessFunctions.map((b) => [b.name.toLowerCase(), b.id]),
  );
  const roleValues = new Set(ctx.roles.map((r) => r.value.toUpperCase()));
  const typeValues = new Set(ctx.employmentTypes.map((t) => t.value.toUpperCase()));
  const seenPhones = new Set<string>();

  return rows.map((row) => {
    const r = row.raw;
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const req of REQUIRED) {
      if (!r[req]) errors.push(`Missing ${req}`);
    }

    // Name → first/last
    const { first, last } = splitName(r["Name"] || "");
    if (!first) errors.push("Name is required");

    // Phone
    const phone = normalizePhone(r["Phone"] || "");
    if (phone && !/^[0-9+]{7,15}$/.test(phone)) {
      errors.push(`Invalid phone "${r["Phone"]}"`);
    }
    if (phone) {
      if (seenPhones.has(phone)) errors.push("Duplicate phone in this file");
      else seenPhones.add(phone);
    }

    // Employment type
    const empType = (r["Employment Type"] || "").toUpperCase();
    if (empType && !typeValues.has(empType)) {
      errors.push(`Unknown Employment Type "${r["Employment Type"]}" (use R or NR)`);
    }

    // Location
    const locationId = fuzzyLookup(r["Location"] || "", locByName);
    if (r["Location"] && !locationId) {
      errors.push(`Location "${r["Location"]}" not found`);
    }

    // Business Department → business_function
    const bfId = fuzzyLookup(r["Business Department"] || "", bfByName);
    if (r["Business Department"] && !bfId) {
      errors.push(`Business Department "${r["Business Department"]}" not found`);
    }

    // Date of joining
    const dojNormalized = normalizeDate(r["Date of Joining"] || "");
    if (r["Date of Joining"] && !dojNormalized) {
      errors.push(`Invalid Date of Joining "${r["Date of Joining"]}" (use DD.MM.YYYY)`);
    }

    // Role resolution — HR designation override, else Category → role
    const { role, note } = resolveRole(
      r["Category"] || "",
      r["Designation"] || "",
      roleValues,
    );
    if (!role) {
      errors.push(
        r["Category"]
          ? `Category "${r["Category"]}" doesn't map to any role`
          : "Category is required to assign role permission",
      );
    } else if (note) {
      warnings.push(note);
    }

    // Sub Department is captured as informational metadata only (not stored)
    if (r["Sub Department"]) {
      // no-op — kept for reference in the preview table
    }

    // Reporting to / Final Authorized Person — assigned later via profile.
    if (r["Reporting to"] || r["Final Authorized Person"]) {
      warnings.push("Reporting hierarchy will be linked from the employee profile");
    }

    const loginKind: "email" | "code_pin" = "code_pin";

    const bioUserId = r["Biometric Device User ID"] || r["Device User ID"] || r["Device ID"] || r["Biometric ID"] || r["biometric_user_id"] || null;

    const resolved =
      errors.length === 0
        ? {
            first_name: first,
            last_name: last,
            phone,
            biometric_user_id: bioUserId ? bioUserId.trim() : null,
            employment_type: empType,
            intended_role: role!,
            location_id: locationId!,
            business_function_id: bfId!,
            date_of_joining: dojNormalized!,
            email: null,
            reporting_manager_id: null,
            designation: r["Designation"] || null,
            ctc_paise: null,
            religion: null,
            is_legacy_employee: true,
          }
        : null;

    return { rowIndex: row.rowIndex, raw: r, resolved, errors, warnings, loginKind };
  });
}

/* ---------- Credentials export ---------- */

export interface CredentialRow {
  employee_code: string;
  name: string;
  login_kind: "email" | "code_pin";
  identifier: string;
  secret: string;
}

export function downloadCredentialsCsv(rows: CredentialRow[]) {
  const csv = Papa.unparse({
    fields: ["employee_code", "name", "login_kind", "identifier", "secret"],
    data: rows.map((r) => [r.employee_code, r.name, r.login_kind, r.identifier, r.secret]),
  });
  triggerDownload(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
    `apm-credentials-${Date.now()}.csv`,
  );
}
