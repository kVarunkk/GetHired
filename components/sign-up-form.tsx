"use client";

import { cn } from "@/utils/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { AlertCircle, Loader2 } from "lucide-react";
import InfoTooltip from "./InfoTooltip";
import { useProgress } from "react-transition-progress";
import GoogleAuthBtn from "./GoogleAuthBtn";
import { sendSignupEmail } from "@/app/actions/sign-up-email";
import { safeReturnPath } from "@/helpers/user/home-path";
import { GENERIC_EMAIL_MESSAGE, isGenericEmail } from "@/helpers/user/company-email";
import { isBlockedSignupEmail, PLUS_EMAIL_MESSAGE } from "@/helpers/user/signup-email";
import { bonusOffered } from "@/helpers/user/onboarding-config";
import { CreditRewardCallout } from "./onboarding/CreditReward";

const signUpSchema = (isCompany: boolean) =>
  z
    .object({
      email: z
        .string()
        .email({ message: "Invalid email address." })
        .refine((email) => !isBlockedSignupEmail(email), { message: PLUS_EMAIL_MESSAGE })
        .refine(
          (email) => {
            if (isCompany) {
              return !isGenericEmail(email);
            }
            return true;
          },
          {
            message: GENERIC_EMAIL_MESSAGE,
          },
        ),
      password: z
        .string()
        .min(6, { message: "Password must be at least 6 characters." }),
      repeatPassword: z.string(),
    })
    .refine((data) => data.password === data.repeatPassword, {
      message: "Passwords do not match.",
      path: ["repeatPassword"],
    });

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCompany = searchParams.get("company") === "true";
  const startProgress = useProgress();

  const returnToPath = safeReturnPath(searchParams.get("returnTo"));

  const form = useForm({
    resolver: zodResolver(signUpSchema(isCompany)),
    defaultValues: {
      email: "",
      password: "",
      repeatPassword: "",
    },
  });

  const handleSignUp = async (values: {
    email: string;
    password: string;
    repeatPassword: string;
  }) => {
    setIsLoading(true);

    try {
      const result = await sendSignupEmail(
        values.email,
        values.password,
        isCompany,
        // Applicants' confirm link still goes to the agent, unless they came
        // from a claim link (sendSignupEmail only honours /claim/… for them).
        returnToPath ? { returnTo: returnToPath } : {},
      );

      if (!result.success) throw new Error(result.error);

      form.reset();

      startTransition(() => {
        startProgress();

        router.push("/auth/sign-up-success");
      });
    } catch (error) {
      form.setError("root", {
        message: error instanceof Error ? error.message : "An error occurred",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="sm:w-[400px] w-full">
        <CardHeader>
          <CardTitle className="text-2xl">
            {isCompany && "Recruiter"} Sign up
          </CardTitle>
          <CardDescription>
            Create a new {isCompany && "recruiter"} account
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* A new applicant account can always still earn the bonus. */}
          {!isCompany && bonusOffered(true) && <CreditRewardCallout className="mb-4" />}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSignUp)}>
              <div className="flex flex-col gap-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center gap-2">
                        <Label
                          htmlFor="email"
                          className="flex items-center gap-2"
                        >
                          {isCompany && "Company"} Email
                        </Label>
                        {isCompany && (
                          <InfoTooltip
                            content={
                              <p className="text-xs">
                                Only Company Emails allowed
                              </p>
                            }
                          />
                        )}
                      </div>
                      <Input
                        id="email"
                        type="email"
                        placeholder="m@example.com"
                        required
                        aria-invalid={!!form.formState.errors.email}
                        {...field}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <Label htmlFor="password">Password</Label>
                      <Input
                        id="password"
                        type="password"
                        required
                        aria-invalid={!!form.formState.errors.password}
                        {...field}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="repeatPassword"
                  render={({ field }) => (
                    <FormItem>
                      <Label htmlFor="repeat-password">Repeat Password</Label>
                      <Input
                        id="repeat-password"
                        type="password"
                        required
                        aria-invalid={!!form.formState.errors.repeatPassword}
                        {...field}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {form.formState.errors.root && (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
                  >
                    <AlertCircle
                      aria-hidden
                      className="mt-0.5 h-4 w-4 shrink-0"
                    />
                    {form.formState.errors.root.message}
                  </p>
                )}
                <Button
                  type="submit"
                  variant="brand"
                  className="w-full"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating an account...
                    </>
                  ) : (
                    "Sign up"
                  )}
                </Button>
              </div>
              {!isCompany && (
                <div className="flex flex-col gap-5 mt-5">
                  <div className="text-center text-xs font-medium text-muted-foreground">
                    OR
                  </div>
                  <GoogleAuthBtn />
                </div>
              )}
              <div className="mt-4 text-center text-sm">
                Already have an account?{" "}
                <Link
                  href={
                    isCompany
                      ? "/auth/login?company=true" +
                        (returnToPath ? "&returnTo=" + encodeURIComponent(returnToPath) : "")
                      : returnToPath
                        ? "/auth/login?returnTo=" + encodeURIComponent(returnToPath)
                        : "/auth/login"
                  }
                  className="font-medium underline underline-offset-4 transition-colors hover:text-brand"
                >
                  Login
                </Link>
              </div>

              {!isCompany ? (
                <div className="mt-4 text-center text-xs">
                  Are you a company looking to hire candidates?{" "}
                  <Link
                    href={"/auth/sign-up?company=true"}
                    className="font-medium underline underline-offset-4 transition-colors hover:text-brand"
                  >
                    Sign up here
                  </Link>
                </div>
              ) : (
                <>
                  <div className="mt-4 text-center text-xs">
                    Free to start.{" "}
                    <Link
                      href={"/pricing/companies"}
                      className="font-medium underline underline-offset-4 transition-colors hover:text-brand"
                    >
                      See plans
                    </Link>
                  </div>
                  <div className="mt-2 text-center text-xs">
                    Are you looking for jobs?{" "}
                    <Link
                      href={"/auth/sign-up"}
                      className="font-medium underline underline-offset-4 transition-colors hover:text-brand"
                    >
                      Sign up here
                    </Link>
                  </div>
                </>
              )}
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
