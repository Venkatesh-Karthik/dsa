import { EventEmitter } from "events";

export type ClassroomMode = "lecture" | "collaborative" | "independent" | "review";

export interface UserProfile {
  id: string;
  email?: string;
  name: string;
  role: "teacher" | "student" | "admin";
  isGuest: boolean;
  createdAt: number;
}

export interface AuthTokens {
  token: string;
  user: UserProfile;
  expiresAt: number;
}

export interface SessionPermissions {
  canDraw: boolean;
  canViewOthers: boolean;
  toolWhitelist?: string[];
  isLocked: boolean;
}

export interface WhiteboardElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor?: string;
  backgroundColor?: string;
  locked?: boolean;
  lockedTemplate?: boolean;
  customData?: Record<string, any>;
  feedbackElement?: boolean;
  authorId?: string;
  [key: string]: any;
}

export interface Submission {
  id: string;
  sessionId: string;
  activityId: string;
  studentId: string;
  studentName: string;
  sceneData: string; // JSON elements
  elements: readonly WhiteboardElement[];
  previewUrl?: string;
  status: "submitted" | "graded";
  reflectionText?: string;
  score?: number;
  feedback?: {
    comment?: string;
    rubricScores?: Record<string, number>;
    annotationSceneData?: string;
    feedbackElements?: readonly WhiteboardElement[];
  };
  submittedAt: number;
  gradedAt?: number;
}

export interface StudentParticipant {
  studentId: string;
  name: string;
  status: "ONLINE" | "IDLE" | "DISCONNECTED";
  joinedAt: number;
  lastHeartbeat: number;
  elementCount: number;
  confusionFlag: boolean;
  helpRequested: boolean;
  submissionStatus: "none" | "submitted" | "graded";
}

export interface SessionInfo {
  id: string;
  code: string; // format: XXX-XXX
  teacherId: string;
  lessonId: string;
  title: string;
  mode: ClassroomMode;
  isPaused: boolean;
  whiteboardSceneId: string;
  activeActivityId?: string;
  toolWhitelist?: string[];
  templateElements: readonly WhiteboardElement[];
  status: "ACTIVE" | "PAUSED" | "CLOSED";
  viewport?: { x: number; y: number; zoom: number };
  createdAt: number;
  endedAt?: number;
}

export interface LessonData {
  id: string;
  title: string;
  subject?: string;
  templateElements: WhiteboardElement[];
  steps?: Array<{ id: string; title: string; prompt: string }>;
  solutionRubric?: Record<string, any>;
}

// Collision-resistant character set excluding ambiguous characters: 0, O, 1, I, L
const CODE_CHARSET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateSessionCode(): string {
  let part1 = "";
  let part2 = "";
  for (let i = 0; i < 3; i++) {
    part1 += CODE_CHARSET.charAt(Math.floor(Math.random() * CODE_CHARSET.length));
    part2 += CODE_CHARSET.charAt(Math.floor(Math.random() * CODE_CHARSET.length));
  }
  return `${part1}-${part2}`;
}

export function normalizeSessionCode(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (cleaned.length === 6) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function validateSessionCode(code: string): boolean {
  if (!code) return false;
  const normalized = normalizeSessionCode(code);
  const regex = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3}$/;
  return regex.test(normalized);
}

/**
 * In-memory coordination bus simulating the local WebSocket and event broker
 */
export class LocalClassroomBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(0);
  }

  emitRoom(roomCode: string, event: string, ...args: any[]): boolean {
    return this.emit(`${roomCode}:${event}`, ...args);
  }

  onRoom(roomCode: string, event: string, listener: (...args: any[]) => void): this {
    return this.on(`${roomCode}:${event}`, listener);
  }

  offRoom(roomCode: string, event: string, listener: (...args: any[]) => void): this {
    return this.off(`${roomCode}:${event}`, listener);
  }
}

/**
 * Shared in-memory data store for the test environment
 */
