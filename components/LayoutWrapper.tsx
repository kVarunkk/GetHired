"use client";

import React, { useMemo } from "react";
import {
  cn,
  fullHeightPaths,
  getNavbarVairantByPath,
} from "../utils/utils";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/supabase/get-session-user";
import NavbarComponent from "./Navbar";
import ScrollToTopButton from "./ScrollToTopButton";
import SetupRewardStrip from "./onboarding/SetupRewardStrip";

interface LayoutWrapperProps {
  user: SessionUser | null;
  children: React.ReactNode;
}

export default function LayoutWrapper({ user, children }: LayoutWrapperProps) {
  const pathname = usePathname();
  const variant = useMemo(() => {
    return getNavbarVairantByPath(pathname || "/");
  }, [pathname]);
  // A company's careers pages are the company's own, so GetHired's navbar stays off them.
  const hideNavbar = pathname === "/careers" || pathname.startsWith("/careers/");
  const isFullHeight = fullHeightPaths.some((p) => pathname.startsWith(p));

  return (
    <div
      className={cn(
        // Full-height pages get exactly the viewport, and the page fills
        // whatever the navbar leaves, so nothing has to guess its height.
        isFullHeight ? "flex h-dvh" : "flex min-h-screen",
        variant === "vertical" ? "flex-col md:flex-row" : "flex-col",
      )}
    >
      {!hideNavbar && <NavbarComponent variant={variant} initialUser={user} />}

      <div
        className={cn(
          "flex-1 w-full min-w-0",
          isFullHeight && "flex min-h-0 flex-col",
        )}
      >
        {!isFullHeight && <SetupRewardStrip user={user} pathname={pathname || "/"} />}
        {children}
      </div>
      <ScrollToTopButton />
    </div>
  );
}
