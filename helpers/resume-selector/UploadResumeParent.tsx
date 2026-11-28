import { Button } from "@/components/ui/button";
import { useOnboardingOffers } from "@/components/onboarding/use-onboarding-offers";
import { RESUME_FILE_ACCEPT, resumeFileProblem } from "@/helpers/resume/config";
import { TAICredits } from "@/utils/types";
import { cn, fetcher, PROFILE_API_KEY } from "@/utils/utils";
import { AlertTriangle, FileText, UploadCloud, X } from "lucide-react";
import Link from "next/link";
import toast from "react-hot-toast";
import useSWR from "swr";

export const UploadResumeParent = ({
  file,
  onFileChange,
  onSelectExisting,
}: {
  file: File | null;
  onFileChange: (file: File | null) => void;
  onSelectExisting: (id: string | null) => void;
}) => {
  const { data } = useSWR(PROFILE_API_KEY, fetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
  const creditsState = data && data.profile ? data.profile.ai_credits : 0;
  // An onboarding upload costs nothing, whatever the balance (OB-REQ-055).
  const { freeUpload } = useOnboardingOffers();

  const handleInternalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    const problem = resumeFileProblem(selectedFile);
    if (problem) {
      toast.error(problem);
      e.target.value = "";
      return;
    }
    onSelectExisting(null);
    onFileChange(selectedFile);
  };

  return (
    <div>
      {!freeUpload && creditsState < TAICredits.AI_SEARCH_ASK_AI_RESUME ? (
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50 rounded-2xl p-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
            <AlertTriangle className="text-amber-600 w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
              AI Credits Required
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
              You have used all your AI credits for resume uploads. Please
              recharge to upload new resumes.
            </p>
          </div>
          <Button type="button" variant={"outline"} asChild>
            <Link
              href={"/dashboard/buy-credits"}
              className="w-full text-xs font-bold uppercase tracking-widest border-amber-200 dark:border-amber-800"
            >
              Recharge AI Credits
            </Link>
          </Button>
        </div>
      ) : (
        <div>
          {file ? (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-300">
              <div className="flex items-center justify-between gap-2 p-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="shrink-0 p-2 bg-background rounded-lg border">
                    <FileText className="w-5 h-5 text-brand" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      title={file?.name}
                      className="truncate text-sm font-semibold"
                    >
                      {file?.name}
                    </span>
                    <span className="text-[10px] text-muted-foreground uppercase font-medium">
                      {(file?.size / 1024 / 1024).toFixed(2)} MB • Ready
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onFileChange(null)}
                  aria-label="Remove file"
                  className="shrink-0 p-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-full transition-colors text-zinc-400 hover:text-zinc-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "relative border-2 border-dashed rounded-xl p-6 transition-all flex flex-col items-center justify-center gap-2",
                "border-zinc-800 hover:border-zinc-700",
              )}
            >
              <input
                type="file"
                accept={RESUME_FILE_ACCEPT}
                aria-label="Resume file"
                className="absolute inset-0 opacity-0 cursor-pointer"
                onChange={(e) => {
                  handleInternalFileChange(e);
                }}
              />
              <UploadCloud
                className={cn(
                  "w-8 h-8",
                  file ? "text-brand" : "text-muted-foreground",
                )}
              />
              <p className="text-sm font-medium text-muted-foreground">
                Click to upload your resume
              </p>
              <p className="text-[10px] text-zinc-500 uppercase tracking-tighter">
                PDF or Word • Max 2MB
              </p>
              {freeUpload && <p className="text-xs text-muted-foreground">This upload is free.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
