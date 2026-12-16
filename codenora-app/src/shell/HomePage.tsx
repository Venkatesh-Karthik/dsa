/**
 * SMART ZERO Platform — Immersive Interactive Homepage Experience
 *
 * Orchestrates selective 3-tier motion across the 6 storytelling sections:
 * 01. Opening Hero (Signature: MicroSlats scoped to Hero + TechText)
 * 02. Product Emergence (Signature: Photosynthesis Whiteboard Demo + subtle ShapeGrid)
 * 03. Two Product Experiences (Quiet/Supporting: Shuffle headings + smooth page transitions)
 * 04. Visual Intelligence (Signature: Deep-navy environment, TechText, DitherVeil specimen, local glyph backdrop)
 * 05. Personalized Workspace (Quiet: Data-driven user notebooks & portals)
 * 06. Final Invitation (Signature: Topography light-mode backdrop + StrokeText + minimal footer)
 */

import React, { Suspense, useCallback, useRef, useState } from "react";

import { SZ_GLASS } from "../platform/constants/liquidGlass";

import {
  useHomepageAtmosphereSync,
  usePrefersReducedMotion,
} from "./homepage/motion/scrollMotionEngine";
import { OpeningHero } from "./homepage/sections/OpeningHero";
import { ProductEmergenceSection } from "./homepage/sections/ProductEmergenceSection";
import { ProductExperienceSection } from "./homepage/sections/ProductExperienceSection";
import { WorkspaceSection } from "./homepage/sections/WorkspaceSection";

import type {
  GuestSampleItem,
  LearningDomainSpec,
} from "./homepage/data/homepageContent";
import type { NotebookRecord } from "../platform/storage/notebookStore";

const IntelligenceSection = React.lazy(() =>
  import("./homepage/sections/IntelligenceSection").then((m) => ({
    default: m.IntelligenceSection,
  })),
);

const FinalInvitationSection = React.lazy(() =>
  import("./homepage/sections/FinalInvitationSection").then((m) => ({
    default: m.FinalInvitationSection,
  })),
);

export interface HomePageProps {
  notebooks: NotebookRecord[];
  onCreateNotebook: () => void;
  onOpenNotebook: (notebookId: string) => void;
  onRenameNotebook: (notebookId: string, newTitle: string) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onShareNotebook: (
    notebook: NotebookRecord,
  ) => Promise<string | null> | string | null;
  onDownloadNotebook: (notebook: NotebookRecord) => void;
  onEnterTeacher: () => void;
  onEnterStudent: () => void;
  onEnterPersonal?: () => void;
  onExploreClassroom?: () => void;
  onOpenSignIn?: () => void;
  onAbout?: () => void;
  userName?: string | null;
  userRole?: "teacher" | "student" | "personal" | "admin" | null;
  userToken?: string | null;
}

