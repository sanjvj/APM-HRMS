import { useState } from "react";
import { Award, Banknote, ChevronDown, BookOpen, Briefcase, CalendarCheck, CalendarDays, CalendarRange, Camera, ClipboardCheck, Clock, DoorOpen, Gift, GraduationCap, HandCoins, Headphones, Home, IndianRupee, Inbox, LineChart, ListChecks, LogOut, MessageCircle, ScanFace, ScrollText, Settings, ShieldAlert, ShieldCheck, Sparkles, Target, TicketCheck, Trophy, Users, UserCircle, Wallet } from "lucide-react";
import { NavLink, useLocation } from "@/lib/router-compat";
import { useTranslation } from "react-i18next";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useCanAccess, type PermissionAction } from "@/features/auth/usePermissions";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import { useCurrentEmployee } from "@/features/auth/useCurrentEmployee";
import { useRosterStatus } from "@/features/duty-roster/rosterStatus";

import type { AppRole } from "@/types/domain";

type NavItem = {
  key: string;
  url: string;
  icon: typeof Home;
  module?: string;
  action?: PermissionAction;
  adminOnly?: boolean;
  hideForRoles?: AppRole[];
  allowedRoles?: AppRole[];
  matchPaths?: string[];
  excludePaths?: string[];
  children?: NavItem[];
};


type NavCategory = {
  key: string;
  items: NavItem[];
};

const trainingItem: NavItem = { key: "training", url: "/training", icon: GraduationCap };

const categories: NavCategory[] = [
  {
    key: "commandCenter",
    items: [
      { key: "dashboard", url: "/", icon: Home, module: "dashboard" },
      { key: "employees", url: "/employees", icon: Users, module: "employees", allowedRoles: ["MD", "HR"] },
    ],
  },
  {
    key: "talentLifecycle",
    items: [
      { key: "onboardingHr", url: "/onboarding", icon: ShieldCheck, module: "onboarding", matchPaths: ["/onboarding/admin"] },
      { key: "referralHub", url: "/referrals", icon: Gift, module: "referrals" },
      
    ],
  },
  {
    key: "timeCompensation",
    items: [
      { key: "timeAttendance", url: "/time", icon: CalendarCheck, module: "attendance" },
      { key: "dutyRoster", url: "/duty-roster", icon: CalendarDays },
      { key: "payrollManagement", url: "/finance", icon: IndianRupee, module: "payroll", hideForRoles: ["IC"], matchPaths: ["/salary-payments", "/joining-bond"] },
    ],
  },
  {
    key: "operations",
    items: [
      {
        key: "projectManagement",
        url: "/projects",
        icon: Briefcase,
        children: [
          { key: "projects", url: "/projects", icon: Briefcase, module: "projects" },
          { key: "chat", url: "/chat", icon: MessageCircle, module: "chat" },
        ],
      },
      { key: "appraisal", url: "/performance/appraisal", icon: Award, module: "appraisal" },
    ],
  },

  {
    key: "performanceCompliance",
    items: [
      { key: "leaderboard", url: "/leaderboard", icon: Trophy, module: "leaderboard" },
      { key: "discipline", url: "/discipline", icon: ShieldAlert, module: "disciplinary", hideForRoles: ["IC"] },
    ],
  },
  {
    key: "faceRecognition",
    items: [
      { key: "faceKiosk", url: "/attendance/face/kiosk", icon: Camera, module: "face_kiosk", allowedRoles: ["MD", "HR"] },
      { key: "faceEnroll", url: "/attendance/face/enroll", icon: ScanFace, module: "face_kiosk", allowedRoles: ["MD", "HR"] },
      { key: "myFacePhoto", url: "/attendance/face/me", icon: UserCircle },
    ],
  },
  {
    key: "systemAdministration",
    items: [
      { key: "helpdeskDesk", url: "/helpdesk", icon: Headphones, module: "helpdesk" },
      { key: "handbook", url: "/handbook", icon: BookOpen, module: "handbook" },
      { key: "sop", url: "/sop", icon: BookOpen },
      { key: "adminSettings", url: "/admin/settings", icon: Settings, adminOnly: true },
    ],
  },
];


const allGatedItems: NavItem[] = categories.flatMap((c) =>
  c.items.flatMap((it) => (it.children ? [it, ...it.children] : [it])),
);

