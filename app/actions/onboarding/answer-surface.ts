import { z } from "zod";

/** Where a profile update can be answered by a click. For the event only (OB-REQ-114). */
export const answerSurface = z.enum(["resumes", "agent"]).catch("resumes");
