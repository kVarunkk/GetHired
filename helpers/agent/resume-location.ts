// The location the app read from the user's resume, for the first location
// question to start with. It comes from getOnboardingStatus's output, which
// holds only a place from the app's own list (matchResumeLocation), never
// something the model wrote.

const WRAPPED = /^<resume_location>\s*([\s\S]*?)\s*<\/resume_location>$/;

/** The resume location in the last getOnboardingStatus result among `parts`, if any. */
export function resumeLocationIn(parts: readonly unknown[]): string | null {
  for (const part of [...parts].reverse()) {
    const tool = part as { type?: string; state?: string; output?: { resumeLocation?: unknown } };
    if (tool.type !== "tool-getOnboardingStatus" || tool.state !== "output-available") continue;
    const text = tool.output?.resumeLocation;
    if (typeof text !== "string") return null;
    const place = WRAPPED.exec(text.trim())?.[1]?.trim();
    return place ? place : null;
  }
  return null;
}
