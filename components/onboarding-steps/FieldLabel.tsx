import type { ReactNode } from "react";
import { Badge } from "../ui/badge";
import { Label } from "../ui/label";
import type { FormErrors, FormField, FormValues } from "../OnboardingComponent/onboarding-machine";

/** What both of the form's field steps get. */
export type FieldStepProps = {
  values: FormValues;
  errors: FormErrors;
  onChange: (changes: Partial<FormValues>) => void;
  /** Where an unconfirmed value came from, e.g. "From your resume". */
  markFor: (field: FormField) => string | null;
};

export function FieldLabel({ htmlFor, children, mark }: { htmlFor: string; children: ReactNode; mark?: string | null }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label htmlFor={htmlFor}>{children}</Label>
      {mark && (
        <Badge variant="outline" className="font-normal text-muted-foreground">
          {mark}
        </Badge>
      )}
    </div>
  );
}

export function FieldError({ message }: { message?: string }) {
  return message ? <p className="mt-1 text-sm text-destructive">{message}</p> : null;
}
