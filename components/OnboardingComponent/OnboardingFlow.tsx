"use client";

import { startTransition, useCallback, useEffect, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Sparkles } from "lucide-react";
import toast from "react-hot-toast";
import { useProgress } from "react-transition-progress";
import { checkOnboardingResumeAction } from "@/app/actions/onboarding/check-onboarding-resume";
import { chooseOnboardingResumeAction } from "@/app/actions/onboarding/choose-onboarding-resume";
import { previewProfileUpdateAction } from "@/app/actions/onboarding/preview-profile-update";
import { saveOnboardingDraftAction } from "@/app/actions/onboarding/save-onboarding-draft";
import { submitOnboardingAction } from "@/app/actions/submit-onboarding";
import {
  agentPromptHref,
  ONBOARDING_PROMPT,
  PROFILE_UPDATE_PROMPT,
  savePendingPrompt,
} from "@/helpers/agent/prompt-draft";
import type { OnboardingClaimPrefill } from "@/helpers/candidates/claim-prefill-form";
import { APPLICANT_HOME } from "@/helpers/user/home-path";
import { CreditRewardCallout } from "@/components/onboarding/CreditReward";
import { refreshSetupProgress } from "@/components/onboarding/refresh-setup-progress";
import { ONBOARDING_BONUS_CREDITS, PROFILE_UPDATE_OFFERS_ENABLED } from "@/helpers/user/onboarding-config";
import type { OnboardingState } from "@/helpers/user/onboarding-draft";
import type { OnboardingStep } from "@/helpers/user/onboarding-progress";
import PageHeader from "../PageHeader";
import ProfileUpdateList from "../profile-updates/ProfileUpdateList";
import StickyActionBar from "../StickyActionBar";
import { DetailsStep } from "../onboarding-steps/DetailsStep";
import { PreferencesStep } from "../onboarding-steps/PreferencesStep";
import { Step6ResumeUpload, uploadResumeFile, type ResumeSelection } from "../onboarding-steps/Step6";
import { Button } from "../ui/button";
import { Card, CardHeader } from "../ui/card";
import { Progress } from "../ui/progress";
import {
  applyClaim,
  finishProblem,
  initOnboardingState,
  nextSave,
  ONBOARDING_STEPS,
  onboardingReducer,
  stepErrors,
  toProfile,
  type FormField,
  type FormValues,
  type OnboardingMachineState,
  type SaveStatus,
} from "./onboarding-machine";
import { isTaken, toggleDifference, type ResumeDifferences } from "./resume-differences";

export const AUTOSAVE_DELAY_MS = 1000;

const STEP_TITLES: Record<OnboardingStep, string> = {
  resume: "Add your resume",
  details: "Confirm your details",
  preferences: "What you want",
};

const MISSING_RESUME = "Please upload your resume.";
const RESUME_FAILED = "We couldn't use this resume. Please try again.";

type Props = {
  initial: OnboardingState;
  /** Editing a finished profile: saved only on submit (OB-REQ-044). */
  onboarded: boolean;
  /** BIT-105: fields and a resume from a claimed company candidate. */
  claimPrefill?: OnboardingClaimPrefill;
  /** Where to go once saved, instead of the applicant home. */
  returnTo?: string | null;
  /** Finishing adds the bonus. */
  offersBonus?: boolean;
};

function initState({ initial, onboarded, claimPrefill }: Props): OnboardingMachineState {
  const state = initOnboardingState({
    values: initial.values,
    suggested: initial.suggested,
    step: onboarded ? "details" : initial.progress.step,
    autoSave: !onboarded,
  });
  return claimPrefill ? applyClaim(state, claimPrefill.fields) : state;
}

