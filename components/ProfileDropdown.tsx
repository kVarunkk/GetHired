"use client";

import { LogOut, User as UserIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { SessionUser } from "@/lib/supabase/get-session-user";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "next/navigation";
import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { Badge } from "./ui/badge";
import CompanyPlanLink from "./billing/CompanyPlanLink";
import SocialsComponent from "./SocialsComponent";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import React from "react";
import SetupRewardMenuItem from "./onboarding/SetupRewardMenuItem";
import MenuTrigger from "@/helpers/profile-dropdown/MenuTrigger";
import { fetcher, PROFILE_API_KEY } from "@/utils/utils";
import useSWR from "swr";

export default function ProfileDropdown({
  user,
  open,
  isMenuOpen,
  isVertical = false,
}: {
  user: SessionUser | null;
  open?: boolean;
  isMenuOpen: boolean;
  isVertical?: boolean;
}) {
  const { theme, setTheme } = useTheme();
  const isCompanyUser = user?.app_metadata?.type === "company";
  const router = useRouter();

  const logout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace(!isCompanyUser ? "/auth/login" : "/auth/login?company=true");
    router.refresh();
  };

  const { data } = useSWR(PROFILE_API_KEY, fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });

  // "Owner" or the member's role name (/api/current-user, from company_members).
  const roleLabel: string | null = isCompanyUser ? (data?.profile?.roleLabel ?? null) : null;
  // RP-REQ-016: no plan link without billing.view.
  const showPlan = !isCompanyUser || data?.profile?.access?.billingView !== false;

  return (
    <DropdownMenu>
      {isVertical ? (
        <Tooltip delayDuration={100}>
          <TooltipTrigger asChild>
            <MenuTrigger
              user={user}
              open={open}
              isMenuOpen={isMenuOpen}
              isCompanyUser={isCompanyUser}
              roleLabel={roleLabel}
              isVertical
            />
          </TooltipTrigger>
          <TooltipContent side="right" hidden={isMenuOpen}>
            <p>Profile</p>
          </TooltipContent>
        </Tooltip>
      ) : (
        <MenuTrigger
          user={user}
          open={open}
          isMenuOpen={isMenuOpen}
          isCompanyUser={isCompanyUser}
        />
      )}

      <DropdownMenuContent align="start">
        <DropdownMenuLabel className="flex items-center gap-2">
          <div
            title={user?.user_metadata.full_name || user?.email || "User"}
            className="truncate max-w-[120px]"
          >
            {user?.user_metadata.full_name || user?.email || "User"}
          </div>
          {roleLabel ? (
            <Badge variant="brand" className="w-fit">
              {roleLabel}
            </Badge>
          ) : (
            <Badge className="w-fit">
              {isCompanyUser ? "Company" : "Applicant"}
            </Badge>
          )}
        </DropdownMenuLabel>

        {data?.profile && data?.role && showPlan && (
          <DropdownMenuItem
            asChild
            className="text-muted-foreground text-xs focus:bg-transparent focus:text-muted-foreground cursor-pointer data-[highlighted]:bg-transparent"
          >
            {data.role === "applicant" ? (
              <Link href="/dashboard/buy-credits" className="w-full text-left">
                {data.profile?.ai_credits} credits available.{" "}
                <span className="underline font-medium text-foreground">
                  Recharge now
                </span>
              </Link>
            ) : (
              <CompanyPlanLink
                plan={data.profile?.plan ?? null}
                className="w-full text-left"
              />
            )}
          </DropdownMenuItem>
        )}

        {/* Mounted only while the menu is open, so it asks only then. */}
        {!isCompanyUser && data?.profile && !data.profile.filled && <SetupRewardMenuItem />}

        <DropdownMenuItem asChild>
          <Link
            href={`/get-started${isCompanyUser ? "?company=true" : ""}`}
            className="w-full flex items-center cursor-default gap-4"
          >
            <UserIcon className="text-muted-foreground  h-4 w-4" />
            Profile
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            {theme === "light" ? (
              <Sun key="light" size={16} className={"text-muted-foreground"} />
            ) : theme === "dark" ? (
              <Moon key="dark" size={16} className={"text-muted-foreground"} />
            ) : (
              <Laptop
                key="system"
                size={16}
                className={"text-muted-foreground"}
              />
            )}
            <span className="ml-2">Theme</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(e) => setTheme(e)}
              >
                <DropdownMenuRadioItem className="flex gap-2" value="light">
                  <Sun size={16} className="text-muted-foreground" />{" "}
                  <span>Light</span>
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem className="flex gap-2" value="dark">
                  <Moon size={16} className="text-muted-foreground" />{" "}
                  <span>Dark</span>
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem className="flex gap-2" value="system">
                  <Laptop size={16} className="text-muted-foreground" />{" "}
                  <span>System</span>
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>

        <DropdownMenuItem onClick={logout}>
          <LogOut className="mr-2 h-4 w-4 text-muted-foreground" />
          Logout
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <SocialsComponent />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