export const HomePage: React.FC<HomePageProps> = ({
  notebooks,
  onCreateNotebook,
  onOpenNotebook,
  onRenameNotebook,
  onDeleteNotebook,
  onShareNotebook,
  onDownloadNotebook,
  onEnterTeacher,
  onEnterStudent,
  onEnterPersonal,
  onExploreClassroom,
  onOpenSignIn,
  onAbout,
  userName,
  userRole,
  userToken,
}) => {
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const demoSectionRef = useRef<HTMLElement>(null);
  const experiencesSectionRef = useRef<HTMLElement>(null);
  const intelligenceSectionRef = useRef<HTMLElement>(null);

  const reducedMotion = usePrefersReducedMotion(scrollRootRef);
  useHomepageAtmosphereSync(scrollRootRef, intelligenceSectionRef);

  const [autoStartDemoToken, setAutoStartDemoToken] = useState<number>(0);
  const [selectedIntelDomain, setSelectedIntelDomain] = useState<
    LearningDomainSpec["id"] | undefined
  >(undefined);

  const scrollToElement = useCallback(
    (el: HTMLElement | null) => {
      if (!el || typeof el.scrollIntoView !== "function") {
        return;
      }
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [reducedMotion],
  );

  const handleExploreDemo = useCallback(() => {
    setAutoStartDemoToken((t) => t + 1);
    scrollToElement(demoSectionRef.current);
  }, [scrollToElement]);

  const handleExploreClassroom = useCallback(() => {
    if (onExploreClassroom) {
      onExploreClassroom();
      return;
    }
    if (userRole === "teacher" || userRole === "admin") {
      onEnterTeacher();
      return;
    }
    onEnterStudent();
  }, [onExploreClassroom, userRole, onEnterTeacher, onEnterStudent]);

  const handleOpenSampleDemo = useCallback(
    (sample: GuestSampleItem) => {
      if (sample.targetSection === "demo") {
        handleExploreDemo();
      } else if (sample.targetSection === "experiences") {
        scrollToElement(experiencesSectionRef.current);
      } else if (sample.targetSection === "intelligence") {
        if (sample.domainId) {
          setSelectedIntelDomain(sample.domainId);
        }
        scrollToElement(intelligenceSectionRef.current);
      }
    },
    [handleExploreDemo, scrollToElement],
  );

  return (
    <div
      ref={scrollRootRef}
      data-testid="smart-zero-homepage"
      className="sz-home-root sz-glass-scrollbar"
      style={{
        fontFamily: SZ_GLASS.fontSans,
        color: SZ_GLASS.textPrimary,
      }}
    >
      {/* 01. Opening Hero (Scoped MicroSlats + TechText) */}
      <OpeningHero
        scrollRootRef={scrollRootRef}
        onCreateNotebook={onCreateNotebook}
        onExploreDemo={handleExploreDemo}
      />

      {/* 02. The Product Emerges (Interactive Photosynthesis Whiteboard + ShapeGrid) */}
      <ProductEmergenceSection
        scrollRootRef={scrollRootRef}
        sectionDomRef={demoSectionRef}
        onCreateNotebook={onCreateNotebook}
        autoStartToken={autoStartDemoToken}
      />

      {/* 03. Two Product Experiences (Quiet/Supporting: Shuffle headings + smooth preview transitions) */}
      <ProductExperienceSection
        scrollRootRef={scrollRootRef}
        sectionDomRef={experiencesSectionRef}
        onCreateNotebook={onCreateNotebook}
        onExploreClassroom={handleExploreClassroom}
      />

      {/* 04. Visual Intelligence Section (Lazy Loaded dark chapter + DitherVeil + Glyph backdrop) */}
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            style={{
              minHeight: "420px",
              background: "#070d1f",
            }}
          />
        }
      >
        <IntelligenceSection
          scrollRootRef={scrollRootRef}
          sectionDomRef={intelligenceSectionRef}
          selectedDomainId={selectedIntelDomain}
        />
      </Suspense>

      {/* 05. Personalized Workspace (Quiet Pure Liquid Glass Library & Portals) */}
      <WorkspaceSection
        scrollRootRef={scrollRootRef}
        notebooks={notebooks}
        onCreateNotebook={onCreateNotebook}
        onOpenNotebook={onOpenNotebook}
        onRenameNotebook={onRenameNotebook}
        onDeleteNotebook={onDeleteNotebook}
        onShareNotebook={onShareNotebook}
        onDownloadNotebook={onDownloadNotebook}
        onEnterTeacher={onEnterTeacher}
        onEnterStudent={onEnterStudent}
        onEnterPersonal={onEnterPersonal}
        onOpenSignIn={onOpenSignIn}
        onOpenSampleDemo={handleOpenSampleDemo}
        userName={userName}
        userRole={userRole}
        userToken={userToken}
      />

      {/* 06. Final Invitation & Minimal Footer (Scoped Topography + StrokeText) */}
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            style={{
              minHeight: "320px",
              background: "#f4f8ff",
            }}
          />
        }
      >
        <FinalInvitationSection
          scrollRootRef={scrollRootRef}
          onCreateNotebook={onCreateNotebook}
          onEnterTeacher={onEnterTeacher}
          onEnterStudent={onEnterStudent}
          onAbout={onAbout}
        />
      </Suspense>
    </div>
  );
};
