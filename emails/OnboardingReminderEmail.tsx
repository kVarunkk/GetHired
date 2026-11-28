import * as React from "react";
import { BaseEmailLayout } from "./BaseEmailLayout";
import { Heading, Text, Section, Button, Link } from "react-email";

interface OnboardingReminderEmailProps {
  userName: string;
  /** What's left, from onboarding progress. */
  nextStep: string;
  /** Credits finishing adds, or 0 when this person gets none. */
  bonusCredits: number;
  unsubscribeUrl: string;
}

export const OnboardingReminderEmail = ({
  userName,
  nextStep,
  bonusCredits,
  unsubscribeUrl,
}: OnboardingReminderEmailProps) => {
  return (
    <BaseEmailLayout previewText="">
      <Heading className="text-2xl font-bold text-gray-800 my-6 text-color">
        Hi {userName}, your profile is nearly there
      </Heading>

      <Text className="text-base text-gray-700 mb-2">
        Finish your profile to get jobs matched to you.
      </Text>
      <Text className="text-base text-gray-700 mb-6">{nextStep}</Text>
      {bonusCredits > 0 && (
        <Text className="text-base text-gray-700 mb-6">
          Finishing also adds {bonusCredits} AI credits to your account.
        </Text>
      )}

      <Section className="text-start my-16">
        <Button
          href="https://gethired.devhub.co.in/get-started"
          className="bg-black text-white link-color py-3 px-6 rounded-md text-lg font-bold no-underline"
        >
          Finish my profile
        </Button>
      </Section>

      <Text className="text-base text-gray-700 mt-10 ">
        Best regards,
        <br />
        The GetHired Team
      </Text>

      <Text className="text-xs text-gray-500 mt-8">
        Don&apos;t want these reminders?{" "}
        <Link href={unsubscribeUrl} className="text-blue-600 underline">
          Unsubscribe
        </Link>
      </Text>
    </BaseEmailLayout>
  );
};

OnboardingReminderEmail.PreviewProps = {
  userName: "ada",
  nextStep: "Next, add your resume. It fills in most of your profile for you.",
  bonusCredits: 5,
  unsubscribeUrl: "https://gethired.devhub.co.in/unsubscribe/onboarding/token",
} satisfies OnboardingReminderEmailProps;

export default OnboardingReminderEmail;
