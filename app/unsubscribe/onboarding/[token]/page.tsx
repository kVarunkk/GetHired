import type { Metadata } from "next";
import { notFound } from "next/navigation";
import UnsubscribeReminders from "@/components/onboarding/UnsubscribeReminders";
import { verifyReminderUnsubscribeToken } from "@/helpers/user/reminder-unsubscribe-token";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

/** OB-REQ-084, public: the unsubscribe link in the onboarding reminder. */
export default async function UnsubscribeOnboardingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = decodeURIComponent(raw);
  if (!verifyReminderUnsubscribeToken(token)) notFound();

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col justify-center gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">Unsubscribe</h1>
      <p className="text-sm text-muted-foreground">
        Stop reminders to finish your profile, and other product emails from GetHired?
      </p>
      <UnsubscribeReminders token={token} />
    </main>
  );
}
