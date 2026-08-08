/// <reference types="vite/client" />
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { GlobalLoadingBar } from "@/components/common/GlobalLoadingBar";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { renderErrorPage } from "@/lib/error-page";
import NotFound from "@/pages/NotFound";

import appCss from "@/styles.css?url";
import "@/i18n";

// Editorial + gamified typography stack
import "@fontsource/fraunces/400.css";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/700.css";
import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/inter-tight/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";

const OG_IMAGE =
  "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/72bc78f3-8ebd-4c29-8c54-fd64efaac8ec";
const TITLE = "APM HRMS — Annapoorna Mithai";
const DESCRIPTION =
  "Annapoorna Mithai HRMS - Employee, Attendance, Leave, Payroll and Approvals Platform for APM teams.";

/** Restore persisted theme before first paint (ported from the old main.tsx). */
const THEME_BOOTSTRAP = `try{var s=localStorage.getItem("apm-theme");if(s==="dark"||s==="light"){document.documentElement.dataset.theme=s;if(s==="dark")document.documentElement.classList.add("dark")}else{document.documentElement.dataset.theme="light"}}catch(e){document.documentElement.dataset.theme="light"}`;

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0, viewport-fit=cover" },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "author", content: "Annapoorna Mithai" },
      { name: "theme-color", content: "#A8132B" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "APM HRMS" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
    ],
    scripts: [{ children: THEME_BOOTSTRAP }],
  }),
  component: RootComponent,
  errorComponent: RootErrorComponent,
  notFoundComponent: () => (
    <RootDocument>
      <NotFound />
    </RootDocument>
  ),
});

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <RootDocument>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <GlobalLoadingBar />
          <Outlet />
        </TooltipProvider>
      </QueryClientProvider>
    </RootDocument>
  );
}

function RootErrorComponent({ error }: { error: unknown }) {
  reportLovableError(error);
  const html = renderErrorPage();
  return (
    <RootDocument>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </RootDocument>
  );
}
