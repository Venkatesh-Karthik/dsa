/**
 * SMART ZERO — Architecture Contract Versions & Compatibility Checks
 *
 * Explicit semantic versioning for every cross-boundary contract in the
 * hybrid server-driven, blueprint-based, deterministic execution architecture.
 */

export const CONTRACT_VERSIONS = {
  TEACHING_SPEC: "1.0.0",
  CAPABILITY_MANIFEST: "1.0.0",
  MASTER_BLUEPRINT: "1.0.0",
  TRANSFORMATION_CONTRACT: "1.0.0",
  VISUAL_DSL: "1.0.0",
  SEMANTIC_STATE: "1.0.0",
  LAYOUT_CONTRACT: "1.0.0",
  PERSISTENCE_SESSION: 2,
  PROGRESSIVE_SESSION: 2,
} as const;

export const SUPPORTED_MAJOR_VERSIONS = {
  TEACHING_SPEC: [1],
  CAPABILITY_MANIFEST: [1],
  MASTER_BLUEPRINT: [1],
  TRANSFORMATION_CONTRACT: [1],
  VISUAL_DSL: [1],
  SEMANTIC_STATE: [1],
  LAYOUT_CONTRACT: [1],
  PERSISTENCE_SESSION: [1, 2],
  PROGRESSIVE_SESSION: [1, 2],
} as const;

export interface VersionCompatibilityResult {
  compatible: boolean;
  needsMigration: boolean;
  reason?: string;
  expectedVersion: string | number;
  receivedVersion: string | number | undefined;
}

export function parseMajorVersion(version: string | number | undefined): number | null {
  if (typeof version === "number" && Number.isFinite(version)) {
    return Math.floor(version);
  }
  if (typeof version === "string") {
    const match = version.trim().match(/^(\d+)(?:\.\d+)*$/);
    if (match) {
      return parseInt(match[1], 10);
    }
  }
  return null;
}

export function checkContractCompatibility(
  contractName: keyof typeof CONTRACT_VERSIONS,
  receivedVersion: string | number | undefined,
): VersionCompatibilityResult {
  const expected = CONTRACT_VERSIONS[contractName];
  const supported = SUPPORTED_MAJOR_VERSIONS[contractName] as readonly number[];

  if (receivedVersion === undefined || receivedVersion === null || receivedVersion === "") {
    return {
      compatible: false,
      needsMigration: false,
      reason: `Missing version for ${contractName} (expected ${String(expected)}).`,
      expectedVersion: expected,
      receivedVersion,
    };
  }

  const major = parseMajorVersion(receivedVersion);
  if (major === null || !supported.includes(major)) {
    return {
      compatible: false,
      needsMigration: false,
      reason: `Incompatible ${contractName} version "${String(receivedVersion)}" (supported majors: ${supported.join(", ")}).`,
      expectedVersion: expected,
      receivedVersion,
    };
  }

  const expectedMajor = parseMajorVersion(expected);
  const needsMigration = expectedMajor !== null && major < expectedMajor;

  return {
    compatible: true,
    needsMigration,
    expectedVersion: expected,
    receivedVersion,
  };
}
