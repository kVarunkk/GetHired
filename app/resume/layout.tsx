import type { ReactNode } from "react";
import ProfileUpdateHost from "@/components/profile-updates/ProfileUpdateHost";

/** Holds the profile update dialog, which outlives the page's refreshes. */
export default function ResumeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ProfileUpdateHost />
    </>
  );
}
