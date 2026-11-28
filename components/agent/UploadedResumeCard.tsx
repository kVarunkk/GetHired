"use client";

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import ResumePreviewDialog from "@/components/ResumePreviewDialog";
import { useResumeActions } from "@/components/resume/use-resume-actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { readResume } from "@/helpers/resume/read-resume";
import { buildResumeDocument, type ResumeDocument } from "@/helpers/resume/render/document";
import { createClient } from "@/lib/supabase/client";
import { reportClientError } from "@/lib/posthog/report-client-error";

type Loaded = { name: string | null; document: ResumeDocument | null };

/**
 * Preview and download of the resume the upload card saved. The uploaded file
 * isn't kept, so both come from the parsed resume. Nothing shows without one
 * (still loading, deleted, nothing parsed); the step above links to its page.
 */
export default function UploadedResumeCard({ resumeId }: { resumeId: string }) {
  const [resume, setResume] = useState<Loaded | null>(null);
  const { isBusy, download } = useResumeActions(resumeId);

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const { data: row, error } = await createClient()
          .from("resumes")
          .select("name, content, contact, schema_version, template, resume_path")
          .eq("id", resumeId)
          .maybeSingle();
        if (error) throw error;
        if (ignore || !row) return;
        const parsed = readResume(row);
        setResume({
          name: row.name,
          document: parsed.hasContent
            ? buildResumeDocument({
                contact: parsed.contact ?? { fullName: "", links: [] },
                content: parsed.content,
                template: parsed.template,
              })
            : null,
        });
      } catch (error) {
        reportClientError("[agent upload card] couldn't load the resume", error);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [resumeId]);

  if (!resume?.document) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{resume.name ?? "Your resume"}</span>
      <ResumePreviewDialog
        document={resume.document}
        title={resume.name ?? undefined}
        triggerLabel="Preview the resume"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" disabled={isBusy}>
            {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Download
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => download("pdf")}>Download PDF</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => download("docx")}>Download Word</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
