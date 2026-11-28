import { describe, expect, it } from "vitest";
import type { TResumeRowContent } from "@/utils/types";
import { extractSectionText } from "./extract-resume-content";

describe("extractSectionText", () => {
  it("reads every section of a type, not just the first", () => {
    const content = {
      sections: [
        { type: "experience", items: [{ heading: "Engineer", bullets: [{ text: "Shipped" }] }] },
        { type: "skills", items: [{ bullets: [{ text: "React" }] }] },
        { type: "experience", items: [{ heading: "Intern", bullets: [{ text: "Tested" }] }] },
      ],
    } as unknown as TResumeRowContent;

    const { experience, projects } = extractSectionText(["experience", "projects"], content);

    expect(experience).toBe("**Engineer** \n- Shipped\n\n**Intern** \n- Tested");
    expect(projects).toBeUndefined();
  });
});
