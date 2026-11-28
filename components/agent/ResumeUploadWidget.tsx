"use client";

import { useEffect, useId, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadResumeAction } from "@/app/actions/upload-resume-file";
import { ResumePreview } from "@/helpers/resume-selector/ResumePreview";
import { useOnboardingOffers } from "@/components/onboarding/use-onboarding-offers";
import { RESUME_FILE_ACCEPT, resumeFileProblem } from "@/helpers/resume/config";

export type ResumeUploadOutput = { resumeId: string } | { cancelled: true };

/** Upload widget shown for the agent's requestResumeUpload tool (REQ-015). */
export default function ResumeUploadWidget({
  reason,
  onComplete,
}: {
  reason?: string;
  onComplete: (output: ResumeUploadOutput) => void;
}) {
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const { freeUpload } = useOnboardingOffers();
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  // The picked file stays in the browser: this URL is only for its preview and
  // download, and is dropped when the pick changes.
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setFileUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setFileUrl(null);
    };
  }, [file]);
  const isPdf = !!file && /\.pdf$/i.test(file.name);

  const chooseFile = (selected: File | undefined) => {
    setFile(null);
    setError(null);
    if (!selected) return;
    const problem = resumeFileProblem(selected);
    if (problem) setError(problem);
    else setFile(selected);
  };

  const upload = async () => {
    if (!file || uploading) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("surface", "agent");
      const result = await uploadResumeAction(formData);
      if (result.success && result.resumeId) {
        onComplete({ resumeId: result.resumeId });
      } else {
        setError(result.error ?? "Upload failed. Please try again.");
      }
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-brand/30 bg-brandSoft p-4">
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <FileUp className="h-4 w-4" />
        Upload your resume
      </div>
      {reason && <p className="text-sm text-muted-foreground">{reason}</p>}
      {freeUpload && <p className="text-sm text-muted-foreground">This upload is free.</p>}
      <label htmlFor={inputId} className="sr-only">
        Resume file
      </label>
      <input
        id={inputId}
        type="file"
        accept={RESUME_FILE_ACCEPT}
        disabled={uploading}
        onChange={(event) => chooseFile(event.target.files?.[0])}
        className="w-full cursor-pointer rounded-lg border border-dashed border-brand/40 bg-background p-3 text-sm text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 disabled:cursor-not-allowed"
      />
      {file && (
        // Browsers can't show a Word file, so it can only be downloaded.
        <ResumePreview
          name={file.name}
          previewUrl={isPdf ? fileUrl : null}
          noPreview={!isPdf}
          downloadUrl={fileUrl}
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="brand"
          onClick={upload}
          disabled={!file || uploading}
        >
          {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
          {uploading ? "Reading your resume…" : "Upload"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={uploading}
          onClick={() => onComplete({ cancelled: true })}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
