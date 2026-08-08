// APM HRMS — SOP PDF generator
// Consumes src/i18n/en/sop.json and produces two branded PDFs:
//   /mnt/documents/APM-HRMS-HR-Admin-Manual.pdf
//   /mnt/documents/APM-HRMS-Employee-Manual.pdf
//
// Run:  bun scripts/sop/generate-sop-pdfs.mjs
// (or:  node scripts/sop/generate-sop-pdfs.mjs   after `npm i pdfkit`)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const SOP = JSON.parse(
  fs.readFileSync(path.join(ROOT, "src/i18n/en/sop.json"), "utf8"),
);
const OUT_DIR = "/mnt/documents";
fs.mkdirSync(OUT_DIR, { recursive: true });

const FONT_REG = path.join(__dirname, "fonts/Inter-Regular.ttf");
const FONT_BOLD = path.join(__dirname, "fonts/Inter-Bold.ttf");

// Map legacy Helvetica names to embedded Inter
const F = { reg: "Inter", bold: "Inter-Bold" };

// Strip glyphs that some PDF renderers don't have / replace with ASCII-safe variants
function clean(text) {
  if (text == null) return "";
  return String(text)
    .replace(/\u2192/g, ">")     // →
    .replace(/\u2190/g, "<")     // ←
    .replace(/\u2014/g, " — ")   // em dash (kept; Inter supports)
    .replace(/\u00A0/g, " ");    // nbsp
}

// ---- Brand tokens ------------------------------------------------------
const C = {
  primary: "#A41E2A",       // APM crimson
  primaryDark: "#7A1620",
  accent: "#E0A93C",        // warm gold
  ink: "#1F1B16",
  body: "#3D362E",
  muted: "#7A6F63",
  rule: "#E7DFD3",
  bg: "#FBF7F0",            // warm off-white
  cardBg: "#FFFFFF",
  badgeBg: "#FBEEDC",
};

const PAGE = { size: "A4", margins: { top: 72, bottom: 72, left: 64, right: 64 } };
const CONTENT_WIDTH = 595.28 - 64 - 64; // A4 width minus margins

// ---- Helpers -----------------------------------------------------------
function addBackground(doc) {
  doc.save();
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(C.bg);
  doc.restore();
}

function addFooter(doc, pageNum, totalPages, manualTitle) {
  const y = doc.page.height - 40;
  doc.save();
  doc.strokeColor(C.rule).lineWidth(0.5)
    .moveTo(64, y - 8).lineTo(doc.page.width - 64, y - 8).stroke();
  doc.fillColor(C.muted).fontSize(8).font(F.reg);
  doc.text("Annapoorna Mithai · Confidential · For internal use only", 64, y, {
    width: CONTENT_WIDTH / 2, align: "left",
  });
  doc.text(`${manualTitle}  ·  Page ${pageNum}${totalPages ? ` of ${totalPages}` : ""}`, 64 + CONTENT_WIDTH / 2, y, {
    width: CONTENT_WIDTH / 2, align: "right",
  });
  doc.restore();
}

function addHeader(doc, manualTitle) {
  doc.save();
  doc.fillColor(C.primary).fontSize(9).font(F.bold)
    .text("APM HRMS", 64, 36, { continued: true })
    .fillColor(C.muted).font(F.reg).text(`   ${manualTitle}`);
  doc.strokeColor(C.accent).lineWidth(1.2)
    .moveTo(64, 54).lineTo(doc.page.width - 64, 54).stroke();
  doc.restore();
  doc.y = PAGE.margins.top;
}

function drawLogo(doc, x, y, size = 56) {
  // Inline simplified APM brand mark: crimson rounded square with gold "A"
  doc.save();
  doc.roundedRect(x, y, size, size, size * 0.18).fill(C.primary);
  doc.fillColor(C.accent).font(F.bold).fontSize(size * 0.62)
    .text("A", x, y + size * 0.16, { width: size, align: "center" });
  doc.restore();
}

