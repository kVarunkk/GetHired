"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { COMMON_COUNTRY_COUNT, DIAL_CODES, findCountry, type DialCode } from "@/helpers/phone/dial-codes";
import { parsePhone, PHONE_ERROR, phoneSchema, stripPhoneFormatting } from "@/helpers/phone/phone-schema";
import { cn } from "@/utils/utils";

const NO_COUNTRY = "Pick the number's country, or it won't be saved.";

export type PhoneParts = { country: string | null; number: string };

/** Why this number won't be saved. A country with no number is just no number. */
export function phoneProblem({ country, number }: PhoneParts): string | null {
  if (!number.trim()) return null;
  const entry = country ? findCountry(country) : undefined;
  if (!entry) return NO_COUNTRY;
  return phoneSchema.safeParse(`+${entry.dial}${number}`).success ? null : PHONE_ERROR;
}

/**
 * A phone number as a country picker beside a number field (OB-REQ-063). The
 * picker's value is the country, since several share a dial code. Nothing is
 * preselected. A number typed or pasted with its `+` code fills in both.
 */
export default function PhoneInput({
  country,
  number,
  onChange,
  id = "phone",
  disabled,
  error,
}: PhoneParts & {
  onChange: (parts: PhoneParts) => void;
  id?: string;
  disabled?: boolean;
  /** Shown instead of the component's own message. */
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  // A half-typed number isn't wrong until the field is left.
  const [left, setLeft] = useState(false);
  const selected = country ? findCountry(country) : undefined;

  const problem = phoneProblem({ country, number });
  const message = error ?? (problem && (left || problem === NO_COUNTRY) ? problem : null);

  const type = (value: string) => {
    if (value.trim().startsWith("+")) {
      const parsed = parsePhone(value);
      if (parsed.country) {
        // Keeps a picked country that has the same dial code.
        const same = selected && stripPhoneFormatting(value).startsWith(`+${selected.dial}`);
        onChange(
          same
            ? { country, number: stripPhoneFormatting(value).slice(selected.dial.length + 1) }
            : { country: parsed.country, number: parsed.number },
        );
        return;
      }
    }
    onChange({ country, number: value });
  };

  const item = (entry: DialCode) => (
    <CommandItem
      key={entry.country}
      value={`${entry.name} +${entry.dial} ${entry.country}`}
      onSelect={() => {
        onChange({ country: entry.country, number });
        setOpen(false);
      }}
      className="cursor-pointer"
    >
      <Check className={cn("h-4 w-4", country === entry.country ? "opacity-100" : "opacity-0")} />
      <span className="truncate">{entry.name}</span>
      <span className="ml-auto text-muted-foreground">+{entry.dial}</span>
    </CommandItem>
  );

  return (
    <div>
      <div className="flex gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-label="Phone country"
              disabled={disabled}
              className="w-32 shrink-0 justify-between font-normal"
            >
              <span className={cn("truncate", !selected && "text-muted-foreground")}>
                {selected ? `${selected.country} +${selected.dial}` : "Country"}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0" align="start">
            <Command>
              <CommandInput placeholder="Search country or code..." />
              <CommandList>
                <CommandEmpty>No country found.</CommandEmpty>
                <CommandGroup heading="Common">{DIAL_CODES.slice(0, COMMON_COUNTRY_COUNT).map(item)}</CommandGroup>
                <CommandGroup heading="All countries">{DIAL_CODES.slice(COMMON_COUNTRY_COUNT).map(item)}</CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        <Input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="Phone number"
          value={number}
          disabled={disabled}
          onChange={(event) => type(event.target.value)}
          onFocus={() => setLeft(false)}
          onBlur={() => setLeft(true)}
          aria-invalid={!!message}
          aria-describedby={message ? `${id}-error` : undefined}
        />
      </div>
      {message && (
        <p id={`${id}-error`} className="mt-1 text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}