export function AppSidebar() {
  useSidebar();
  const { pathname } = useLocation();
  const { t } = useTranslation("sidebar");
  const isMobile = useIsMobile();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const profileQ = useAuthProfile();
  const empQ = useCurrentEmployee();
  const rosterStatus = useRosterStatus();
  const rosterPendingCount =
    (rosterStatus.leaveTask.pending ? 1 : 0) +
    rosterStatus.shiftTask.count +
    rosterStatus.approvalTask.count;

  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const isSuperAdmin = roles.includes("MD");
  const isExec = isSuperAdmin || roles.includes("HR");
  const stage = (empQ.data as { lifecycle_stage?: string } | undefined)?.lifecycle_stage ?? "ACTIVE";

  // Stable hook order
  const gates = allGatedItems.map((item) =>
    useCanAccess(item.module ?? "__none__", item.action ?? "view"),
  );
  const gateByKey = new Map(allGatedItems.map((it, i) => [it.key, gates[i]]));

  const isActive = (path: string) =>
    path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);

  const isItemVisible = (item: NavItem): boolean => {
    if (item.allowedRoles && !item.allowedRoles.some((r) => roles.includes(r))) return false;
    if (item.adminOnly) return isExec;
    if (!isExec && item.hideForRoles?.some((r) => roles.includes(r))) return false;
    if (!item.module) return true;
    const gate = gateByKey.get(item.key);
    if (!gate || gate.isLoading) return false;
    return gate.allowed;
  };

  const linkClass = (active: boolean) =>
    cn(
      "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors min-w-0",
      active
        ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-sidebar-primary"
        : "text-sidebar-foreground/90 dark:text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
    );


  // Training-only mode
  if (!isExec && (stage === "TRAINING" || stage === "REJECTED")) {
    return (
      <Sidebar collapsible="icon">
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <NavLink to={trainingItem.url} className={linkClass(isActive(trainingItem.url))}>
                    <trainingItem.icon className="h-4 w-4 shrink-0" />
                    <span>{t(`items.${trainingItem.key}`)}</span>
                  </NavLink>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
    );
  }

  // Longest-URL match wins so /onboarding/admin lights up only onboardingHr, not onboarding.
  const visibleByCategory = categories.map((cat) =>
    cat.items
      .map((item) =>
        item.children
          ? { ...item, children: item.children.filter(isItemVisible) }
          : item,
      )
      .filter((item) => (item.children ? item.children.length > 0 : isItemVisible(item))),
  );
  const allVisibleFlat = visibleByCategory
    .flat()
    .flatMap((it) => (it.children ? it.children : [it]));
  const bestMatchKey = (() => {
    let best: NavItem | null = null;
    for (const it of allVisibleFlat) {
      const excluded = it.excludePaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ?? false;
      if (excluded) continue;
      const paths = [it.url, ...(it.matchPaths ?? [])];
      const hit = paths.some((p) =>
        p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`),
      );
      if (!hit) continue;
      if (!best || it.url.length > best.url.length) best = it;
    }
    return best?.key ?? null;
  })();


  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        {categories.map((cat, idx) => {
          const visibleItems = visibleByCategory[idx];
          if (visibleItems.length === 0) return null;
          return (
            <SidebarGroup key={cat.key} className={idx === 0 ? "pt-2" : "pt-5"}>
              <SidebarGroupLabel className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/70 dark:text-sidebar-foreground/90">
                {t(`categories.${cat.key}`)}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {visibleItems.map((item) => {
                    if (item.children) {
                      const childActive = item.children.some((c) => c.key === bestMatchKey);
                      const expanded = childActive || (isMobile && !!openGroups[item.key]);
                      return (
                        <SidebarMenuItem key={item.key} className="group/parent">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() =>
                              isMobile &&
                              setOpenGroups((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                            }
                            className={cn(
                              linkClass(childActive),
                              "w-full text-left select-none",
                              !isMobile && "cursor-default",
                            )}
                          >
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{t(`items.${item.key}`)}</span>
                            <ChevronDown
                              className={cn(
                                "ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform",
                                !isMobile && "group-hover/parent:rotate-180",
                                expanded && "rotate-180",
                              )}
                            />
                          </button>
                          <ul
                            className={cn(
                              "ml-4 space-y-0.5 overflow-hidden border-l border-sidebar-border pl-2 transition-all duration-200",
                              expanded
                                ? "mt-0.5 max-h-40 opacity-100"
                                : isMobile
                                  ? "max-h-0 opacity-0"
                                  : "mt-0.5 hidden group-hover/parent:block group-focus-within/parent:block",
                            )}
                          >
                            {item.children.map((child) => (
                              <li key={child.key}>
                                <NavLink to={child.url} className={linkClass(child.key === bestMatchKey)}>
                                  <child.icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{t(`items.${child.key}`)}</span>
                                </NavLink>
                              </li>
                            ))}
                          </ul>
                        </SidebarMenuItem>
                      );
                    }
                    const active = item.key === bestMatchKey;
                    let url = item.url;
                    let labelKey = item.key;
                    if (item.key === "onboardingHr") {
                      if (roles.includes("MD")) {
                        url = "/onboarding/admin";
                        labelKey = "onboardingMd";
                      } else if (roles.includes("HR")) {
                        url = "/onboarding/admin";
                        labelKey = "onboardingHr";
                      } else {
                        url = "/onboarding";
                        labelKey = "onboarding";
                      }
                    }
                    if (item.key === "handbook") {
                      if (roles.includes("MD")) labelKey = "handbookMd";
                      else if (roles.includes("HR")) labelKey = "handbookHr";
                    }
                    return (
                      <SidebarMenuItem key={item.key}>
                        <NavLink
                          to={url}
                          end={url === "/"}
                          className={linkClass(active)}
                        >
                          <item.icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{t(`items.${labelKey}`)}</span>
                          {item.key === "dutyRoster" && rosterPendingCount > 0 && (
                            <span
                              title={`${rosterPendingCount} roster item(s) pending`}
                              className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground"
                            >
                              {rosterPendingCount > 9 ? "9+" : rosterPendingCount}
                            </span>
                          )}
                        </NavLink>

                      </SidebarMenuItem>
                    );
                  })}

                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>
    </Sidebar>
  );
}
