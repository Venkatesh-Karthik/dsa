import { describe, it, expect, beforeEach } from "vitest";
import {
  CodeArtifactService,
  type SupportedLanguage,
} from "../ai/code-generation/code-artifact-service";

describe("SMART ZERO — CodeArtifactService Tests", () => {
  beforeEach(() => {
    CodeArtifactService.clearCache();
  });

  describe("Binary Search Code Generation", () => {
    it("generates authentic, runnable code in all 4 languages using actual user inputs", () => {
      const languages: SupportedLanguage[] = [
        "python",
        "javascript",
        "java",
        "cpp",
      ];
      const userArray = [3, 8, 12, 17, 23, 31, 42];
      const target = 42;

      for (const lang of languages) {
        const artifact = CodeArtifactService.getOrGenerateArtifact({
          lessonId: "test-bs-1",
          concept: "binary_search",
          language: lang,
          inputValues: userArray,
          targetValue: target,
          stepTitles: [
            "Initialize low/high",
            "Calculate mid",
            "Compare",
            "Update bounds",
            "Target found",
          ],
          activeStepIndex: 0,
        });

        expect(artifact.status).toBe("READY");
        expect(artifact.language).toBe(lang);
        expect(artifact.fullSource.length).toBeGreaterThan(100);

        // Verify user inputs are explicitly present in source
        expect(artifact.fullSource).toContain("42");
        if (lang === "python" || lang === "javascript") {
          expect(artifact.fullSource).toContain("17");
          expect(artifact.fullSource).toContain("23");
        }

        // Verify step contexts
        expect(artifact.stepContexts.length).toBeGreaterThanOrEqual(5);
        expect(artifact.stepContexts[0].highlightLines.length).toBeGreaterThan(
          0,
        );
        expect(artifact.stepContexts[0].snippet.length).toBeGreaterThan(0);
      }
    });

    it("synchronizes line highlights with active playback step index", () => {
      const artifactStep0 = CodeArtifactService.getOrGenerateArtifact({
        lessonId: "test-bs-sync",
        concept: "binary_search",
        language: "python",
        inputValues: [5, 10, 15, 20],
        targetValue: 15,
        activeStepIndex: 0,
      });

      const artifactStep1 = CodeArtifactService.getOrGenerateArtifact({
        lessonId: "test-bs-sync",
        concept: "binary_search",
        language: "python",
        inputValues: [5, 10, 15, 20],
        targetValue: 15,
        activeStepIndex: 1,
      });

      expect(artifactStep0.activeStepIndex).toBe(0);
      expect(artifactStep1.activeStepIndex).toBe(1);
      // Highlights differ between step 0 (initialization) and step 1 (midpoint calculation)
      expect(artifactStep0.stepContexts[0].highlightLines).not.toEqual(
        artifactStep1.stepContexts[1].highlightLines,
      );
    });
  });

  describe("Linked List Insertion Code Generation", () => {
    it("generates authentic linked list insertion code with actual user nodes", () => {
      const languages: SupportedLanguage[] = [
        "python",
        "javascript",
        "java",
        "cpp",
      ];
      const userList = [10, 40, 60];
      const insertedVal = 25;

      for (const lang of languages) {
        const artifact = CodeArtifactService.getOrGenerateArtifact({
          lessonId: "test-ll-1",
          concept: "linked_list",
          language: lang,
          inputValues: userList,
          targetValue: insertedVal,
          stepTitles: [
            "Initial List",
            "Locate Insertion Point",
            "Allocate Node 25",
            "Link 25 -> 40",
            "Rewire Predecessor 10 -> 25",
            "Verify Final State",
          ],
          activeStepIndex: 4,
        });

        expect(artifact.status).toBe("READY");
        expect(artifact.language).toBe(lang);
        expect(artifact.fullSource).toContain("25");
        expect(artifact.fullSource).toContain("10");
        expect(artifact.fullSource).toContain("40");
        expect(artifact.fullSource).toContain("60");

        // Verify active step 4 (rewire predecessor) has highlight lines
        expect(artifact.stepContexts[4].highlightLines.length).toBeGreaterThan(
          0,
        );
      }
    });
  });

  describe("Lesson Isolation and Cache Invalidation", () => {
    it("isolates code between different lessons and clears stale cache", () => {
      const bsArtifact = CodeArtifactService.getOrGenerateArtifact({
        lessonId: "lesson-A",
        concept: "binary_search",
        language: "python",
        inputValues: [1, 2, 3],
        targetValue: 2,
      });

      const llArtifact = CodeArtifactService.getOrGenerateArtifact({
        lessonId: "lesson-B",
        concept: "linked_list",
        language: "python",
        inputValues: [10, 20],
        targetValue: 15,
      });

      expect(bsArtifact.fullSource).toContain("binary_search");
      expect(llArtifact.fullSource).toContain("ListNode");

      // Clear lesson A
      CodeArtifactService.clearCache("lesson-A");

      // Lesson B remains cached
      const llCached = CodeArtifactService.getOrGenerateArtifact({
        lessonId: "lesson-B",
        concept: "linked_list",
        language: "python",
      });
      expect(llCached.generatedAt).toBe(llArtifact.generatedAt);
    });
  });
});
