/**
 * Smart Zero Voice ORB Component Entry Point
 */

import { SmartZeroOrb, CognoraOrb } from "./SmartZeroOrb/SmartZeroOrb";

import type {
  SmartZeroOrbProps,
  CognoraOrbProps,
  OrbBaseState,
} from "./SmartZeroOrb/SmartZeroOrbState";

export type VoiceOrbState = OrbBaseState;

export type SmartZeroVoiceOrbProps = SmartZeroOrbProps;
export type CognoraVoiceOrbProps = CognoraOrbProps;

export const SmartZeroVoiceOrb = SmartZeroOrb;
export const CognoraVoiceOrb = CognoraOrb;
export default SmartZeroOrb;