function newSectionPage(doc, ctx, { resetH1 = false } = {}) {
  doc.addPage();
  addBackground(doc);
  addHeader(doc, ctx.manualTitle);
  if (resetH1) doc.y = PAGE.margins.top;
}

function ensureSpace(doc, ctx, needed) {
  if (doc.y + needed > doc.page.height - 80) {
    newSectionPage(doc, ctx);
  }
}

function h1(doc, ctx, text) {
  ensureSpace(doc, ctx, 80);
  doc.moveDown(0.2);
  doc.fillColor(C.primary).font(F.bold).fontSize(22)
    .text(text, { width: CONTENT_WIDTH });
  doc.moveDown(0.2);
  doc.strokeColor(C.accent).lineWidth(2)
    .moveTo(64, doc.y).lineTo(64 + 48, doc.y).stroke();
  doc.moveDown(0.8);
}

function h2(doc, ctx, text) {
  ensureSpace(doc, ctx, 60);
  doc.moveDown(0.6);
  doc.fillColor(C.ink).font(F.bold).fontSize(14)
    .text(text, { width: CONTENT_WIDTH });
  doc.moveDown(0.3);
}

function h3(doc, ctx, text) {
  ensureSpace(doc, ctx, 36);
  doc.moveDown(0.3);
  doc.fillColor(C.primaryDark).font(F.bold).fontSize(10.5)
    .text(text.toUpperCase(), { width: CONTENT_WIDTH, characterSpacing: 0.6 });
  doc.moveDown(0.15);
}

function para(doc, ctx, text, opts = {}) {
  ensureSpace(doc, ctx, 28);
  doc.fillColor(opts.color || C.body).font(opts.font || F.reg)
    .fontSize(opts.size || 10.5)
    .text(text, { width: CONTENT_WIDTH, align: opts.align || "left", lineGap: 2 });
  doc.moveDown(opts.gap ?? 0.4);
}

function badge(doc, label, value, x, y, maxW) {
  const padX = 6, padY = 3;
  doc.font(F.bold).fontSize(8.5);
  const labelW = doc.widthOfString(label);
  doc.font(F.reg).fontSize(8.5);
  const valueW = doc.widthOfString(" " + value);
  const w = Math.min(maxW, labelW + valueW + padX * 2);
  const h = 16;
  doc.save();
  doc.roundedRect(x, y, w, h, 4).fill(C.badgeBg);
  doc.fillColor(C.primaryDark).font(F.bold).fontSize(8.5)
    .text(label, x + padX, y + padY + 1, { width: w - padX * 2, continued: true });
  doc.fillColor(C.body).font(F.reg).text(" " + value);
  doc.restore();
  return { w, h };
}

function metaRow(doc, ctx, items) {
  // items: [{label, value}]
  ensureSpace(doc, ctx, 24);
  const startY = doc.y;
  let x = 64;
  const maxW = CONTENT_WIDTH;
  for (const it of items) {
    if (!it.value) continue;
    const { w } = badge(doc, it.label, it.value, x, startY, maxW);
    x += w + 6;
    if (x > 64 + CONTENT_WIDTH - 80) {
      x = 64;
      doc.y = startY + 20;
    }
  }
  doc.y = startY + 22;
  doc.moveDown(0.4);
}

function steps(doc, ctx, stepList) {
  let i = 1;
  for (const s of stepList) {
    const labelText = s.label || "";
    const detailText = s.detail || "";
    // Measure label + detail
    doc.font(F.bold).fontSize(10.5);
    const labelH = doc.heightOfString(labelText, { width: CONTENT_WIDTH - 28 });
    doc.font(F.reg).fontSize(10);
    const detailH = detailText
      ? doc.heightOfString(detailText, { width: CONTENT_WIDTH - 28, lineGap: 1.5 })
      : 0;
    const blockH = labelH + (detailH ? detailH + 4 : 0) + 8;
    ensureSpace(doc, ctx, blockH + 4);

    const top = doc.y;
    // Number circle
    doc.save();
    doc.circle(64 + 10, top + 8, 9).fill(C.primary);
    doc.fillColor("#FFFFFF").font(F.bold).fontSize(9)
      .text(String(i), 64, top + 4.5, { width: 20, align: "center" });
    doc.restore();
    // Label
    doc.fillColor(C.ink).font(F.bold).fontSize(10.5)
      .text(labelText, 64 + 26, top, { width: CONTENT_WIDTH - 28 });
    if (detailText) {
      doc.fillColor(C.body).font(F.reg).fontSize(10)
        .text(detailText, 64 + 26, doc.y + 2, {
          width: CONTENT_WIDTH - 28, lineGap: 1.5,
        });
    }
    doc.moveDown(0.5);
    i++;
  }
}

