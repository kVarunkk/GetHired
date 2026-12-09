"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Label } from "./ui/label";
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "./ui/responsive-dialog";
import LocationSearchSelect from "./LocationSearchSelect";
import MultiKeywordSelectInput from "./MultiKeywordSelectInput";
import type { FeedChanges } from "@/helpers/jobs/feed-advice";
import { commonSkills, MAX_PROFILE_SKILLS } from "@/utils/utils";

export type FeedPick = { kind: "job_type" | "role"; value: string; label: string };

/**
 * Every change the user is about to make, saved together for one rebuild:
 * suggested roles and job types as ticked boxes, skills and locations with the
 * pickers onboarding uses.
 */
export default function FeedChangesDialog({
  title,
  picks,
  skills,
  locations,
  cost,
  saving,
  onSave,
  onClose,
}: {
  title: string;
  picks: FeedPick[];
  /** The profile's current list. Omitted: that field isn't offered. */
  skills?: string[];
  locations?: string[];
  cost: string;
  saving: boolean;
  onSave: (changes: FeedChanges) => void;
  onClose: () => void;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [newSkills, setNewSkills] = useState(skills);
  const [newLocations, setNewLocations] = useState(locations);

  const chosen = picks.filter((pick) => !skipped.includes(pick.value));
  const adds = (next?: string[], current?: string[]) => !!next?.some((value) => !current?.includes(value));
  const addsSkills = adds(newSkills, skills);
  const addsLocations = adds(newLocations, locations);

  return (
    <ResponsiveDialog open onOpenChange={(open) => !open && onClose()}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{title}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>{cost}</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody className="flex flex-col gap-4">
          {picks.map((pick) => (
            <div key={pick.value} className="flex items-center gap-2">
              <Checkbox
                id={`pick-${pick.value}`}
                checked={!skipped.includes(pick.value)}
                onCheckedChange={(checked) =>
                  setSkipped((all) => (checked ? all.filter((value) => value !== pick.value) : [...all, pick.value]))
                }
              />
              <Label htmlFor={`pick-${pick.value}`}>{pick.label}</Label>
            </div>
          ))}
          {newSkills && (
            <div className="flex flex-col gap-2">
              <Label>Add skills</Label>
              <MultiKeywordSelectInput
                name="top_skills"
                label="Skills"
                initialKeywords={newSkills}
                availableItems={commonSkills}
                maxItems={MAX_PROFILE_SKILLS}
                onChange={(_, next) => setNewSkills(next)}
              />
            </div>
          )}
          {newLocations && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="feed-locations">Add locations</Label>
              <LocationSearchSelect
                detailed
                id="feed-locations"
                name="preferred_locations"
                initialLocations={newLocations}
                onChange={(_, next) => setNewLocations(next)}
              />
            </div>
          )}
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="brand"
            disabled={saving || (!chosen.length && !addsSkills && !addsLocations)}
            onClick={() =>
              onSave({
                picks: chosen.map(({ kind, value }) => ({ kind, value })),
                ...(addsSkills && { skills: newSkills }),
                ...(addsLocations && { locations: newLocations }),
              })
            }
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save and rebuild
          </Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
