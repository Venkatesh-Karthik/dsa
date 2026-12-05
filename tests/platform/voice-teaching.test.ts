import { describe, it, expect, vi } from "vitest";
import { VoiceTeachingService } from "../../codenora-app/src/platform/voice/VoiceTeachingService";

describe("VoiceTeachingService — Intent Resolution & Teaching Actions", () => {
  it("resolves tool selection commands accurately", () => {
    const service = new VoiceTeachingService();
    expect(service.resolveIntent("Please select the arrow tool")).toEqual({
      type: "SELECT_TOOL",
      tool: "arrow",
    });
    expect(service.resolveIntent("Draw box on canvas")).toEqual({
      type: "SELECT_TOOL",
      tool: "rectangle",
    });
    expect(service.resolveIntent("Let's use pen tool")).toEqual({
      type: "SELECT_TOOL",
      tool: "freedraw",
    });
    expect(service.resolveIntent("Select circle tool")).toEqual({
      type: "SELECT_TOOL",
      tool: "ellipse",
    });
  });

  it("resolves whiteboard page navigation commands", () => {
    const service = new VoiceTeachingService();
    expect(service.resolveIntent("Create new page for our example")).toEqual({
      type: "ADD_PAGE",
    });
    expect(service.resolveIntent("Go to next page please")).toEqual({
      type: "NEXT_PAGE",
    });
    expect(service.resolveIntent("Go to previous page")).toEqual({
      type: "PREV_PAGE",
    });
  });

  it("resolves educational explanation and live recording actions", () => {
    const service = new VoiceTeachingService();
    expect(service.resolveIntent("Explain diagram on the board")).toEqual({
      type: "EXPLAIN_DIAGRAM",
    });
    expect(service.resolveIntent("Start recording our lesson")).toEqual({
      type: "START_RECORDING",
    });
  });

  it("flags destructive actions with requiresConfirmation", () => {
    const service = new VoiceTeachingService();
    const intent = service.resolveIntent("Clear canvas now");
    expect(intent).toEqual({
      type: "CLEAR_CANVAS",
      requiresConfirmation: true,
    });
  });

  it("handles unknown commands gracefully", () => {
    const service = new VoiceTeachingService();
    const intent = service.resolveIntent("Hello what is the weather today");
    expect(intent.type).toBe("UNKNOWN");
  });
});