function notes(doc, ctx, list) {
  if (!list || list.length === 0) return;
  h3(doc, ctx, "Notes & gotchas");
  for (const n of list) {
    ensureSpace(doc, ctx, 24);
    const top = doc.y;
    doc.save();
    doc.fillColor(C.accent).font(F.bold).fontSize(11)
      .text("•", 64, top, { width: 12 });
    doc.restore();
    doc.fillColor(C.body).font(F.reg).fontSize(10)
      .text(n, 64 + 14, top, { width: CONTENT_WIDTH - 14, lineGap: 1.5 });
    doc.moveDown(0.25);
  }
  doc.moveDown(0.2);
}

function divider(doc) {
  doc.moveDown(0.4);
  doc.strokeColor(C.rule).lineWidth(0.6)
    .moveTo(64, doc.y).lineTo(doc.page.width - 64, doc.y).stroke();
  doc.moveDown(0.6);
}

// ---- Page builders -----------------------------------------------------
function buildCover(doc, ctx) {
  addBackground(doc);
  // Top crimson band
  doc.save();
  doc.rect(0, 0, doc.page.width, 220).fill(C.primary);
  // gold strip
  doc.rect(0, 220, doc.page.width, 6).fill(C.accent);
  doc.restore();

  drawLogo(doc, 64, 70, 84);

  doc.fillColor("#FFFFFF").font(F.bold).fontSize(11)
    .text("ANNAPOORNA MITHAI", 168, 92, { characterSpacing: 2 });
  doc.fillColor(C.accent).font(F.reg).fontSize(9)
    .text("HRMS · Standard Operating Procedures", 168, 110, { characterSpacing: 1.2 });

  // Title block
  doc.fillColor(C.ink).font(F.bold).fontSize(34)
    .text(ctx.manualTitle, 64, 280, { width: CONTENT_WIDTH });
  doc.moveDown(0.2);
  doc.fillColor(C.primary).font(F.bold).fontSize(14)
    .text(ctx.audience, 64, doc.y, { width: CONTENT_WIDTH });
  doc.moveDown(0.4);
  doc.fillColor(C.muted).font(F.reg).fontSize(11)
    .text(ctx.tagline, { width: CONTENT_WIDTH, lineGap: 3 });

  // Document control box
  const boxY = 540;
  doc.save();
  doc.roundedRect(64, boxY, CONTENT_WIDTH, 150, 6).fill(C.cardBg)
    .strokeColor(C.rule).lineWidth(0.6).stroke();
  doc.restore();
  doc.fillColor(C.primaryDark).font(F.bold).fontSize(10)
    .text("DOCUMENT CONTROL", 80, boxY + 16, { characterSpacing: 1 });

  const rows = [
    ["Version", "1.0"],
    ["Effective date", new Date().toISOString().slice(0, 10)],
    ["Owner", "Human Resources, Annapoorna Mithai"],
    ["Classification", "Internal — Confidential"],
    ["Application", "APM HRMS (hrms.annapoornamithai.in)"],
  ];
  let ry = boxY + 40;
  for (const [k, v] of rows) {
    doc.fillColor(C.muted).font(F.reg).fontSize(9.5).text(k, 80, ry, { width: 140 });
    doc.fillColor(C.ink).font(F.bold).fontSize(9.5).text(v, 220, ry, { width: CONTENT_WIDTH - 156 });
    ry += 18;
  }
}

