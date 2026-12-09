import { cn, commonJobTitles, commonSkills, MAX_PROFILE_SKILLS } from "@/utils/utils";
import MultiKeywordSelectInput from "../MultiKeywordSelectInput";
import PhoneInput from "../PhoneInput";
import { CardContent } from "../ui/card";
import { Input } from "../ui/input";
import { FieldError, FieldLabel, type FieldStepProps } from "./FieldLabel";

const LINKS = [
  { field: "linkedin_url", label: "LinkedIn profile", placeholder: "e.g., https://www.linkedin.com/in/johndoe" },
  { field: "github_url", label: "GitHub URL", placeholder: "e.g., https://github.com/johndoe" },
] as const;

const KEYWORDS = {
  desired_roles: { label: "Desired job titles or roles*", items: commonJobTitles },
  top_skills: { label: "Top 5 to 10 skills*", items: commonSkills },
} as const;

/** Step 2: who they are, mostly prefilled from the resume. */
export function DetailsStep({ values, errors, onChange, markFor }: FieldStepProps) {
  const keywords = (field: keyof typeof KEYWORDS) => (
    <div>
      <FieldLabel htmlFor={field} mark={markFor(field)}>
        {KEYWORDS[field].label}
      </FieldLabel>
      <div className="mt-2">
        <MultiKeywordSelectInput
          name={field}
          label={KEYWORDS[field].label}
          initialKeywords={values[field]}
          onChange={(_, next) => onChange({ [field]: next })}
          availableItems={KEYWORDS[field].items}
          maxItems={field === "top_skills" ? MAX_PROFILE_SKILLS : undefined}
          className={cn(errors[field] && "border-destructive")}
        />
      </div>
      <FieldError message={errors[field]} />
    </div>
  );

  return (
    <CardContent className="flex flex-col gap-4 !p-0">
      <div>
        <FieldLabel htmlFor="full_name" mark={markFor("full_name")}>
          Full name*
        </FieldLabel>
        <Input
          id="full_name"
          autoComplete="name"
          placeholder="e.g., John Doe"
          value={values.full_name}
          onChange={(e) => onChange({ full_name: e.target.value })}
          aria-invalid={!!errors.full_name}
          className="mt-2"
        />
        <FieldError message={errors.full_name} />
      </div>

      <div>
        <FieldLabel htmlFor="phone" mark={markFor("phone_number")}>
          Phone number (optional)
        </FieldLabel>
        <div className="mt-2">
          <PhoneInput
            country={values.phone_country}
            number={values.phone_number}
            onChange={({ country, number }) => onChange({ phone_country: country, phone_number: number })}
            error={errors.phone_number}
          />
        </div>
      </div>

      {keywords("desired_roles")}

      <div>
        <FieldLabel htmlFor="experience_years" mark={markFor("experience_years")}>
          Years of professional experience*
        </FieldLabel>
        <Input
          id="experience_years"
          type="number"
          inputMode="numeric"
          min={0}
          placeholder="e.g., 5"
          value={values.experience_years}
          onChange={(e) => onChange({ experience_years: e.target.value === "" ? "" : Number(e.target.value) })}
          aria-invalid={!!errors.experience_years}
          className="mt-2"
        />
        <FieldError message={errors.experience_years} />
      </div>

      {keywords("top_skills")}

      {LINKS.map(({ field, label, placeholder }) => (
        <div key={field}>
          <FieldLabel htmlFor={field} mark={markFor(field)}>
            {label}
          </FieldLabel>
          <Input
            id={field}
            type="url"
            placeholder={placeholder}
            value={values[field]}
            onChange={(e) => onChange({ [field]: e.target.value })}
            aria-invalid={!!errors[field]}
            className="mt-2"
          />
          <FieldError message={errors[field]} />
        </div>
      ))}
    </CardContent>
  );
}
