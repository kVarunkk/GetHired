"use client";

import {
  PROFILE_UPDATE_LABELS,
  type ProfileChange,
  type ProfileUpdateField,
} from "@/helpers/user/profile-updates";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";

/** A change in words: what it adds, or old → new. */
export function describeChange(change: ProfileChange) {
  if (change.field === "top_skills") return `Add ${change.added.join(", ")}`;
  return change.from === null ? `Add ${change.to}` : `${change.from} → ${change.to}`;
}

/** One checkbox per change, shared by the dialog, the agent's card and /get-started. */
export default function ProfileUpdateList({
  changes,
  selected,
  onToggle,
  disabled = false,
  idPrefix = "profile-update",
}: {
  changes: ProfileChange[];
  selected: readonly ProfileUpdateField[];
  onToggle: (field: ProfileUpdateField, checked: boolean) => void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {changes.map((change) => {
        const id = `${idPrefix}-${change.field}`;
        return (
          <li key={change.field} className="flex items-start gap-3">
            <Checkbox
              id={id}
              className="mt-0.5"
              checked={selected.includes(change.field)}
              disabled={disabled}
              onCheckedChange={(checked) => onToggle(change.field, checked === true)}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <Label htmlFor={id}>{PROFILE_UPDATE_LABELS[change.field]}</Label>
              <p className="break-words text-sm text-muted-foreground">{describeChange(change)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
