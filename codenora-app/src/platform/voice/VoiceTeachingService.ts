/**
 * SMART ZERO Platform — Voice-Enabled Teaching Foundation
 * Feature: Hands-Free Voice Commands & Intent Resolution
 * 
 * Provides:
 * 1. Speech Recognition integration (Web Speech API)
 * 2. Intent detection for teaching actions (tool selection, page navigation, diagram explanation, recording)
 * 3. Permission checks and destructive action safety gates
 * 4. Visual listening status feedback
 */

export type VoiceTeachingIntent =
  | { type: "SELECT_TOOL"; tool: "selection" | "rectangle" | "diamond" | "ellipse" | "arrow" | "line" | "freedraw" | "text" | "eraser" }
  | { type: "ADD_PAGE" }
  | { type: "NEXT_PAGE" }
  | { type: "PREV_PAGE" }
  | { type: "EXPLAIN_DIAGRAM" }
  | { type: "START_RECORDING" }
  | { type: "STOP_RECORDING" }
  | { type: "AUTO_ALIGN" }
  | { type: "CLEAR_CANVAS"; requiresConfirmation: true }
  | { type: "UNKNOWN"; rawText: string };

export interface VoiceTeachingCallbacks {
  onListeningChange?: (isListening: boolean) => void;
  onTranscript?: (transcript: string, isFinal: boolean) => void;
  onIntentResolved?: (intent: VoiceTeachingIntent) => void;
  onConfirmationRequired?: (actionName: string, onConfirm: () => void) => void;
  onError?: (message: string) => void;
}

export class VoiceTeachingService {
  private recognition: any = null;
  private isListeningState: boolean = false;
  private callbacks: VoiceTeachingCallbacks;
  private ownerWindow: Window;

  constructor(callbacks: VoiceTeachingCallbacks = {}, win?: Window) {
    this.callbacks = callbacks;
    this.ownerWindow = win || (typeof window !== "undefined" ? window : ({} as Window));
  }

  public isSupported(): boolean {
    const win = this.ownerWindow as any;
    return Boolean(win && (win.SpeechRecognition || win.webkitSpeechRecognition));
  }

  public isListening(): boolean {
    return this.isListeningState;
  }

  public start(): boolean {
    if (!this.isSupported()) {
      this.callbacks.onError?.("Speech recognition is not supported in this browser.");
      return false;
    }

    try {
      const win = this.ownerWindow as any;
      const SpeechRecognitionConstructor = win.SpeechRecognition || win.webkitSpeechRecognition;
      this.recognition = new SpeechRecognitionConstructor();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = "en-US";

      this.recognition.onstart = () => {
        this.isListeningState = true;
        this.callbacks.onListeningChange?.(true);
      };

      this.recognition.onend = () => {
        this.isListeningState = false;
        this.callbacks.onListeningChange?.(false);
      };

      this.recognition.onerror = (event: any) => {
        this.callbacks.onError?.(event.error || "Speech recognition error");
      };

      this.recognition.onresult = (event: any) => {
        let interim = "";
        let final = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        if (interim) {
          this.callbacks.onTranscript?.(interim, false);
        }

        if (final) {
          this.callbacks.onTranscript?.(final, true);
          const intent = this.resolveIntent(final);
          this.callbacks.onIntentResolved?.(intent);
        }
      };

      this.recognition.start();
      return true;
    } catch (err: any) {
      this.callbacks.onError?.(err?.message || "Failed to start speech recognition.");
      return false;
    }
  }

  public stop(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {}
      this.recognition = null;
    }
    this.isListeningState = false;
    this.callbacks.onListeningChange?.(false);
  }

  /**
   * Resolves natural language spoken input to structured teaching intent
   */
  public resolveIntent(transcript: string): VoiceTeachingIntent {
    const text = transcript.toLowerCase().trim();

    // 1. Tool Selection
    if (text.includes("arrow tool") || text.includes("select arrow") || text.includes("draw arrow")) {
      return { type: "SELECT_TOOL", tool: "arrow" };
    }
    if (text.includes("rectangle tool") || text.includes("select rectangle") || text.includes("draw box") || text.includes("square")) {
      return { type: "SELECT_TOOL", tool: "rectangle" };
    }
    if (text.includes("circle tool") || text.includes("select circle") || text.includes("ellipse")) {
      return { type: "SELECT_TOOL", tool: "ellipse" };
    }
    if (text.includes("diamond tool") || text.includes("select diamond") || text.includes("decision box")) {
      return { type: "SELECT_TOOL", tool: "diamond" };
    }
    if (text.includes("pen tool") || text.includes("freedraw") || text.includes("handwriting") || text.includes("start writing")) {
      return { type: "SELECT_TOOL", tool: "freedraw" };
    }
    if (text.includes("text tool") || text.includes("add text") || text.includes("write text")) {
      return { type: "SELECT_TOOL", tool: "text" };
    }
    if (text.includes("eraser tool") || text.includes("select eraser")) {
      return { type: "SELECT_TOOL", tool: "eraser" };
    }
    if (text.includes("selection tool") || text.includes("pointer tool") || text.includes("select mode")) {
      return { type: "SELECT_TOOL", tool: "selection" };
    }

    // 2. Whiteboard Pages Navigation
    if (text.includes("create new page") || text.includes("add page") || text.includes("new whiteboard page")) {
      return { type: "ADD_PAGE" };
    }
    if (text.includes("next page") || text.includes("go to next page") || text.includes("advance page")) {
      return { type: "NEXT_PAGE" };
    }
    if (text.includes("previous page") || text.includes("prev page") || text.includes("go back a page")) {
      return { type: "PREV_PAGE" };
    }

    // 3. Educational AI Actions
    if (text.includes("explain diagram") || text.includes("explain this") || text.includes("explain current diagram") || text.includes("what is this diagram")) {
      return { type: "EXPLAIN_DIAGRAM" };
    }
    if (text.includes("auto align") || text.includes("align entities") || text.includes("organize diagram")) {
      return { type: "AUTO_ALIGN" };
    }

    // 4. Live Classroom Controls
    if (text.includes("start recording") || text.includes("begin recording") || text.includes("record class")) {
      return { type: "START_RECORDING" };
    }
    if (text.includes("stop recording") || text.includes("end recording")) {
      return { type: "STOP_RECORDING" };
    }

    // 5. Destructive Safety Actions
    if (text.includes("clear canvas") || text.includes("delete all") || text.includes("reset board")) {
      return { type: "CLEAR_CANVAS", requiresConfirmation: true };
    }

    return { type: "UNKNOWN", rawText: transcript };
  }
}