export class InMemoryPlatformState {
  users = new Map<string, UserProfile>();
  tokens = new Map<string, UserProfile>();
  sessions = new Map<string, SessionInfo>(); // key: code
  sessionsById = new Map<string, SessionInfo>(); // key: id
  lessons = new Map<string, LessonData>();
  participants = new Map<string, Map<string, StudentParticipant>>(); // key: sessionCode -> (studentId -> participant)
  studentWorkspaces = new Map<string, Map<string, WhiteboardElement[]>>(); // sessionCode -> (studentId -> elements)
  sharedCanvas = new Map<string, WhiteboardElement[]>(); // sessionCode -> elements
  submissions = new Map<string, Map<string, Submission>>(); // sessionCode -> (studentId -> Submission)
  bus = new LocalClassroomBus();

  reset() {
    this.users.clear();
    this.tokens.clear();
    this.sessions.clear();
    this.sessionsById.clear();
    this.lessons.clear();
    this.participants.clear();
    this.studentWorkspaces.clear();
    this.sharedCanvas.clear();
    this.submissions.clear();
    this.bus.removeAllListeners();
  }
}

/**
 * Simulated Teacher Client for Teacher Studio
 */
export class TeacherTestClient {
  public readonly id: string;
  public readonly name: string;
  public readonly email: string;
  public readonly token: string;
  public readonly role = "teacher" as const;

  private state: InMemoryPlatformState;
  private activeSessionCode: string | null = null;

  constructor(profile: UserProfile, token: string, state: InMemoryPlatformState) {
    this.id = profile.id;
    this.name = profile.name;
    this.email = profile.email || `${profile.name.toLowerCase().replace(/\s+/g, ".")}@school.edu`;
    this.token = token;
    this.state = state;
  }

