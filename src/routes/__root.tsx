import {
  type ErrorComponentProps,
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { BottomNav } from "@/components/BottomNav";
import { DriveDetector } from "@/components/DriveDetector";
import { ForgottenTripBar } from "@/components/ForgottenTripBar";
import { UpdateBanner } from "@/components/UpdateBanner";
import { OfflineChip } from "@/components/OfflineChip";
import { registerOfflineWorker, reloadOnMissingPart } from "@/lib/offline";
import { TripWatcher } from "@/components/TripWatcher";
import { RewardEffects } from "@/components/RewardEffects";
import { SoundDirector } from "@/components/SoundDirector";
import { InkWorld } from "@/components/InkWorld";
import { TitleCard, TitleCardScript } from "@/components/TitleCard";
import { SkyClock } from "@/components/SkyClock";
import { useCloudSync } from "@/hooks/use-auth";
import { isNativeApp } from "@/lib/location";
import { TAB_NONCE_KEY } from "@/lib/app-login";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">הדף לא נמצא</h2>
        <p className="mt-2 text-sm text-muted-foreground">הדף שחיפשת לא קיים.</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            חזרה לדשבורד
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">משהו השתבש</h1>
        <p className="mt-2 text-sm text-muted-foreground">נסה לרענן או חזור לדשבורד.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            נסה שוב
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground"
          >
            דשבורד
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "דרייבר" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { title: "דרייבר - ניהול הכנסות והוצאות" },
      { name: "description", content: "אפליקציה אישית לנהג: מעקב הכנסות, הוצאות, רווחיות ויעדים." },
      { name: "theme-color", content: "#f3ead3" },
      { property: "og:title", content: "דרייבר - ניהול הכנסות והוצאות" },
      { name: "twitter:title", content: "דרייבר - ניהול הכנסות והוצאות" },
      {
        property: "og:description",
        content: "אפליקציה אישית לנהג: מעקב הכנסות, הוצאות, רווחיות ויעדים.",
      },
      {
        name: "twitter:description",
        content: "אפליקציה אישית לנהג: מעקב הכנסות, הוצאות, רווחיות ויעדים.",
      },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/e397d361-fa3c-4d13-9cc0-5bea876e2119/id-preview-d55009be--9e7d4022-af91-480e-b8bd-078f9e2f11cf.lovable.app-1781112958267.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/e397d361-fa3c-4d13-9cc0-5bea876e2119/id-preview-d55009be--9e7d4022-af91-480e-b8bd-078f9e2f11cf.lovable.app-1781112958267.png",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700;800;900&family=Karantina:wght@400;700&family=Secular+One&display=swap",
      },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/**
 * Google sign-in for the installed app runs in a Chrome tab (src/lib/app-login.ts).
 * If Google's redirect lands anywhere but /app-login, send that tab on to it.
 */
function useAppLoginReturn() {
  useEffect(() => {
    if (isNativeApp() || window.location.pathname === "/app-login") return;
    try {
      if (!sessionStorage.getItem(TAB_NONCE_KEY)) return;
    } catch {
      return;
    }
    window.location.replace(`/app-login${window.location.hash}`);
  }, []);
}

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="he" dir="rtl" suppressHydrationWarning>
      <head>
        <HeadContent />
        <TitleCardScript />
      </head>
      <body>
        <TitleCard />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  useCloudSync();
  useAppLoginReturn();
  useEffect(registerOfflineWorker, []);
  useEffect(reloadOnMissingPart, []);

  return (
    <>
      <main className="relative min-h-screen text-foreground pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
        <Outlet />
      </main>
      <TripWatcher />
      <DriveDetector />
      <ForgottenTripBar />
      <UpdateBanner />
      <OfflineChip />
      <InkWorld />
      <SkyClock />
      <RewardEffects />
      <SoundDirector />
      <BottomNav />
      {/* Short by default; toasts with an undo button keep a few seconds more. */}
      <Toaster position="top-center" richColors duration={2500} />
    </>
  );
}
