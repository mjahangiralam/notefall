import type { Settings } from '../store'
import type { SettingsKeyframe } from '../midi/settingsKeyframes'

/**
 * Moonlit Reverie v4 is ~3:48. Cue locations are authored against that
 * musical form, then scaled to the loaded song duration so small timing
 * revisions keep the visual arc aligned with the same sections.
 */
export const MOONLIT_REFERENCE_DURATION_SEC = 228

export const MOONLIT_KEYFRAME_COUNT = 10

const cueTime = (durationSec: number, referenceSec: number): number =>
  Math.max(0, Math.min(durationSec, durationSec * (referenceSec / MOONLIT_REFERENCE_DURATION_SEC)))

const cue = (
  durationSec: number,
  referenceSec: number,
  settings: Partial<Settings>,
  curvature = 0,
): SettingsKeyframe => ({
  time: cueTime(durationSec, referenceSec),
  settings,
  curvature,
})

/**
 * One-click visual director + piano profile for Moonlit Reverie.
 *
 * The base values define the opening look and non-animatable audio profile.
 * Timeline pins then shape the visual intensity through the form:
 * intimate opening → build → main climax → release → "time stops" →
 * memory/reprise → luminous bell-note ending.
 */
export function buildMoonlitReveriePreset(songDurationSec: number): Partial<Settings> {
  const duration =
    Number.isFinite(songDurationSec) && songDurationSec > 0
      ? songDurationSec
      : MOONLIT_REFERENCE_DURATION_SEC

  const settingsKeyframes: SettingsKeyframe[] = [
    // 0:00 — intimate moonlit opening.
    cue(duration, 0, {
      noteColor: '#8ccfff',
      noteEmissive: 0.9,
      noteOpacity: 0.92,
      particleDotOpacity: 0.08,
      particleDotBrightness: 0.12,
      particleDotCount: 2,
      particleRise: 0.75,
      particleLife: 0.82,
      particleFlowStrength: 0.5,
      flashIntensity: 0.82,
      hitLineBrightness: 1.8,
      hitLineGlow: 0.5,
      bloomGlowStrength: 0.36,
      bloomStart: 0.26,
      bloomGlowSize: 0.62,
      keyboardBrightness: 0.4,
      keyGlowBrightness: 1.15,
      cameraFov: 31,
      cameraPos: [0, 0, 12.3],
      backgroundColor: '#03050b',
    }),

    // ~0:45 — development: light begins to open up.
    cue(duration, 45, {
      noteColor: '#96d6ff',
      noteEmissive: 1.0,
      particleDotOpacity: 0.11,
      particleDotBrightness: 0.15,
      particleDotCount: 3,
      particleRise: 0.85,
      flashIntensity: 0.95,
      hitLineBrightness: 2.05,
      hitLineGlow: 0.62,
      bloomGlowStrength: 0.5,
      bloomStart: 0.22,
      bloomGlowSize: 0.68,
      keyboardBrightness: 0.44,
      keyGlowBrightness: 1.4,
      cameraFov: 31.5,
      cameraPos: [0, 0, 12.1],
      backgroundColor: '#040713',
    }, -0.12),

    // ~1:30 — broader illumination before the main build.
    cue(duration, 90, {
      noteColor: '#a8e0ff',
      noteEmissive: 1.12,
      particleDotOpacity: 0.15,
      particleDotBrightness: 0.2,
      particleDotCount: 4,
      particleRise: 0.95,
      particleLife: 0.9,
      flashIntensity: 1.08,
      hitLineBrightness: 2.35,
      hitLineGlow: 0.78,
      bloomGlowStrength: 0.64,
      bloomStart: 0.18,
      bloomGlowSize: 0.75,
      keyboardBrightness: 0.48,
      keyGlowBrightness: 1.7,
      cameraFov: 32,
      cameraPos: [0, 0, 11.9],
      backgroundColor: '#050916',
    }, -0.08),

    // ~1:49 — tension immediately before the peak.
    cue(duration, 109, {
      noteColor: '#bce9ff',
      noteEmissive: 1.28,
      particleDotOpacity: 0.2,
      particleDotBrightness: 0.26,
      particleDotCount: 5,
      particleRise: 1.08,
      particleFlowStrength: 0.72,
      flashIntensity: 1.25,
      hitLineBrightness: 2.75,
      hitLineGlow: 0.95,
      bloomGlowStrength: 0.8,
      bloomStart: 0.15,
      bloomGlowSize: 0.82,
      keyboardBrightness: 0.52,
      keyGlowBrightness: 2.05,
      cameraFov: 32.8,
      cameraPos: [0, 0, 11.7],
      backgroundColor: '#060b1a',
    }, -0.18),

    // ~2:01 — main emotional climax.
    cue(duration, 121, {
      noteColor: '#dcf4ff',
      noteEmissive: 1.5,
      noteOpacity: 1,
      particleDotOpacity: 0.27,
      particleDotBrightness: 0.34,
      particleDotCount: 7,
      particleRise: 1.2,
      particleLife: 1.0,
      particleFlowStrength: 0.9,
      flashIntensity: 1.48,
      hitLineBrightness: 3.2,
      hitLineGlow: 1.2,
      bloomGlowStrength: 1.02,
      bloomStart: 0.12,
      bloomGlowSize: 0.88,
      keyboardBrightness: 0.57,
      keyGlowBrightness: 2.5,
      cameraFov: 34,
      cameraPos: [0, 0, 11.5],
      backgroundColor: '#071020',
    }, 0.08),

    // ~2:10 — release after the climax.
    cue(duration, 130, {
      noteColor: '#a7ddff',
      noteEmissive: 1.05,
      particleDotOpacity: 0.12,
      particleDotBrightness: 0.16,
      particleDotCount: 3,
      particleRise: 0.82,
      particleFlowStrength: 0.48,
      flashIntensity: 0.9,
      hitLineBrightness: 1.95,
      hitLineGlow: 0.52,
      bloomGlowStrength: 0.52,
      bloomStart: 0.22,
      bloomGlowSize: 0.7,
      keyboardBrightness: 0.42,
      keyGlowBrightness: 1.45,
      cameraFov: 31.8,
      cameraPos: [0, 0, 12.1],
      backgroundColor: '#03060f',
    }, 0.22),

    // ~2:28 — "time stops": almost all motion and light disappear.
    cue(duration, 148, {
      noteColor: '#718fb8',
      noteEmissive: 0.62,
      noteOpacity: 0.8,
      particleDotOpacity: 0,
      particleDotBrightness: 0,
      particleDotCount: 0,
      particleRise: 0.45,
      particleFlowStrength: 0.18,
      flashIntensity: 0.42,
      hitLineBrightness: 0.75,
      hitLineGlow: 0.12,
      bloomGlowStrength: 0.18,
      bloomStart: 0.34,
      bloomGlowSize: 0.5,
      keyboardBrightness: 0.29,
      keyGlowBrightness: 0.72,
      cameraFov: 30.7,
      cameraPos: [0, 0, 12.65],
      backgroundColor: '#010207',
    }, 0.26),

    // ~2:45 — memory/reprise: warmth returns carefully.
    cue(duration, 165, {
      noteColor: '#99cfff',
      noteEmissive: 0.9,
      noteOpacity: 0.94,
      particleDotOpacity: 0.065,
      particleDotBrightness: 0.1,
      particleDotCount: 2,
      particleRise: 0.65,
      particleFlowStrength: 0.36,
      flashIntensity: 0.72,
      hitLineBrightness: 1.45,
      hitLineGlow: 0.36,
      bloomGlowStrength: 0.42,
      bloomStart: 0.25,
      bloomGlowSize: 0.64,
      keyboardBrightness: 0.38,
      keyGlowBrightness: 1.22,
      cameraFov: 31.3,
      cameraPos: [0, 0, 12.25],
      backgroundColor: '#02040b',
    }, -0.08),

    // ~3:15 — dissolve toward the coda.
    cue(duration, 195, {
      noteColor: '#aedfff',
      noteEmissive: 0.98,
      particleDotOpacity: 0.045,
      particleDotBrightness: 0.09,
      particleDotCount: 1,
      particleRise: 0.55,
      flashIntensity: 0.68,
      hitLineBrightness: 1.25,
      hitLineGlow: 0.28,
      bloomGlowStrength: 0.38,
      bloomStart: 0.27,
      bloomGlowSize: 0.66,
      keyboardBrightness: 0.36,
      keyGlowBrightness: 1.1,
      cameraFov: 31,
      cameraPos: [0, 0, 12.35],
      backgroundColor: '#020309',
    }, 0.12),

    // ~3:40 to the end — high bell motif + luminous final chord/tail.
    cue(duration, 220, {
      noteColor: '#dff6ff',
      noteEmissive: 1.22,
      noteOpacity: 0.98,
      particleDotOpacity: 0.07,
      particleDotBrightness: 0.18,
      particleDotCount: 2,
      particleRise: 0.48,
      particleLife: 1.05,
      particleFlowStrength: 0.28,
      flashIntensity: 0.82,
      hitLineBrightness: 1.65,
      hitLineGlow: 0.42,
      bloomGlowStrength: 0.78,
      bloomStart: 0.14,
      bloomGlowSize: 0.86,
      keyboardBrightness: 0.42,
      keyGlowBrightness: 1.65,
      cameraFov: 31.2,
      cameraPos: [0, 0, 12.2],
      backgroundColor: '#02050d',
    }, 0.18),
  ]

  return {
    // Visual identity: elegant ice-blue moonlight, not an arcade glow.
    fallDurationSec: 3.0,
    noteColor: '#8ccfff',
    trackColors: {},
    noteEmissive: 0.9,
    noteOpacity: 0.92,
    noteCornerRadius: 0.055,
    noteWidthScale: 0.98,
    noteTexture: 'solid',

    flashEnabled: true,
    flashFollowNote: true,
    flashIntensity: 0.82,

    particlesEnabled: true,
    particleColor: '#a9e4ff',
    particleDotSize: 0.88,
    particleDotOpacity: 0.08,
    particleDotBrightness: 0.12,
    particleLife: 0.82,
    particleRise: 0.75,
    particleDotCount: 2,
    particleFlowStrength: 0.5,

    hitLineEnabled: true,
    hitLineColor: '#86ceff',
    hitLineBrightness: 1.8,
    hitLineGlow: 0.5,

    bloomEnabled: true,
    bloomGlowStrength: 0.36,
    bloomStart: 0.26,
    bloomGlowSize: 0.62,
    bloomStartSoftness: 0.42,
    backgroundColor: '#03050b',

    whiteKeyColor: '#f2f6fb',
    blackKeyColor: '#11141a',
    keyboardBrightness: 0.4,
    keyGlowEnabled: true,
    keyGlowFollowNote: true,
    keyGlowBrightness: 1.15,
    keyGlowDecay: 0.075,

    // Piano profile: warm, clear, restrained hall ambience.
    volume: 0.82,
    midiVolume: 0.94,
    midiEnabled: true,
    pedalEnabled: true,
    reverbEnabled: true,
    reverbAmount: 0.3,
    reverbDecayTime: 3.15,
    reverbPreDelaySec: 0.022,
    reverbHiCutHz: 5200,
    reverbLowCutHz: 135,
    releaseTime: 0.58,
    velocityLayerBalance: 0.82,

    settingsKeyframes,
  }
}

export function looksLikeMoonlitReveriePreset(settings: Settings): boolean {
  return (
    settings.settingsKeyframes.length === MOONLIT_KEYFRAME_COUNT &&
    settings.backgroundColor === '#03050b' &&
    settings.noteColor === '#8ccfff' &&
    settings.reverbAmount === 0.3 &&
    settings.reverbDecayTime === 3.15
  )
}