  createLesson(lessonData: {
    title: string;
    subject?: string;
    templateElements?: WhiteboardElement[];
    steps?: Array<{ id: string; title: string; prompt: string }>;
    solutionRubric?: Record<string, any>;
  }): LessonData {
    if (!lessonData.title || lessonData.title.trim() === "") {
      throw new Error("Lesson title is required");
    }
    const lesson: LessonData = {
      id: `lesson_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: lessonData.title,
      subject: lessonData.subject || "General",
      templateElements: (lessonData.templateElements || []).map((el) => ({
        ...el,
        locked: true,
        lockedTemplate: true,
      })),
      steps: lessonData.steps || [],
      solutionRubric: lessonData.solutionRubric || {},
    };
    this.state.lessons.set(lesson.id, lesson);
    return lesson;
  }

  launchSession(
    lessonId: string,
    options?: {
      mode?: ClassroomMode;
      toolWhitelist?: string[];
      customCode?: string;
    },
  ): SessionInfo {
    const lesson = this.state.lessons.get(lessonId);
    if (!lesson) {
      throw new Error(`Lesson ${lessonId} not found`);
    }

    let code = options?.customCode;
    if (code) {
      code = normalizeSessionCode(code);
      if (!validateSessionCode(code)) {
        throw new Error(`Invalid custom code format: ${code}`);
      }
    } else {
      code = generateSessionCode();
    }

    const session: SessionInfo = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      code,
      teacherId: this.id,
      lessonId: lesson.id,
      title: lesson.title,
      mode: options?.mode || "independent",
      isPaused: false,
      whiteboardSceneId: `scene_${code}`,
      toolWhitelist: options?.toolWhitelist || ["pen", "rectangle", "ellipse", "arrow", "text", "line"],
      templateElements: lesson.templateElements,
      status: "ACTIVE",
      createdAt: Date.now(),
    };

    this.state.sessions.set(code, session);
    this.state.sessionsById.set(session.id, session);
    this.state.participants.set(code, new Map());
    this.state.studentWorkspaces.set(code, new Map());
    this.state.sharedCanvas.set(code, [...lesson.templateElements]);
    this.state.submissions.set(code, new Map());
    this.activeSessionCode = code;

    return session;
  }

  setMode(mode: ClassroomMode): SessionInfo {
    if (!this.activeSessionCode) throw new Error("No active session");
    const session = this.state.sessions.get(this.activeSessionCode);
    if (!session) throw new Error("Session not found");

    session.mode = mode;
    this.state.bus.emitRoom(this.activeSessionCode, "session:mode_change", {
      mode,
      timestamp: Date.now(),
    });
    return { ...session };
  }

  pauseSession(isPaused: boolean = true): SessionInfo {
    if (!this.activeSessionCode) throw new Error("No active session");
    const session = this.state.sessions.get(this.activeSessionCode);
    if (!session) throw new Error("Session not found");

    session.isPaused = isPaused;
    session.status = isPaused ? "PAUSED" : "ACTIVE";
    this.state.bus.emitRoom(this.activeSessionCode, "session:pause", {
      isPaused,
      timestamp: Date.now(),
    });
    return { ...session };
  }

  broadcastViewport(viewport: { x: number; y: number; zoom: number }): void {
    if (!this.activeSessionCode) throw new Error("No active session");
    const session = this.state.sessions.get(this.activeSessionCode);
    if (!session) throw new Error("Session not found");

    session.viewport = viewport;
    this.state.bus.emitRoom(this.activeSessionCode, "session:viewport_broadcast", {
      viewport,
      teacherId: this.id,
      timestamp: Date.now(),
    });
  }

  getRoster(): StudentParticipant[] {
    if (!this.activeSessionCode) return [];
    const participants = this.state.participants.get(this.activeSessionCode);
    if (!participants) return [];
    return Array.from(participants.values());
  }

  getStudentWorkspace(studentId: string): {
    elements: readonly WhiteboardElement[];
    elementCount: number;
    submissionStatus: string;
  } {
    if (!this.activeSessionCode) throw new Error("No active session");
    const workspaces = this.state.studentWorkspaces.get(this.activeSessionCode);
    const elements = workspaces?.get(studentId) || [];
    const participants = this.state.participants.get(this.activeSessionCode);
    const participant = participants?.get(studentId);

    return {
      elements,
      elementCount: elements.length,
      submissionStatus: participant?.submissionStatus || "none",
    };
  }

  getSubmissions(): Submission[] {
    if (!this.activeSessionCode) return [];
    const subs = this.state.submissions.get(this.activeSessionCode);
    if (!subs) return [];
    return Array.from(subs.values());
  }

  gradeSubmission(
    studentId: string,
    gradeData: {
      score: number;
      comment?: string;
      rubricScores?: Record<string, number>;
      feedbackElements?: WhiteboardElement[];
    },
  ): Submission {
    if (!this.activeSessionCode) throw new Error("No active session");
    const subs = this.state.submissions.get(this.activeSessionCode);
    const sub = subs?.get(studentId);
    if (!sub) {
      throw new Error(`Submission for student ${studentId} not found`);
    }

    if (gradeData.score < 0 || gradeData.score > 100) {
      throw new Error(`Score must be between 0 and 100, got ${gradeData.score}`);
    }

    const feedbackElements = (gradeData.feedbackElements || []).map((el) => ({
      ...el,
      feedbackElement: true,
      authorId: this.id,
    }));

    sub.status = "graded";
    sub.score = gradeData.score;
    sub.gradedAt = Date.now();
    sub.feedback = {
      comment: gradeData.comment || "",
      rubricScores: gradeData.rubricScores || {},
      annotationSceneData: JSON.stringify(feedbackElements),
      feedbackElements,
    };

    const participants = this.state.participants.get(this.activeSessionCode);
    const participant = participants?.get(studentId);
    if (participant) {
      participant.submissionStatus = "graded";
    }

    this.state.bus.emitRoom(this.activeSessionCode, `submission:graded:${studentId}`, sub);
    return { ...sub };
  }

  spotlightStudent(studentId: string): void {
    if (!this.activeSessionCode) throw new Error("No active session");
    const workspaces = this.state.studentWorkspaces.get(this.activeSessionCode);
    const elements = workspaces?.get(studentId) || [];

    this.state.bus.emitRoom(this.activeSessionCode, "session:spotlight", {
      studentId,
      elements,
      timestamp: Date.now(),
    });
  }

  closeSession(): SessionInfo {
    if (!this.activeSessionCode) throw new Error("No active session");
    const session = this.state.sessions.get(this.activeSessionCode);
    if (!session) throw new Error("Session not found");

    session.status = "CLOSED";
    session.endedAt = Date.now();
    this.state.bus.emitRoom(this.activeSessionCode, "session:closed", {
      code: this.activeSessionCode,
      timestamp: Date.now(),
    });
    return { ...session };
  }
}

/**
 * Simulated Student Client for Student Space
 */
export class StudentTestClient {
  public readonly id: string;
  public readonly name: string;
  public readonly token: string;
  public readonly role = "student" as const;
  public readonly isGuest: boolean;

  private state: InMemoryPlatformState;
  public activeSessionCode: string | null = null;
  public currentMode: ClassroomMode = "independent";
  public isPaused: boolean = false;
  public currentViewport: { x: number; y: number; zoom: number } | null = null;
  public submissionStatus: "none" | "submitted" | "graded" = "none";
  public gradedFeedback: Submission["feedback"] | null = null;
  public gradedScore: number | null = null;

  // Local student canvas elements (stored locally in-memory)
  private localElements: WhiteboardElement[] = [];

  constructor(profile: UserProfile, token: string, state: InMemoryPlatformState) {
    this.id = profile.id;
    this.name = profile.name;
    this.token = token;
    this.isGuest = profile.isGuest;
    this.state = state;
  }

  joinSession(rawCode: string, studentName?: string): SessionInfo {
    if (!rawCode || rawCode.trim() === "") {
      throw new Error("Session code cannot be empty");
    }

    const normalized = normalizeSessionCode(rawCode);
    if (!validateSessionCode(normalized)) {
      throw new Error(`Invalid session code format: ${rawCode}`);
    }

    const session = this.state.sessions.get(normalized);
    if (!session) {
      throw new Error(`Session with code ${normalized} not found`);
    }

    if (session.status === "CLOSED") {
      throw new Error(`Session ${normalized} has already ended`);
    }

    const name = studentName !== undefined ? studentName : this.name;
    if (!name || name.trim() === "") {
      throw new Error("Student name cannot be empty");
    }

    this.activeSessionCode = normalized;
    this.currentMode = session.mode;
    this.isPaused = session.isPaused;

    // Register participant in session
    let participants = this.state.participants.get(normalized);
    if (!participants) {
      participants = new Map();
      this.state.participants.set(normalized, participants);
    }

    const existing = participants.get(this.id);
    if (existing) {
      existing.status = "ONLINE";
      existing.lastHeartbeat = Date.now();
    } else {
      participants.set(this.id, {
        studentId: this.id,
        name,
        status: "ONLINE",
        joinedAt: Date.now(),
        lastHeartbeat: Date.now(),
        elementCount: 0,
        confusionFlag: false,
        helpRequested: false,
        submissionStatus: "none",
      });
    }

    // Initialize workspace
    let workspaces = this.state.studentWorkspaces.get(normalized);
    if (!workspaces) {
      workspaces = new Map();
      this.state.studentWorkspaces.set(normalized, workspaces);
    }

    if (!workspaces.has(this.id)) {
      // Start with cloned template elements
      this.localElements = session.templateElements.map((el) => ({ ...el }));
      workspaces.set(this.id, this.localElements);
    } else {
      this.localElements = workspaces.get(this.id)!;
    }

    // Attach event listeners
    this.setupListeners(normalized);

    return { ...session };
  }

  private setupListeners(code: string) {
    this.state.bus.onRoom(code, "session:mode_change", (data: { mode: ClassroomMode }) => {
      this.currentMode = data.mode;
    });

    this.state.bus.onRoom(code, "session:pause", (data: { isPaused: boolean }) => {
      this.isPaused = data.isPaused;
    });

    this.state.bus.onRoom(
      code,
      "session:viewport_broadcast",
      (data: { viewport: { x: number; y: number; zoom: number } }) => {
        this.currentViewport = data.viewport;
      },
    );

    this.state.bus.onRoom(
      code,
      "whiteboard:element_added",
      (data: { element: WhiteboardElement; authorId: string }) => {
        if (this.currentMode === "collaborative" && data.authorId !== this.id) {
          this.localElements.push(data.element);
        }
      },
    );

    this.state.bus.onRoom(code, `submission:graded:${this.id}`, (sub: Submission) => {
      this.submissionStatus = "graded";
      this.gradedScore = sub.score ?? null;
      this.gradedFeedback = sub.feedback ?? null;
    });
  }

  getPermissions(): SessionPermissions {
    if (!this.activeSessionCode) {
      return { canDraw: false, canViewOthers: false, isLocked: true };
    }
    const session = this.state.sessions.get(this.activeSessionCode);
    const isSessionPaused = session ? session.isPaused : this.isPaused;

    // Student drawing is blocked when session is paused, already submitted,
    // or when in lecture or review modes.
    const isLocked =
      isSessionPaused ||
      this.submissionStatus === "submitted" ||
      this.currentMode === "lecture" ||
      this.currentMode === "review";

    return {
      canDraw: !isLocked,
      canViewOthers: this.currentMode === "collaborative",
      toolWhitelist: session?.toolWhitelist,
      isLocked,
    };
  }

  drawElement(element: {
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    strokeColor?: string;
    backgroundColor?: string;
    customData?: Record<string, any>;
  }): WhiteboardElement {
    const permissions = this.getPermissions();
    if (permissions.isLocked || !permissions.canDraw) {
      throw new Error("Canvas is locked: drawing prohibited in current mode or state");
    }

    if (permissions.toolWhitelist && !permissions.toolWhitelist.includes(element.type)) {
      throw new Error(`Tool '${element.type}' is not permitted by teacher`);
    }

    // Malformed element sanitization
    if (isNaN(element.x) || isNaN(element.y) || isNaN(element.width) || isNaN(element.height)) {
      throw new Error("Invalid element coordinates: coordinates must be valid numbers");
    }

    const newElement: WhiteboardElement = {
      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: element.type,
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      strokeColor: element.strokeColor || "#000000",
      backgroundColor: element.backgroundColor || "transparent",
      customData: element.customData,
      authorId: this.id,
      locked: false,
    };

    this.localElements.push(newElement);

    // Update teacher monitor roster
    if (this.activeSessionCode) {
      const participants = this.state.participants.get(this.activeSessionCode);
      const p = participants?.get(this.id);
      if (p) {
        p.elementCount = this.localElements.length;
        p.lastHeartbeat = Date.now();
      }

      const workspaces = this.state.studentWorkspaces.get(this.activeSessionCode);
      if (workspaces) {
        workspaces.set(this.id, this.localElements);
      }

      if (this.currentMode === "collaborative") {
        const shared = this.state.sharedCanvas.get(this.activeSessionCode);
        if (shared) {
          shared.push(newElement);
        }
        this.state.bus.emitRoom(this.activeSessionCode, "whiteboard:element_added", {
          element: newElement,
          authorId: this.id,
        });
      }
    }

    return newElement;
  }

  getCanvasElements(): readonly WhiteboardElement[] {
    return [...this.localElements];
  }

  signalConfusion(): void {
    if (!this.activeSessionCode) return;
    const participants = this.state.participants.get(this.activeSessionCode);
    const p = participants?.get(this.id);
    if (p) {
      p.confusionFlag = true;
      p.lastHeartbeat = Date.now();
    }
    this.state.bus.emitRoom(this.activeSessionCode, "student:confusion", {
      studentId: this.id,
      timestamp: Date.now(),
    });
  }

  requestHelp(): void {
    if (!this.activeSessionCode) return;
    const participants = this.state.participants.get(this.activeSessionCode);
    const p = participants?.get(this.id);
    if (p) {
      p.helpRequested = true;
      p.lastHeartbeat = Date.now();
    }
    this.state.bus.emitRoom(this.activeSessionCode, "student:help_request", {
      studentId: this.id,
      timestamp: Date.now(),
    });
  }

  submitWork(options?: { reflectionText?: string }): Submission {
    if (!this.activeSessionCode) throw new Error("No active session");
    if (this.submissionStatus === "submitted") {
      throw new Error("Work has already been submitted and is locked");
    }

    const session = this.state.sessions.get(this.activeSessionCode);
    if (!session) throw new Error("Session not found");

    const nonDeletedElements = [...this.localElements];
    const submission: Submission = {
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sessionId: session.id,
      activityId: session.activeActivityId || "default_activity",
      studentId: this.id,
      studentName: this.name,
      sceneData: JSON.stringify(nonDeletedElements),
      elements: nonDeletedElements,
      status: "submitted",
      reflectionText: options?.reflectionText || "",
      submittedAt: Date.now(),
    };

    // Update student state
    this.submissionStatus = "submitted";

    // Update participant record
    const participants = this.state.participants.get(this.activeSessionCode);
    const p = participants?.get(this.id);
    if (p) {
      p.submissionStatus = "submitted";
      p.lastHeartbeat = Date.now();
    }

    // Save submission in session store
    const subs = this.state.submissions.get(this.activeSessionCode);
    if (subs) {
      subs.set(this.id, submission);
    }

    this.state.bus.emitRoom(this.activeSessionCode, "submission:created", submission);
    return submission;
  }

  getGradedFeedback(): {
    score: number | null;
    feedback: Submission["feedback"] | null;
    visualAnnotations: readonly WhiteboardElement[];
  } {
    return {
      score: this.gradedScore,
      feedback: this.gradedFeedback,
      visualAnnotations: this.gradedFeedback?.feedbackElements || [],
    };
  }

  disconnect(): void {
    if (!this.activeSessionCode) return;
    const participants = this.state.participants.get(this.activeSessionCode);
    const p = participants?.get(this.id);
    if (p) {
      p.status = "DISCONNECTED";
      p.lastHeartbeat = Date.now();
    }
    this.state.bus.emitRoom(this.activeSessionCode, "roster:participant_left", {
      studentId: this.id,
      timestamp: Date.now(),
    });
  }

  reconnect(token?: string): void {
    if (!this.activeSessionCode) return;
    const session = this.state.sessions.get(this.activeSessionCode);
    if (!session) throw new Error("Session no longer exists");

    const participants = this.state.participants.get(this.activeSessionCode);
    const p = participants?.get(this.id);
    if (p) {
      p.status = "ONLINE";
      p.lastHeartbeat = Date.now();
    }

    // Restore workspace
    const workspaces = this.state.studentWorkspaces.get(this.activeSessionCode);
    if (workspaces && workspaces.has(this.id)) {
      this.localElements = workspaces.get(this.id)!;
    }

    this.state.bus.emitRoom(this.activeSessionCode, "roster:participant_joined", {
      studentId: this.id,
      name: this.name,
      status: "ONLINE",
      timestamp: Date.now(),
    });
  }
}

/**
 * DualExperienceHarness orchestrator
 */
export class DualExperienceHarness {
  public state: InMemoryPlatformState;

  constructor() {
    this.state = new InMemoryPlatformState();
  }

  static async create(): Promise<DualExperienceHarness> {
    return new DualExperienceHarness();
  }

  reset(): void {
    this.state.reset();
  }

  async createTeacher(profile?: Partial<UserProfile>): Promise<TeacherTestClient> {
    const teacherProfile: UserProfile = {
      id: profile?.id || `teacher_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: profile?.name || "Prof. Ada Lovelace",
      email: profile?.email || "ada@codenora.edu",
      role: "teacher",
      isGuest: false,
      createdAt: Date.now(),
    };
    const token = `tok_teacher_${teacherProfile.id}`;
    this.state.users.set(teacherProfile.id, teacherProfile);
    this.state.tokens.set(token, teacherProfile);
    return new TeacherTestClient(teacherProfile, token, this.state);
  }

  async createStudent(profile?: Partial<UserProfile>): Promise<StudentTestClient> {
    const studentProfile: UserProfile = {
      id: profile?.id || `student_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: profile?.name || "Student Grace",
      email: profile?.email,
      role: "student",
      isGuest: profile?.isGuest ?? true,
      createdAt: Date.now(),
    };
    const token = `tok_student_${studentProfile.id}`;
    this.state.users.set(studentProfile.id, studentProfile);
    this.state.tokens.set(token, studentProfile);
    return new StudentTestClient(studentProfile, token, this.state);
  }

  async createMultipleStudents(count: number, prefix: string = "Student"): Promise<StudentTestClient[]> {
    const students: StudentTestClient[] = [];
    for (let i = 1; i <= count; i++) {
      const student = await this.createStudent({
        id: `student_batch_${i}_${Date.now()}`,
        name: `${prefix} ${i}`,
        isGuest: true,
      });
      students.push(student);
    }
    return students;
  }
}
