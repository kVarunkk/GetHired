import { Plus } from "lucide-react";
import { cn, commonIndustries, commonWorkStyles } from "@/utils/utils";
import { HOURS_PER_WEEK, isSalaryPeriod, SALARY_PERIOD_LABELS, SALARY_PERIODS } from "@/helpers/salary/period";
import { COMPANY_SIZES } from "@/helpers/user/onboarding-profile";
import CurrencySelect from "../CurrencySelect";
import InfoTooltip from "../InfoTooltip";
import LocationSearchSelect from "../LocationSearchSelect";
import MultiKeywordSelect from "../MultiKeywordSelect";
import MultiKeywordSelectInput from "../MultiKeywordSelectInput";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../ui/accordion";
import { Button } from "../ui/button";
import { CardContent } from "../ui/card";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { FieldError, FieldLabel, type FieldStepProps } from "./FieldLabel";
import { SALARY_PLACEHOLDERS, SalaryInput } from "./Step2";

const OPTIONAL_KEYWORDS = [
  { field: "industry_preferences", label: "Industry preferences", items: commonIndustries },
  { field: "work_style_preferences", label: "Preferred work styles", items: commonWorkStyles },
] as const;

const GOALS = [
  {
    field: "career_goals_short_term",
    label: "Short-term career goals (1 to 2 years)",
    placeholder: "e.g., Land a senior software engineering role focusing on AI.",
  },
  {
    field: "career_goals_long_term",
    label: "Long-term career goals (3 to 5 years)",
    placeholder: "e.g., Become a tech lead or start my own AI-driven company.",
  },
] as const;

/** Step 3: what they want. Only this step's first fields are required. */
export function PreferencesStep({
  values,
  errors,
  onChange,
  markFor,
  resumeLocation,
}: FieldStepProps & {
  /** Where the resume says they are: offered, never filled in (OB-REQ-021). */
  resumeLocation: string | null;
}) {
  const offerLocation =
    resumeLocation &&
    !values.preferred_locations.some((name) => name.toLowerCase() === resumeLocation.toLowerCase());

  return (
    <CardContent className="flex flex-col gap-4 !p-0">
      <div>
        <FieldLabel htmlFor="preferred_locations" mark={markFor("preferred_locations")}>
          Preferred locations*
          <InfoTooltip content={<p>Make sure to select cities for better job matches.</p>} />
        </FieldLabel>
        <div className="mt-2">
          <LocationSearchSelect
            id="preferred_locations"
            name="preferred_locations"
            initialLocations={values.preferred_locations}
            onChange={(_, next) => onChange({ preferred_locations: next as string[] })}
            placeholder="Select preferred locations"
            isSingleSelect={false}
            className={cn(errors.preferred_locations && "border-destructive")}
          />
        </div>
        {offerLocation && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => onChange({ preferred_locations: [...values.preferred_locations, resumeLocation] })}
          >
            <Plus className="h-4 w-4" />
            Add {resumeLocation}
          </Button>
        )}
        <FieldError message={errors.preferred_locations} />
      </div>

      <div>
        <FieldLabel htmlFor="job_type">What type of job are you looking for?*</FieldLabel>
        <MultiKeywordSelect
          name="job_type"
          placeholder="e.g., Fulltime, Intern"
          initialKeywords={values.job_type}
          onChange={(_, next) => onChange({ job_type: next as string[] })}
          className={cn("mt-2", errors.job_type && "border-destructive")}
          availableItems={["Fulltime", "Intern", "Contract"]}
        />
        <FieldError message={errors.job_type} />
      </div>

      <div>
        <FieldLabel htmlFor="salary_currency">Salary currency*</FieldLabel>
        <CurrencySelect
          id="salary_currency"
          value={values.salary_currency}
          onChange={(code) => onChange({ salary_currency: code })}
          aria-invalid={!!errors.salary_currency}
          className="mt-2"
        />
        <FieldError message={errors.salary_currency} />
      </div>

      <div>
        <FieldLabel htmlFor="salary_period">Salary period*</FieldLabel>
        <Select
          value={values.salary_period}
          onValueChange={(period) => {
            if (isSalaryPeriod(period)) onChange({ salary_period: period });
          }}
        >
          <SelectTrigger id="salary_period" className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SALARY_PERIODS.map((period) => (
              <SelectItem key={period} value={period}>
                {SALARY_PERIOD_LABELS[period]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter it the way you think of it. We save it as a yearly amount
          {values.salary_period === "hour" && `, assuming ${HOURS_PER_WEEK} hours a week`}.
        </p>
      </div>

      {(["min_salary", "max_salary"] as const).map((field) => (
        <SalaryInput
          key={field}
          field={field}
          label={field === "min_salary" ? "Minimum salary*" : "Maximum salary"}
          placeholder={SALARY_PLACEHOLDERS[values.salary_period][field === "min_salary" ? "min" : "max"]}
          amount={values[field]}
          currency={values.salary_currency}
          period={values.salary_period}
          onAmountChange={(amount) => onChange({ [field]: amount })}
          onPerMonth={() => onChange({ salary_period: "month" })}
          error={errors[field]}
        />
      ))}

      <Accordion type="single" collapsible>
        <AccordionItem value="more" className="rounded-xl border px-4 last:border-b">
          <AccordionTrigger>More about you (optional)</AccordionTrigger>
          <AccordionContent className="flex flex-col gap-4 px-0.5">
            <div className="flex items-center gap-2">
              <Checkbox
                id="visa_sponsorship_required"
                checked={values.visa_sponsorship_required}
                onCheckedChange={(checked) => onChange({ visa_sponsorship_required: checked === true })}
              />
              <Label htmlFor="visa_sponsorship_required">I need visa sponsorship</Label>
            </div>

            {OPTIONAL_KEYWORDS.map(({ field, label, items }) => (
              <div key={field}>
                <FieldLabel htmlFor={field}>{label}</FieldLabel>
                <div className="mt-2">
                  <MultiKeywordSelectInput
                    name={field}
                    label={label}
                    placeholder="Type or select from dropdown"
                    initialKeywords={values[field]}
                    onChange={(_, next) => onChange({ [field]: next })}
                    availableItems={items}
                  />
                </div>
              </div>
            ))}

            <div>
              <FieldLabel htmlFor="company_size_preference">Preferred company size</FieldLabel>
              <Select
                value={values.company_size_preference}
                onValueChange={(size) => onChange({ company_size_preference: size })}
              >
                <SelectTrigger id="company_size_preference" className="mt-2">
                  <SelectValue placeholder="Select company size" />
                </SelectTrigger>
                <SelectContent>
                  {COMPANY_SIZES.map((size) => (
                    <SelectItem key={size} value={size}>
                      {size === "Any" ? "Any size" : size.replace(")", " employees)")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {GOALS.map(({ field, label, placeholder }) => (
              <div key={field}>
                <FieldLabel htmlFor={field}>{label}</FieldLabel>
                <Textarea
                  id={field}
                  placeholder={placeholder}
                  value={values[field]}
                  onChange={(e) => onChange({ [field]: e.target.value })}
                  className="mt-2"
                />
              </div>
            ))}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </CardContent>
  );
}
