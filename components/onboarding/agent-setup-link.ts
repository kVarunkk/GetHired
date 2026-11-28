import { agentPromptHref, ONBOARDING_PROMPT, savePendingPrompt } from "@/helpers/agent/prompt-draft";

/** The way into setup with the agent: /agent with the setup message ready to send. */
export const AGENT_SETUP_HREF = agentPromptHref(ONBOARDING_PROMPT);

/** Call on click, so the message survives a detour through login. */
export const saveSetupPrompt = () => savePendingPrompt(ONBOARDING_PROMPT);
