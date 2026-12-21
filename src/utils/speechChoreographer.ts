import type { SpeechTone } from '../types/rig';

export interface ToneMouthProfile {
  mouthScale: number;
  charIntervalMs: number;
  headAmp: number;
  browAmp: number;
}

export function getToneMouthProfile(tone: SpeechTone = 'normal'): ToneMouthProfile {
  switch (tone) {
    case 'soft':
      return { mouthScale: 0.56, charIntervalMs: 56, headAmp: 0.55, browAmp: 0.55 };
    case 'excited':
      return { mouthScale: 1.0, charIntervalMs: 32, headAmp: 1.45, browAmp: 1.4 };
    case 'playful':
      return { mouthScale: 0.88, charIntervalMs: 39, headAmp: 1.2, browAmp: 1.15 };
    case 'normal':
    default:
      return { mouthScale: 0.78, charIntervalMs: 42, headAmp: 0.9, browAmp: 0.85 };
  }
}

export interface SpeechCharAnalysis {
  isSilent: boolean;
  isPause: boolean;
  pauseMs: number;
  openness: number; // 0 .. 1 before tone scale
  nextActionDepth: number;
  nextInAsterisk: boolean;
}

const STRONG_PAUSE_RE = /^[。！？!?.]$/;
const SOFT_PAUSE_RE = /^[，、；,;:]$/;
const TRAIL_PAUSE_RE = /^[…—～~\-]$/;
const OPEN_ACTION_RE = /^[（(【]$/;
const CLOSE_ACTION_RE = /^[）)】]$/;
const WIDE_VOWEL_RE = /[aAoO啊呀哈哇嘛啦呐哦喔嗷]/;
const ROUND_VOWEL_RE = /[uUwWoO呜唔哦喔哟]/;
const NARROW_VOWEL_RE = /[iIeE一咦诶欸嗯哼]/;
const WHITESPACE_RE = /\s/;
const QUOTE_RE = /^[「」『』“”"'《》]$/;

/**
 * Character-level articulation analyzer for Galgame typewriter lip-sync.
 * Keeps the mouth closed during punctuation pauses and inside silent stage
 * directions like `（轻轻叹了口气）` or `*blushes*`.
 */
export function analyzeSpeechChar(
  ch: string,
  actionDepth: number,
  inAsterisk = false
): SpeechCharAnalysis {
  if (ch === '*') {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 25,
      openness: 0,
      nextActionDepth: actionDepth,
      nextInAsterisk: !inAsterisk,
    };
  }
  if (OPEN_ACTION_RE.test(ch)) {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 30,
      openness: 0,
      nextActionDepth: actionDepth + 1,
      nextInAsterisk: inAsterisk,
    };
  }
  if (CLOSE_ACTION_RE.test(ch)) {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 60,
      openness: 0,
      nextActionDepth: Math.max(0, actionDepth - 1),
      nextInAsterisk: inAsterisk,
    };
  }
  if (actionDepth > 0 || inAsterisk) {
    return {
      isSilent: true,
      isPause: false,
      pauseMs: 0,
      openness: 0,
      nextActionDepth: actionDepth,
      nextInAsterisk: inAsterisk,
    };
  }
  if (ch === '\n') {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 220,
      openness: 0,
      nextActionDepth: actionDepth,
      nextInAsterisk: inAsterisk,
    };
  }
  if (WHITESPACE_RE.test(ch) || QUOTE_RE.test(ch)) {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 18,
      openness: 0,
      nextActionDepth: actionDepth,
      nextInAsterisk: inAsterisk,
    };
  }
  if (STRONG_PAUSE_RE.test(ch)) {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 210,
      openness: 0,
      nextActionDepth: actionDepth,
      nextInAsterisk: inAsterisk,
    };
  }
  if (SOFT_PAUSE_RE.test(ch)) {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 115,
      openness: 0,
      nextActionDepth: actionDepth,
      nextInAsterisk: inAsterisk,
    };
  }
  if (TRAIL_PAUSE_RE.test(ch)) {
    return {
      isSilent: true,
      isPause: true,
      pauseMs: 85,
      openness: 0.08,
      nextActionDepth: actionDepth,
      nextInAsterisk: inAsterisk,
    };
  }

  let openness = 0.68;
  if (WIDE_VOWEL_RE.test(ch)) {
    openness = 0.96;
  } else if (ROUND_VOWEL_RE.test(ch)) {
    openness = 0.74;
  } else if (NARROW_VOWEL_RE.test(ch)) {
    openness = 0.42;
  } else {
    // Deterministic slight syllable variation per character code so consecutive glyphs articulate
    const code = ch.charCodeAt(0);
    openness = 0.46 + ((code * 37) % 45) / 100;
  }

  return {
    isSilent: false,
    isPause: false,
    pauseMs: 0,
    openness,
    nextActionDepth: actionDepth,
    nextInAsterisk: inAsterisk,
  };
}