function buildIntro(doc, ctx) {
  newSectionPage(doc, ctx, { resetH1: true });
  h1(doc, ctx, "About this manual");
  para(doc, ctx, ctx.intro);

  h2(doc, ctx, "How to use this document");
  for (const line of ctx.howToUse) {
    para(doc, ctx, "• " + line, { gap: 0.2 });
  }

  h2(doc, ctx, "Conventions");
  para(doc, ctx, "Yellow pill badges show who can perform an action and where to find it. Numbered red circles indicate sequential steps. The “Notes & gotchas” block lists exceptions and common pitfalls.");

  h2(doc, ctx, "Support");
  para(doc, ctx, "Reach the HR team at hr@annapoornamithai.in for access issues, master-data requests, or to report bugs. For privileged actions (audit log access, payroll reopen, role grants) contact the SUPER_ADMIN named in your onboarding letter.");
}

function buildToc(doc, ctx, chapters) {
  newSectionPage(doc, ctx, { resetH1: true });
  h1(doc, ctx, "Table of contents");
  let n = 1;
  for (const ch of chapters) {
    ensureSpace(doc, ctx, 22);
    const y = doc.y;
    doc.fillColor(C.primary).font(F.bold).fontSize(11)
      .text(String(n).padStart(2, "0"), 64, y, { width: 28 });
    doc.fillColor(C.ink).font(F.bold).fontSize(11)
      .text(ch.title, 96, y, { width: CONTENT_WIDTH - 32 });
    if (ch.summary) {
      doc.fillColor(C.muted).font(F.reg).fontSize(9.5)
        .text(ch.summary, 96, doc.y + 2, { width: CONTENT_WIDTH - 32 });
    }
    doc.moveDown(0.5);
    n++;
  }
}

function buildChapter(doc, ctx, ch, index) {
  newSectionPage(doc, ctx, { resetH1: true });
  // Chapter eyebrow
  doc.fillColor(C.accent).font(F.bold).fontSize(10)
    .text(`CHAPTER ${String(index + 1).padStart(2, "0")}`, { characterSpacing: 2 });
  doc.moveDown(0.1);
  h1(doc, ctx, ch.title);

  if (ch.summary) para(doc, ctx, ch.summary, { size: 11.5, color: C.body, gap: 0.6 });

  metaRow(doc, ctx, [
    { label: "Who:", value: ch.whoCanDo },
    { label: "Where:", value: ch.navigation },
  ]);

  divider(doc);

  h3(doc, ctx, "Step-by-step");
  steps(doc, ctx, ch.steps || []);

  notes(doc, ctx, ch.notes || []);
}

function buildAppendix(doc, ctx) {
  newSectionPage(doc, ctx, { resetH1: true });
  h1(doc, ctx, "Appendix");

  h2(doc, ctx, "Role matrix");
  const matrix = [
    ["SUPER_ADMIN", "Full access. Only role allowed to reopen locked payroll and grant other admin roles."],
    ["FULL_ADMIN", "Day-to-day HR admin. All modules, all employees."],
    ["MANAGER", "Approves leave/permission and adds disciplinary/appreciation entries for the downstream reporting tree."],
    ["VIEW_ONLY_EXEC", "Read-only oversight for executives. No mutations."],
    ["EMPLOYEE", "Self-service: own attendance, leaves, payslips, profile, advances."],
  ];
  for (const [k, v] of matrix) {
    ensureSpace(doc, ctx, 30);
    const top = doc.y;
    doc.fillColor(C.primary).font(F.bold).fontSize(10.5)
      .text(k, 64, top, { width: 130 });
    doc.fillColor(C.body).font(F.reg).fontSize(10)
      .text(v, 200, top, { width: CONTENT_WIDTH - 136, lineGap: 1.5 });
    doc.moveDown(0.5);
  }

  h2(doc, ctx, "Glossary");
  const glossary = [
    ["LOP", "Loss of pay. A day not paid because attendance/leave was insufficient."],
    ["NR / R", "Non-Rotating vs Rotating employment type. NR employees get a fixed annual leave entitlement."],
    ["Paise", "1/100 of a rupee. All money in the system is stored as integer paise; UI converts for display."],
    ["IST", "Indian Standard Time (Asia/Kolkata). All timestamps shown in IST."],
    ["RLS", "Row-Level Security — database rule that prevents users from reading rows they should not see."],
    ["Attester", "A senior colleague (usually the manager) who vouches for a salary-advance request before HR admin approves it."],
    ["Biometric punch", "Attendance record created by an outlet device and ingested via the biometric-ingest endpoint."],
  ];
  for (const [k, v] of glossary) {
    ensureSpace(doc, ctx, 24);
    const top = doc.y;
    doc.fillColor(C.primaryDark).font(F.bold).fontSize(10)
      .text(k, 64, top, { width: 110 });
    doc.fillColor(C.body).font(F.reg).fontSize(10)
      .text(v, 180, top, { width: CONTENT_WIDTH - 116, lineGap: 1.5 });
    doc.moveDown(0.4);
  }

  h2(doc, ctx, "Support contacts");
  para(doc, ctx, "HR helpdesk:  hr@annapoornamithai.in");
  para(doc, ctx, "Payroll queries:  payroll@annapoornamithai.in");
  para(doc, ctx, "System administrator (technical):  it@annapoornamithai.in");
}

