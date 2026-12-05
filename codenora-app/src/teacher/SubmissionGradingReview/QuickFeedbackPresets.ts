/**
 * SMART ZERO Platform — Quick Feedback Presets & Stamps (Feature F-24)
 */

import { FEEDBACK_PRESETS } from "../../components/whiteboard/educationalLayers";
import type { FeedbackType } from "../../components/whiteboard/types";

export { FEEDBACK_PRESETS };

export interface FeedbackStampConfig {
  type: "correct" | "recheck" | "star" | "hint";
  label: string;
  icon: string;
  feedbackType: FeedbackType;
  defaultText: string;
}

export const QUICK_FEEDBACK_STAMPS: FeedbackStampConfig[] = [
  {
    type: "correct",
    label: "Correct",
    icon: "check",
    feedbackType: "praise",
    defaultText: "Correct Solution",
  },
  {
    type: "recheck",
    label: "Recheck Logic",
    icon: "cross",
    feedbackType: "correction",
    defaultText: "Recheck this step / formula",
  },
  {
    type: "star",
    label: "Exemplary",
    icon: "star",
    feedbackType: "praise",
    defaultText: "Exemplary technique!",
  },
  {
    type: "hint",
    label: "Guidance Note",
    icon: "info",
    feedbackType: "guidance",
    defaultText: "Check edge cases & units",
  },
];

export const QUICK_COMMENT_SNIPPETS: string[] = [
  "Outstanding work! Clean, organized, and accurately solved.",
  "Strong conceptual understanding shown; verify your final calculation units.",
  "Please review the logic highlighted on your canvas.",
  "Good progress! Consider optimizing time complexity for full credit.",
  "Great attempt. Re-read the problem prompt and ensure all steps are addressed.",
];