function SaveState({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === "idle") return null;
  return (
    <p role="status" className="mr-auto flex items-center gap-2 text-xs text-muted-foreground">
      {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Couldn't save"}
      {status === "error" && (
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={onRetry}>
          Retry
        </Button>
      )}
    </p>
  );
}

/**
 * The three-step onboarding form (OB-REQ-040 to OB-REQ-048). What it shows and
 * what it saves are decided by `onboardingReducer`; this runs the saves.
 */
export default function OnboardingFlow(props: Props) {
  const { initial, onboarded, claimPrefill, returnTo, offersBonus = false } = props;
  const [state, dispatch] = useReducer(onboardingReducer, props, initState);
  const [resume, setResume] = useState<ResumeSelection>(() => ({
    resume_file: null,
    resume_id: initial.resume?.id ?? null,
    uploaded_resume_id: null,
    resume_parsing: false,
    claim_resume_name: claimPrefill?.resume?.name ?? null,
    use_claim_resume: !!claimPrefill?.resume && !initial.resume,
  }));
  const [resumeLocation, setResumeLocation] = useState(initial.resumeLocation);
  const [choosing, setChoosing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** OB-REQ-109: what a newly picked resume says differently, for an onboarded person. */
  const [differences, setDifferences] = useState<ResumeDifferences | null>(null);
  const router = useRouter();
  const startProgress = useProgress();

  // The saves read the latest state from here, outside React's render.
  const latest = useRef(state);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishing = useRef(false);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  const save = useCallback(() => {
    if (inFlight.current || finishing.current) return;
    const due = nextSave(latest.current);
    if (!due) return;
    dispatch({ type: "saveStarted", fields: due.fields, step: due.step });
    inFlight.current = saveOnboardingDraftAction(due.patch, due.step ? { step: due.step } : {})
      .then(
        (result) =>
          result.ok
            ? ({ type: "saveSucceeded", errors: result.errors } as const)
            : ({ type: "saveFailed" } as const),
        () => ({ type: "saveFailed" }) as const,
      )
      .then((event) => {
        inFlight.current = null;
        dispatch(event);
        if (event.type === "saveSucceeded") void refreshSetupProgress();
      });
  }, []);

  // About a second after the last change.
  useEffect(() => {
    if (state.debounce === 0) return;
    timer.current = setTimeout(save, AUTOSAVE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [state.debounce, save]);

  // At once on Back, Next and Retry, or when the save before it finishes.
  useEffect(() => {
    if (state.urgent && !state.inFlight) save();
  }, [state.urgent, state.inFlight, state.step, save]);

  // Best effort: the tab may close before it lands.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [save]);

  const change = (changes: Partial<FormValues>) => {
    setError(null);
    dispatch({ type: "change", changes });
  };

  const markFor = (field: FormField) => {
    if (!state.suggested.includes(field)) return null;
    const claimed = claimPrefill?.fields[field as keyof OnboardingClaimPrefill["fields"]];
    return claimed != null && JSON.stringify(claimed) === JSON.stringify(state.values[field])
      ? `From ${claimPrefill!.companyName}`
      : "From your resume";
  };

  /** Shows the picked resume's differences, with the usual ones already taken. */
  const compareResume = async (resumeId: string | null) => {
    if (resumeId === (differences?.resumeId ?? initial.resume?.id ?? null)) return;
    // An earlier resume's changes go first.
    let values = latest.current.values;
    for (const change of differences?.changes ?? []) {
      if (isTaken(values, change)) values = { ...values, ...toggleDifference(differences!, values, change, false) };
    }
    const base = values;
    let found: ResumeDifferences | null = null;
    if (resumeId && resumeId !== initial.resume?.id) {
      setChoosing(true);
      // A failure never holds up the form (OB-REQ-101).
      const changes = await previewProfileUpdateAction({ resumeId }).catch(() => []);
      setChoosing(false);
      found = { resumeId, changes, base };
      for (const change of changes) {
        if (change.ticked) values = { ...values, ...toggleDifference(found, values, change, true) };
      }
    }
    setDifferences(found);
    if (values !== latest.current.values) dispatch({ type: "change", changes: values });
  };

  /** Reads the picked file, once confirmed (OB-REQ-125). Null when it couldn't be. */
  const readPickedFile = async (file: File) => {
    setChoosing(true);
    setResume((current) => ({ ...current, resume_parsing: true }));
    const uploaded = await uploadResumeFile(file, resume.uploaded_resume_id);
    const resumeId = uploaded.resumeId ?? null;
    // The file stays either way, to try again or change.
    setResume((current) => ({
      ...current,
      resume_parsing: false,
      resume_id: resumeId,
      uploaded_resume_id: resumeId ?? current.uploaded_resume_id,
    }));
    setChoosing(false);
    if (uploaded.problem) setError(uploaded.problem);
    return resumeId;
  };

  /** An onboarded person's other resume has to be one that can be read (OB-REQ-130). */
  const usable = async (resumeId: string) => {
    setChoosing(true);
    const result = await checkOnboardingResumeAction({ resumeId }).catch(() => ({
      ok: false as const,
      error: RESUME_FAILED,
    }));
    setChoosing(false);
    if (!result.ok) setError(result.error);
    return result.ok;
  };

  /** Step 1's Next: the chosen resume is read, and a claimed one imported (OB-REQ-047). */
  const leaveResumeStep = async () => {
    const picked = resume.resume_id ? null : resume.resume_file;
    let resumeId = resume.resume_id;
    if (picked) {
      resumeId = await readPickedFile(picked);
      if (!resumeId) return;
    }
    const choice =
      resume.use_claim_resume && claimPrefill
        ? { claimToken: claimPrefill.token }
        : resumeId
          ? { resumeId }
          : null;
    // There's no way past without a resume (OB-REQ-042).
    if (!choice) return;

    if (onboarded) {
      // A claimed resume is imported on submit, and a new file was just read.
      const chosenId = choice.resumeId ?? null;
      if (chosenId && !picked && chosenId !== initial.resume?.id && !(await usable(chosenId))) return;
      // The profile isn't prefilled: another resume is compared with it.
      if (PROFILE_UPDATE_OFFERS_ENABLED) {
        await compareResume(chosenId);
      }
      return dispatch({ type: "next" });
    }

    setChoosing(true);
    try {
      const result = await chooseOnboardingResumeAction(choice);
      if (!result.ok) return setError(result.error);
      // Imported once: going back doesn't copy it again.
      setResume((current) => ({
        ...current,
        resume_id: result.resumeId,
        use_claim_resume: false,
        claim_resume_name: "claimToken" in choice ? null : current.claim_resume_name,
      }));
      setResumeLocation(result.state.resumeLocation);
      dispatch({
        type: "resumeApplied",
        values: result.state.values,
        suggested: result.state.suggested,
        claim: claimPrefill?.fields,
      });
      dispatch({ type: "next" });
    } catch {
      setError(RESUME_FAILED);
    } finally {
      setChoosing(false);
    }
  };

  const finish = async () => {
    const problem = finishProblem(state.values, state.suggested);
    if (problem) {
      dispatch({ type: "invalid", step: problem.step, errors: problem.errors });
      return setError(problem.message);
    }
    // An onboarded user's claimed resume is still imported on submit.
    const claimToken = onboarded && resume.use_claim_resume ? claimPrefill?.token : undefined;
    const resumeId = resume.use_claim_resume ? null : resume.resume_id;
    if (!resumeId && !claimToken) {
      dispatch({ type: "invalid", step: "resume", errors: {} });
      return setError(MISSING_RESUME);
    }

    // No draft save may start now, or land after the profile.
    finishing.current = true;
    if (timer.current) clearTimeout(timer.current);
    dispatch({ type: "finishStarted" });
    setSubmitting(true);
    const toastId = toast.loading("Saving your profile...");
    try {
      await inFlight.current;
      const data = new FormData();
      data.append("profileData", JSON.stringify(toProfile(state.values, state.suggested)));
      if (resumeId) data.append("resumeId", resumeId);
      else data.append("claimToken", claimToken!);

      const result = await submitOnboardingAction(data);
      if ("error" in result) throw new Error(result.error);

      toast.success(
        result.creditsAwarded
          ? `Profile complete. ${result.creditsAwarded} credits added.`
          : onboarded
            ? "Profile saved."
            : "Profile complete! Welcome to GetHired.",
        { id: toastId },
      );
      // The job page we may return to reads this cache, which still says not onboarded.
      await refreshSetupProgress();
      startTransition(() => {
        startProgress();
        router.push(returnTo ?? APPLICANT_HOME);
      });
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Something went wrong. Please try again.";
      toast.error(message, { id: toastId });
      setError(message);
      finishing.current = false;
      dispatch({ type: "finishFailed" });
      setSubmitting(false);
    }
  };

  const next = () => {
    setError(null);
    if (state.step === "resume") return void leaveResumeStep();
    if (state.step === "preferences") return void finish();
    const errors = stepErrors(state.step, state.values);
    if (Object.keys(errors).length) {
      dispatch({ type: "invalid", step: state.step, errors });
      return;
    }
    dispatch({ type: "next" });
  };

  const back = () => {
    setError(null);
    dispatch({ type: "back" });
  };

  /** A picked file that hasn't been read yet. */
  const unread = !!resume.resume_file && !resume.resume_id;
  const hasResume = resume.use_claim_resume || !!resume.resume_id || unread;
  const mainLabel =
    state.step === "preferences"
      ? onboarded
        ? "Save"
        : offersBonus
          ? `Finish and get ${ONBOARDING_BONUS_CREDITS} credits`
          : "Finish"
      : state.step === "resume" && unread
        ? "Use this resume"
        : "Next";
  const stepNumber = ONBOARDING_STEPS.indexOf(state.step) + 1;
  const agentPrompt = onboarded ? PROFILE_UPDATE_PROMPT : ONBOARDING_PROMPT;
  const fieldStep = { values: state.values, errors: state.errors, onChange: change, markFor };

  return (
    <div className="flex flex-col w-full gap-6 mb-20 p-4">
      <PageHeader
        title="Profile"
        description={
          <>
            Your roles, skills and resume. Visibility, outreach and email preferences are in{" "}
            <Link
              href="/settings"
              className="font-medium text-foreground underline underline-offset-4 transition-colors hover:text-brand"
            >
              Settings
            </Link>
            .
          </>
        }
      />
      {offersBonus && !onboarded && <CreditRewardCallout className="max-w-2xl" />}

      <div className="flex max-w-2xl flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {onboarded
            ? "Want a second opinion? The agent can review your profile and suggest improvements."
            : "Rather chat? The agent can set up your profile for you."}
        </p>
        <Button asChild variant="brand" className="shrink-0">
          <Link href={agentPromptHref(agentPrompt)} onClick={() => savePendingPrompt(agentPrompt)}>
            <Sparkles className="h-4 w-4" />
            {onboarded ? "Improve with the Agent" : "Complete with the Agent"}
          </Link>
        </Button>
      </div>

      {claimPrefill && (
        <p className="max-w-2xl rounded-xl border p-4 text-sm text-muted-foreground">
          We&apos;ve filled in what {claimPrefill.companyName} has on file for you. Check each step.
        </p>
      )}

      <Card className="flex w-full max-w-2xl flex-col gap-6 !border-none !p-0 shadow-none">
        <CardHeader className="gap-3 !p-0">
          <Progress value={(stepNumber / ONBOARDING_STEPS.length) * 100} />
          <div>
            <p className="text-xs text-muted-foreground">
              Step {stepNumber} of {ONBOARDING_STEPS.length}
            </p>
            <h2 className="text-lg font-semibold">{STEP_TITLES[state.step]}</h2>
          </div>
        </CardHeader>

        {state.step === "resume" && (
          <Step6ResumeUpload
            formData={resume}
            setFormData={(update) => {
              setError(null);
              setResume(update);
            }}
            errors={{}}
            deferUpload
            claimNote={
              onboarded
                ? undefined
                : "A copy is added to your resumes when you press Next. Or choose another below."
            }
          />
        )}
        {state.step === "details" && !!differences?.changes.length && (
          <div className="flex flex-col gap-3 rounded-xl border p-4">
            <div>
              <h3 className="text-sm font-semibold">From this resume</h3>
              <p className="text-sm text-muted-foreground">
                Ticked changes are in the form below. Saving it keeps what you see.
              </p>
            </div>
            <ProfileUpdateList
              idPrefix="resume-difference"
              changes={differences.changes}
              selected={differences.changes
                .filter((change) => isTaken(state.values, change))
                .map((change) => change.field)}
              onToggle={(field, checked) => {
                const found = differences.changes.find((c) => c.field === field)!;
                change(toggleDifference(differences, state.values, found, checked));
              }}
            />
          </div>
        )}
        {state.step === "details" && <DetailsStep {...fieldStep} />}
        {state.step === "preferences" && <PreferencesStep {...fieldStep} resumeLocation={resumeLocation} />}

        {/* In the sticky bar, so the error shows wherever Next was clicked. */}
        <StickyActionBar className="justify-end">
          {error && (
            <p
              role="alert"
              className="flex w-full items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
            >
              <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}
          {!onboarded && <SaveState status={state.status} onRetry={() => dispatch({ type: "flush" })} />}
          <Button variant="outline" onClick={back} disabled={stepNumber === 1 || submitting || choosing}>
            Back
          </Button>
          <Button
            variant="brand"
            onClick={next}
            disabled={submitting || choosing || resume.resume_parsing || (state.step === "resume" && !hasResume)}
          >
            {(submitting || choosing) && <Loader2 className="h-4 w-4 animate-spin" />}
            {mainLabel}
          </Button>
        </StickyActionBar>
      </Card>
    </div>
  );
}
