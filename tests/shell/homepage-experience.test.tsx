/**
 * SMART ZERO — Immersive Homepage Experience Verification Suite
 *
 * Validates:
 * - Official React Bits TechText and MicroSlats rendering with JSDOM fallbacks
 * - Interactive Photosynthesis whiteboard demonstration (node selection + playback steps)
 * - Visual Notebook & Interactive Classroom asymmetric switcher
 * - Visual Intelligence domain exploration & honest local glyph backdrop
 * - Data-driven Personalized Workspace (guest vs authenticated records)
 * - Final Invitation & minimal footer controls
 */

import React, { useRef, useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";

import { HomePage } from "../../codenora-app/src/shell/HomePage";
import {
  useGlobalHeadingChoreography,
  HEADING_ARRIVE_EVENT,
  HEADING_DEPART_EVENT,
} from "../../codenora-app/src/platform/motion/headingChoreography";

import type { NotebookRecord } from "../../codenora-app/src/platform/storage/notebookStore";

const SAMPLE_NOTEBOOKS: NotebookRecord[] = [
  {
    id: "nb_1",
    title: "Physics Kinematics",
    createdAt: 1700000000000,
    updatedAt: Date.now() - 120000,
    ownerType: "user",
    ownerId: "user_1",
    activePageId: "p1",
    pages: [
      {
        id: "p1",
        lessonId: "nb_1",
        name: "Page 1",
        orderIndex: 0,
        elements: [],
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
      {
        id: "p2",
        lessonId: "nb_1",
        name: "Page 2",
        orderIndex: 1,
        elements: [],
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ],
  },
];

describe("SMART ZERO Immersive Homepage Experience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderHomePage = (
    overrides: Partial<React.ComponentProps<typeof HomePage>> = {},
  ) => {
    const props: React.ComponentProps<typeof HomePage> = {
      notebooks: [],
      onCreateNotebook: vi.fn(),
      onOpenNotebook: vi.fn(),
      onRenameNotebook: vi.fn(),
      onDeleteNotebook: vi.fn(),
      onShareNotebook: vi.fn().mockResolvedValue(null),
      onDownloadNotebook: vi.fn(),
      onEnterTeacher: vi.fn(),
      onEnterStudent: vi.fn(),
      onEnterPersonal: vi.fn(),
      onExploreClassroom: vi.fn(),
      onOpenSignIn: vi.fn(),
      onAbout: vi.fn(),
      ...overrides,
    };
    const result = render(<HomePage {...props} />);
    return { ...result, props };
  };

  it("renders scoped MicroSlats + ParticleText in Hero, ShapeGrid in Whiteboard Demo, Shuffle + WarpText in Experiences, and keeps quiet sections clean", () => {
    const { props } = renderHomePage();

    const heroSection = screen.getByTestId("home-opening-hero");
    const demoSection = screen.getByTestId("home-product-demo-section");
    const experiencesSection = screen.getByTestId("home-product-experiences");
    const workspaceSection = screen.getByTestId("home-notebook-library");

    expect(heroSection).toBeInTheDocument();
    expect(
      screen.getByText("IDEAS AREN'T MEANT TO STAY ON PAPER."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "THEY SHOULD COME ALIVE." }),
    ).toBeInTheDocument();

    // MicroSlats + ParticleText are scoped to the Hero section
    expect(
      heroSection.querySelector('[data-reactbits-component="MicroSlats"]'),
    ).toBeInTheDocument();
    expect(
      heroSection.querySelector('[data-reactbits-component="ParticleText"]'),
    ).toBeInTheDocument();
    expect(
      document.querySelectorAll('[data-reactbits-component="MicroSlats"]'),
    ).toHaveLength(1);
    expect(
      document.querySelectorAll('[data-reactbits-component="ParticleText"]'),
    ).toHaveLength(1);

    // ShapeGrid + Shuffle headline in Section 02 (Interactive Whiteboard Demo)
    expect(
      demoSection.querySelector('[data-reactbits-component="ShapeGrid"]'),
    ).toBeInTheDocument();
    expect(
      demoSection.querySelector('[data-reactbits-component="Shuffle"]'),
    ).toBeInTheDocument();
    expect(
      document.querySelectorAll('[data-reactbits-component="ShapeGrid"]'),
    ).toHaveLength(1);

    // Quiet/Supporting sections (Experiences & Workspace) omit heavy background canvases
    expect(
      experiencesSection.querySelector(
        '[data-reactbits-component="Topography"]',
      ),
    ).toBeNull();
    expect(
      workspaceSection.querySelector('[data-reactbits-component="ShapeGrid"]'),
    ).toBeNull();

    // Visual Notebook uses Shuffle; Interactive Classroom uses WarpText
    expect(
      experiencesSection.querySelectorAll(
        '[data-reactbits-component="Shuffle"]',
      ),
    ).toHaveLength(1);
    expect(
      experiencesSection.querySelector('[data-reactbits-component="WarpText"]'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("home-create-notebook-btn"));
    expect(props.onCreateNotebook).toHaveBeenCalledTimes(1);
  });

  it("supports interactive node selection and deterministic playback in Photosynthesis whiteboard demo", () => {
    renderHomePage();

    expect(screen.getByTestId("home-whiteboard-demo")).toBeInTheDocument();
    expect(screen.getByTestId("demo-inspector-title")).toHaveTextContent(
      "Light Energy",
    );

    // Click Glucose node -> updates contextual inspector
    fireEvent.click(screen.getByTestId("demo-node-glucose-output"));
    expect(screen.getByTestId("demo-inspector-title")).toHaveTextContent(
      "Glucose",
    );

    // Reset back to Step 1
    fireEvent.click(screen.getByTestId("demo-reset-btn"));
    expect(screen.getByTestId("demo-inspector-title")).toHaveTextContent(
      "Light Energy",
    );
    expect(screen.getByText("Step 1 / 5")).toBeInTheDocument();

    // Advance step via Next
    fireEvent.click(screen.getByTestId("demo-next-btn"));
    expect(screen.getByText("Step 2 / 5")).toBeInTheDocument();
    expect(screen.getByTestId("demo-inspector-title")).toHaveTextContent(
      "Water",
    );
  });

  it("switches between Visual Notebook and Interactive Classroom product experiences", () => {
    const { props } = renderHomePage();

    expect(
      screen.getByText("Your ideas, organized visually."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Understand through interaction."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("exp-select-classroom"));
    expect(screen.getByText(/Live Classroom Walkthrough/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("exp-explore-classroom-btn"));
    expect(props.onExploreClassroom).toHaveBeenCalledTimes(1);
  });

  it("renders lazy-loaded Intelligence and Final Invitation sections cleanly", async () => {
    const { props } = renderHomePage();

    await waitFor(() => {
      const intelSection = screen.getByTestId("home-intelligence-section");
      const finalSection = screen.getByTestId("home-final-invitation");
      expect(intelSection).toBeInTheDocument();
      expect(finalSection).toBeInTheDocument();
      expect(
        intelSection.querySelector('[data-reactbits-component="DitherVeil"]'),
      ).toBeInTheDocument();
      expect(
        finalSection.querySelector('[data-reactbits-component="Topography"]'),
      ).toBeInTheDocument();
      expect(
        document.querySelectorAll('[data-reactbits-component="Topography"]'),
      ).toHaveLength(1);
      expect(
        finalSection.querySelector('[data-reactbits-component="StrokeText"]'),
      ).toBeInTheDocument();
      expect(
        document.querySelectorAll('[data-reactbits-component="MicroSlats"]'),
      ).toHaveLength(1);
    });

    // Switch domain in Visual Intelligence section
    fireEvent.click(screen.getByTestId("intel-domain-physics"));
    expect(
      screen.getByText("Force Vectors & Energy Balance"),
    ).toBeInTheDocument();

    // Final CTA works
    fireEvent.click(screen.getByTestId("home-final-create-workspace-btn"));
    expect(props.onCreateNotebook).toHaveBeenCalledTimes(1);
  });

  it("shows guest sample demos without fake personal data when unauthenticated, and real notebooks when authenticated", () => {
    const { rerender, props } = renderHomePage();

    expect(screen.getByTestId("home-notebook-empty-state")).toBeInTheDocument();
    expect(
      screen.getByText("Explore Sample Demonstrations"),
    ).toBeInTheDocument();

    rerender(
      <HomePage
        {...props}
        notebooks={SAMPLE_NOTEBOOKS}
        userName="Ada Lovelace"
        userRole="personal"
      />,
    );

    expect(screen.getByTestId("home-notebook-grid")).toBeInTheDocument();
    expect(screen.getByText("Physics Kinematics")).toBeInTheDocument();
    expect(
      screen.queryByText("Explore Sample Demonstrations"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("home-notebook-open-nb_1"));
    expect(props.onOpenNotebook).toHaveBeenCalledWith("nb_1");
  });

  it("tracks arrival, departure, and dynamically mounted headings across the app shell", async () => {
    const callbacks: IntersectionObserverCallback[] = [];
    const observed = new Set<Element>();
    const originalIO = window.IntersectionObserver;

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0];
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
      }
      observe(target: Element) {
        observed.add(target);
      }
      unobserve(target: Element) {
        observed.delete(target);
      }
      disconnect() {
        observed.clear();
      }
      takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
    }

    window.IntersectionObserver = MockIntersectionObserver;

    const getRectSpy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => ({
        width: 480,
        height: 48,
        top: 120,
        left: 0,
        right: 480,
        bottom: 168,
        x: 0,
        y: 120,
        toJSON: () => ({}),
      }));

    const TestHarness: React.FC = () => {
      const ref = useRef<HTMLDivElement>(null);
      const [showModalHeading, setShowModalHeading] = useState(false);
      useGlobalHeadingChoreography(ref, { includePortals: false });
      return (
        <div ref={ref} data-testid="choreo-root">
          <h1 data-testid="hero-h1">IDEAS AREN'T MEANT TO STAY ON PAPER.</h1>
          <div data-sz-heading="true" data-testid="custom-heading">
            CUSTOM HEADING
          </div>
          <p data-testid="body-copy">Ordinary paragraph</p>
          <button
            type="button"
            data-testid="toggle-dynamic"
            onClick={() => setShowModalHeading(true)}
          >
            Open
          </button>
          {showModalHeading && <h2 data-testid="dynamic-h2">Dynamic Modal</h2>}
        </div>
      );
    };

    try {
      render(<TestHarness />);
      const heroH1 = screen.getByTestId("hero-h1");
      const customHeading = screen.getByTestId("custom-heading");
      const bodyCopy = screen.getByTestId("body-copy");

      expect(heroH1.getAttribute("data-heading-choreo")).toBe("true");
      expect(heroH1.getAttribute("data-heading-state")).toBe("outside");
      expect(customHeading.getAttribute("data-heading-choreo")).toBe("true");
      expect(bodyCopy.getAttribute("data-heading-choreo")).toBeNull();

      let arriveCount = 0;
      let departCount = 0;
      heroH1.addEventListener(HEADING_ARRIVE_EVENT, () => {
        arriveCount += 1;
      });
      heroH1.addEventListener(HEADING_DEPART_EVENT, () => {
        departCount += 1;
      });

      const ioCb = callbacks[callbacks.length - 1];
      act(() => {
        ioCb(
          [
            {
              target: heroH1,
              isIntersecting: true,
              intersectionRatio: 0.85,
              boundingClientRect: heroH1.getBoundingClientRect(),
              intersectionRect: heroH1.getBoundingClientRect(),
              rootBounds: { top: 0, height: 800 } as DOMRectReadOnly,
              time: 100,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      });

      expect(heroH1.getAttribute("data-heading-state")).toBe("arriving");
      expect(arriveCount).toBe(1);

      // Simulate scrolling past top -> departing
      act(() => {
        ioCb(
          [
            {
              target: heroH1,
              isIntersecting: false,
              intersectionRatio: 0,
              boundingClientRect: {
                ...heroH1.getBoundingClientRect(),
                top: -80,
                bottom: -32,
              } as DOMRectReadOnly,
              intersectionRect: {
                width: 0,
                height: 0,
              } as DOMRectReadOnly,
              rootBounds: { top: 0, height: 800 } as DOMRectReadOnly,
              time: 200,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      });

      expect(heroH1.getAttribute("data-heading-state")).toBe("departing");
      expect(heroH1.getAttribute("data-heading-dir")).toBe("down");
      expect(departCount).toBe(1);

      // Dynamically mounted heading should be auto-discovered
      fireEvent.click(screen.getByTestId("toggle-dynamic"));
      await waitFor(() => {
        const dynamicH2 = screen.getByTestId("dynamic-h2");
        expect(dynamicH2.getAttribute("data-heading-choreo")).toBe("true");
        expect(observed.has(dynamicH2)).toBe(true);
      });
    } finally {
      getRectSpy.mockRestore();
      window.IntersectionObserver = originalIO;
    }
  });
});
