import type { ExpressionId, GazeTarget, MotionId, PerformanceBeat, SpeechTone } from '../types/rig';

const VALID_EXPRESSIONS = new Set<ExpressionId>([
  'normal',
  'tsun',
  'blush',
  'wink',
  'surprised',
  'sleepy',
]);

const VALID_MOTIONS = new Set<MotionId>([
  'nod',
  'tilt',
  'talk',
  'breeze',
  'bounce',
  'shake',
  'shy',
  'laugh',
  'sigh',
]);

const VALID_TONES = new Set<SpeechTone>(['soft', 'normal', 'excited', 'playful']);
const VALID_GAZES = new Set<GazeTarget>(['center', 'away', 'up', 'down']);

export interface ParsedChatDirectives {
  displayText: string;
  expression?: ExpressionId;
  motion?: MotionId;
  tone?: SpeechTone;
  gaze?: GazeTarget;
  beats: PerformanceBeat[];
}

// Supports both `[expr:blush][motion:shy][tone:soft][gaze:away]` and `[act expr=blush motion=shy tone=soft gaze=away]`
const DIRECTIVE_TOKEN_REGEX =
  /\[\s*(?:(expr|motion|tone|gaze)\s*:\s*([a-zA-Z0-9_-]+)|act\b([^\]]*))\s*\]/gi;

// Suppress incomplete trailing directive fragments while streaming so raw brackets never flash
const INCOMPLETE_TRAILING_TAG_REGEX =
  /\[\s*(?:e(?:x(?:p(?:r(?::[a-zA-Z0-9_-]*)?)?)?)?|m(?:o(?:t(?:i(?:o(?:n(?::[a-zA-Z0-9_-]*)?)?)?)?)?)?|t(?:o(?:n(?:e(?::[a-zA-Z0-9_-]*)?)?)?)?|g(?:a(?:z(?:e(?::[a-zA-Z0-9_-]*)?)?)?)?|a(?:c(?:t(?:\s[^\]]*)?)?)?)?$/i;

function applyDirectiveKV(
  target: Partial<PerformanceBeat>,
  key: string,
  value: string
): boolean {
  const k = key.toLowerCase();
  const v = value.toLowerCase();
  if (k === 'expr' && VALID_EXPRESSIONS.has(v as ExpressionId)) {
    target.expression = v as ExpressionId;
    return true;
  }
  if (k === 'motion' && VALID_MOTIONS.has(v as MotionId)) {
    target.motion = v as MotionId;
    return true;
  }
  if (k === 'tone' && VALID_TONES.has(v as SpeechTone)) {
    target.tone = v as SpeechTone;
    return true;
  }
  if (k === 'gaze' && VALID_GAZES.has(v as GazeTarget)) {
    target.gaze = v as GazeTarget;
    return true;
  }
  return false;
}

/**
 * Parse inline Live2D choreography directives from a streaming LLM response into
 * clean display text plus a timed sequence of `PerformanceBeat`s anchored by `charIndex`.
 */
export function parseChatStreamDirectives(rawText: string): ParsedChatDirectives {
  if (!rawText) {
    return { displayText: '', beats: [] };
  }

  let latestExpr: ExpressionId | undefined;
  let latestMotion: MotionId | undefined;
  let latestTone: SpeechTone | undefined;
  let latestGaze: GazeTarget | undefined;
  const rawBeats: PerformanceBeat[] = [];

  let displayRaw = '';
  let lastIndex = 0;

  DIRECTIVE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DIRECTIVE_TOKEN_REGEX.exec(rawText)) !== null) {
    displayRaw += rawText.slice(lastIndex, match.index);
    lastIndex = match.index + match[0].length;

    const patch: Partial<PerformanceBeat> = {};
    let hasValid = false;

    if (match[1] && match[2]) {
      hasValid = applyDirectiveKV(patch, match[1], match[2]);
    } else if (match[3]) {
      const attrRegex = /(expr|motion|tone|gaze)\s*[:=]\s*["']?([a-zA-Z0-9_-]+)["']?/gi;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrRegex.exec(match[3])) !== null) {
        if (applyDirectiveKV(patch, attrMatch[1], attrMatch[2])) {
          hasValid = true;
        }
      }
    }

    if (!hasValid) continue;

    if (patch.expression) latestExpr = patch.expression;
    if (patch.motion) latestMotion = patch.motion;
    if (patch.tone) latestTone = patch.tone;
    if (patch.gaze) latestGaze = patch.gaze;

    const beatIndex = displayRaw.length;
    const prev = rawBeats[rawBeats.length - 1];
    // Merge adjacent tags separated only by whitespace at the same display position
    if (prev && displayRaw.slice(prev.charIndex).trim().length === 0) {
      if (patch.expression) prev.expression = patch.expression;
      if (patch.motion) prev.motion = patch.motion;
      if (patch.tone) prev.tone = patch.tone;
      if (patch.gaze) prev.gaze = patch.gaze;
    } else {
      rawBeats.push({
        charIndex: beatIndex,
        ...patch,
      });
    }
  }

  displayRaw += rawText.slice(lastIndex);
  displayRaw = displayRaw.replace(INCOMPLETE_TRAILING_TAG_REGEX, '');

  // Trim leading whitespace left after stripped prefix tags and shift beat charIndex cleanly
  const leadingMatch = displayRaw.match(/^\s+/);
  const leadingTrim = leadingMatch ? leadingMatch[0].length : 0;
  const displayText = leadingTrim > 0 ? displayRaw.slice(leadingTrim) : displayRaw;

  const beats = rawBeats.map((b) => ({
    ...b,
    charIndex: Math.max(0, Math.min(displayText.length, b.charIndex - leadingTrim)),
  }));

  return {
    displayText,
    expression: latestExpr,
    motion: latestMotion,
    tone: latestTone,
    gaze: latestGaze,
    beats,
  };
}