// ---- Build PDFs --------------------------------------------------------
function chaptersFromSection(sectionKey, topicOrder) {
  const sec = SOP.sections[sectionKey];
  const out = [];
  const orderedKeys = topicOrder ?? Object.keys(sec.topics);
  for (const key of orderedKeys) {
    const t = sec.topics[key];
    if (!t) continue;
    out.push({
      key,
      title: t.title,
      summary: t.summary,
      whoCanDo: t.whoCanDo,
      navigation: t.navigation,
      steps: t.steps,
      notes: t.notes,
    });
  }
  return out;
}

function buildPdf(outPath, ctx, chapters) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      ...PAGE,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: ctx.manualTitle,
        Author: "Annapoorna Mithai · HR",
        Subject: "APM HRMS Standard Operating Procedures",
        Keywords: "APM, HRMS, SOP, manual",
      },
    });
    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);
    doc.registerFont(F.reg, FONT_REG);
    doc.registerFont(F.bold, FONT_BOLD);

    // Wrap doc.text to sanitize every string we draw
    const origText = doc.text.bind(doc);
    doc.text = function (txt, ...rest) { return origText(clean(txt), ...rest); };


    // Cover
    buildCover(doc, ctx);
    // Intro
    buildIntro(doc, ctx);
    // ToC
    buildToc(doc, ctx, chapters);
    // Chapters
    chapters.forEach((ch, idx) => buildChapter(doc, ctx, ch, idx));
    // Appendix
    buildAppendix(doc, ctx);

    // Footers + page numbers (skip cover = page 0)
    const range = doc.bufferedPageRange();
    const total = range.count;
    for (let i = 0; i < total; i++) {
      doc.switchToPage(i);
      if (i === 0) continue; // cover
      addFooter(doc, i, total - 1, ctx.manualTitle);
    }

    doc.end();
    stream.on("finish", () => resolve(outPath));
    stream.on("error", reject);
  });
}

// ---- Manuals -----------------------------------------------------------

const adminChapters = [
  // Combine admin + manager content into the HR Admin Manual
  ...chaptersFromSection("admin", [
    "config", "master", "onboarding", "payroll", "advances-admin", "audit",
  ]),
  ...chaptersFromSection("manager", [
    "leaves", "attendance", "discipline", "leaderboard",
  ]),
];

