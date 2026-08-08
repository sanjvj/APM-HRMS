import { useState, useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "@/lib/router-compat";
import { LogOut, KeyRound, ChevronDown, User, Moon, Sun, DoorOpen } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { BrandLogo } from "@/components/common/BrandLogo";
import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { InstallAppButton } from "@/components/layout/InstallAppButton";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { ChangePasswordDialog } from "@/components/auth/ChangePasswordDialog";
import { FaceEnrollmentBanner } from "@/components/common/FaceEnrollmentBanner";
import { OffPreferenceBanner } from "@/components/common/OffPreferenceBanner";
import { MonthlyRosterGate } from "@/components/duty-roster/MonthlyRosterGate";

import { supabase } from "@/api/client";
import { useAuth, useCurrentEmployee } from "@/features/auth";
import { useAuthProfile } from "@/features/auth/useAuthProfile";
import { ROLE_LABEL, REVIEW_TIER } from "@/features/auth/permissions";
import type { AppRole } from "@/types/domain";
import { useIsMobile } from "@/hooks/use-mobile";
import { useUIStore } from "@/store/uiStore";
import { cn } from "@/lib/utils";

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { data: currentEmployee } = useCurrentEmployee();
  const profileQ = useAuthProfile();
  const roles = (profileQ.data?.roles ?? []) as AppRole[];
  const primaryRole: AppRole | undefined = roles.length
    ? [...roles].sort((a, b) => (REVIEW_TIER[a] ?? 99) - (REVIEW_TIER[b] ?? 99))[0]
    : undefined;
  const isMobile = useIsMobile();
  const { t } = useTranslation("common");
  const [changePwOpen, setChangePwOpen] = useState(false);
  const theme = useUIStore((s) => s.theme);
  const toggleTheme = useUIStore((s) => s.toggleTheme);
  const isChatRoute = location.pathname === "/chat" || location.pathname.startsWith("/chat/");

  // Live clock chip
  const [now, setNow] = useState<Date>(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  }

  return (
    <SidebarProvider defaultOpen={!isMobile}>
      <div className={cn("flex w-full bg-background", isChatRoute ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]")}>
        <AppSidebar />
        <div className={cn("flex-1 flex flex-col min-w-0 pb-safe", isChatRoute && "h-[100dvh] overflow-hidden")}>
          <div className="sticky top-0 z-40 pt-safe bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75 border-b border-line">
            <header className="h-14 flex items-center justify-between gap-2 px-3 sm:px-4">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <SidebarTrigger className="tap-target" />
                <BrandLogo size={28} short tagline="HRMS" />
              </div>
              <div className="flex items-center gap-1 sm:gap-3">
                <span className="hidden md:inline-flex items-center h-9 px-3 rounded-md border border-line-2 text-[11px] font-mono text-ink-2 bg-raise">
                  {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle theme"
                  className="tap-target inline-flex items-center justify-center h-9 w-9 rounded-md border border-line-2 bg-raise text-ink-2 hover:text-[hsl(var(--cta))] hover:border-[hsl(var(--cta)/0.5)] transition"
                >
                  {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <NotificationBell />
                <InstallAppButton />
                <LanguageSwitcher />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="gap-2 tap-target">
                      {primaryRole && (
                        <span
                          className="hidden sm:inline-flex items-center h-6 px-2 rounded-full border border-line-2 bg-raise text-[10px] font-semibold tracking-wide uppercase text-ink-2"
                          title={`Role: ${ROLE_LABEL[primaryRole]}`}
                        >
                          {ROLE_LABEL[primaryRole]}
                        </span>
                      )}
                      <span className="hidden text-xs text-muted-foreground md:inline truncate max-w-[200px]">
                        {[currentEmployee?.first_name, currentEmployee?.last_name].filter(Boolean).join(" ") || user?.email}
                      </span>
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel className="truncate">{[currentEmployee?.first_name, currentEmployee?.last_name].filter(Boolean).join(" ") || user?.email}</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {currentEmployee?.id && (
                      <DropdownMenuItem onSelect={() => navigate(`/employees/${currentEmployee.id}`)}>
                        <User className="mr-2 h-4 w-4" />
                        {t("topbar.myProfile")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => setChangePwOpen(true)}>
                      <KeyRound className="mr-2 h-4 w-4" />
                      {t("topbar.changePassword")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => navigate("/exit/me")}>
                      <DoorOpen className="mr-2 h-4 w-4" />
                      {t("topbar.initiateSeparation", "Initiate Separation")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={signOut}>
                      <LogOut className="mr-2 h-4 w-4" />
                      {t("topbar.signOut")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>
            <FaceEnrollmentBanner />
            <OffPreferenceBanner />
          </div>
          <main
            className={cn(
              "flex-1 scroll-pt-16",
              isChatRoute ? "overflow-hidden" : "overflow-auto",
            )}
          >
            <div
              className={cn(
                "mx-auto w-full max-w-screen-2xl animate-apm-fade",
                isChatRoute
                  ? "h-full px-0 pt-0 pb-0"
                  : "px-3 pt-3 pb-6 sm:px-6 sm:pt-5 sm:pb-8 lg:px-8",
              )}
            >
              <Outlet />
            </div>
          </main>
        </div>
        <ChangePasswordDialog open={changePwOpen} onOpenChange={setChangePwOpen} />
        <MonthlyRosterGate />
      </div>
    </SidebarProvider>
  );
}