// Inject a Biometric Devices chapter that doesn't exist in sop.json yet
adminChapters.splice(5, 0, {
  key: "biometric",
  title: "Biometric devices (per outlet)",
  summary: "Register outlet biometric devices, monitor their heartbeat, and let punches flow automatically into attendance logs.",
  whoCanDo: "SUPER_ADMIN, FULL_ADMIN",
  navigation: "Sidebar → Admin Settings → Biometric devices tab",
  steps: [
    { label: "Open Biometric devices tab", detail: "From Admin Settings, switch to the Biometric devices tab. The table lists every registered device with outlet, device serial, last-seen timestamp, and status." },
    { label: "Register a new device", detail: "Click + Add device → pick the outlet, give the device a friendly name and serial number, then save. A one-time API key is shown — copy and configure it on the device (or the on-site agent)." },
    { label: "Configure the device / agent", detail: "Point the device or its local agent at the biometric-ingest endpoint. Include the x-device-key header on every request. Punches are upserted into attendance_logs, with check-in = earliest punch and check-out = latest punch of the day." },
    { label: "Monitor heartbeat", detail: "The Last seen column updates every time a payload arrives. Anything older than 30 minutes during business hours is highlighted in red — investigate the device immediately." },
    { label: "Rotate the API key", detail: "If the key is leaked or the device is replaced, click Rotate key. The previous key is invalidated immediately and a new one is shown once. Update the device before next punch." },
  ],
  notes: [
    "Manual attendance entries (added by HR) always override device punches for the same day.",
    "Device punches NEVER overwrite an APPROVED leave or holiday — they are stored in biometric_punches_raw for audit but skipped from attendance_logs.",
    "If an employee is missing from the device mapping, the punch is rejected with reason UNKNOWN_EMPLOYEE — fix by adding their employee_code to the device's roster.",
  ],
});

const employeeChapters = chaptersFromSection("employee", [
  "mark-attendance", "apply-leave", "payslips", "advance-request", "profile-docs", "password",
]);

const adminCtx = {
  manualTitle: "HR Admin Manual",
  audience: "For HR Admin, SUPER_ADMIN, FULL_ADMIN, MANAGER and VIEW_ONLY_EXEC roles",
  tagline: "The complete operating guide for running Annapoorna Mithai's people operations on APM HRMS — from first login to payroll close-out, audit reviews, and biometric device management.",
  intro: "This manual documents every administrative workflow available in APM HRMS. It is the single source of truth for HR operations and is reviewed by the HR head each quarter. Read the chapters in order on your first pass; afterwards use the table of contents to jump straight to the task you need.",
  howToUse: [
    "Each chapter follows the same structure: purpose, who can perform it, where to find it in the app, numbered steps, and notes/gotchas.",
    "Pill badges in yellow show role permission and navigation path at a glance.",
    "Red numbered circles are the action sequence — perform them in order.",
    "The Notes & gotchas block at the end of each chapter lists exceptions, edge cases, and common mistakes.",
    "Where this manual disagrees with the in-app SOP (Sidebar → System SOP), the in-app version is newer.",
  ],
};

const employeeCtx = {
  manualTitle: "Employee Manual",
  audience: "For every Annapoorna Mithai employee",
  tagline: "Your everyday guide to APM HRMS — marking attendance, applying for leave, downloading payslips, requesting a salary advance, and keeping your profile up to date.",
  intro: "APM HRMS is your one-stop portal for attendance, leave, payslips, salary advances, and personal information. This manual walks through every self-service action you can perform from your phone or laptop browser. The whole app is also available in Hindi and Tamil — switch from the language menu in the topbar.",
  howToUse: [
    "Start with Chapter 01 (Marking daily attendance) — it is the most common task.",
    "Each chapter ends with Notes & gotchas: tips and common pitfalls. Skim them.",
    "If your screen doesn't match a step in this manual, refresh the page or sign out and back in — your app may need to update.",
    "For anything not covered here, contact HR (hr@annapoornamithai.in).",
  ],
};

// ---- Run ---------------------------------------------------------------
const adminOut = path.join(OUT_DIR, "APM-HRMS-HR-Admin-Manual.pdf");
const employeeOut = path.join(OUT_DIR, "APM-HRMS-Employee-Manual.pdf");

await buildPdf(adminOut, adminCtx, adminChapters);
console.log("✔ Wrote", adminOut);
await buildPdf(employeeOut, employeeCtx, employeeChapters);
console.log("✔ Wrote", employeeOut);
