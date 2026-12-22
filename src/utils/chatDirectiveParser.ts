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
  choices: string[];
}

export interface ParseDirectiveOptions {
  /** When true (stream finished), also parse an unclosed trailing `[choices:...` block. */
  isFinal?: boolean;
}

// Supports both ASCII `[...]` and Chinese full-width `【...】` brackets, plus Chinese choice aliases
const DIRECTIVE_TOKEN_REGEX =
  /[\[【]\s*(?:(expr|motion|tone|gaze)\s*[:：]\s*([a-zA-Z0-9_-]+)|act\b([^\]】]*)|(choices|choice|选项|快速回复|回复选项)\s*[:：]\s*([^\]】]+))\s*[\]】]/gi;

// Suppress incomplete trailing directive fragments while streaming so raw brackets never flash
const INCOMPLETE_TRAILING_TAG_REGEX =
  /[\[【]\s*(?:(?:choices?|选项|快速回复|回复选项)[:：][^\]】]*|e(?:x(?:p(?:r(?:[:：][a-zA-Z0-9_-]*)?)?)?)?|m(?:o(?:t(?:i(?:o(?:n(?:[:：][a-zA-Z0-9_-]*)?)?)?)?)?)?|t(?:o(?:n(?:e(?:[:：][a-zA-Z0-9_-]*)?)?)?)?|g(?:a(?:z(?:e(?:[:：][a-zA-Z0-9_-]*)?)?)?)?|a(?:c(?:t(?:\s[^\]】]*)?)?)?|c(?:h(?:o(?:i(?:c(?:e(?:s)?)?)?)?)?)?)?$/i;

// Unclosed trailing choices block accepted when `isFinal === true`
const UNCLOSED_TRAILING_CHOICES_REGEX =
  /[\[【]\s*(choices|choice|选项|快速回复|回复选项)\s*[:：]\s*([^\]】]+)$/i;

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

function cleanChoiceText(raw: string): string {
  return raw
    .replace(/^(?:\d+[.、)）]|[A-Ca-c][.、)）]|[-•*]\s*)/, '')
    .trim();
}

function splitChoicesBody(body: string): string[] {
  return body.split(/[|｜\n；;]/);
}

/**
 * Parse inline Live2D choreography directives and Galgame quick-reply choices from a
 * streaming LLM response into clean display text, timed `PerformanceBeat`s, and up to 3 `choices`.
 */
export function parseChatStreamDirectives(
  rawText: string,
  options: ParseDirectiveOptions = {}
): ParsedChatDirectives {
  if (!rawText) {
    return { displayText: '', beats: [], choices: [] };
  }

  let latestExpr: ExpressionId | undefined;
  let latestMotion: MotionId | undefined;
  let latestTone: SpeechTone | undefined;
  let latestGaze: GazeTarget | undefined;
  const rawBeats: PerformanceBeat[] = [];
  const choices: string[] = [];
  const choiceSeen = new Set<string>();

  const pushChoice = (item: string) => {
    const cleaned = cleanChoiceText(item);
    if (!cleaned || choiceSeen.has(cleaned) || choices.length >= 3) return;
    choiceSeen.add(cleaned);
    choices.push(cleaned);
  };

  let displayRaw = '';
  let lastIndex = 0;

  DIRECTIVE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DIRECTIVE_TOKEN_REGEX.exec(rawText)) !== null) {
    displayRaw += rawText.slice(lastIndex, match.index);
    lastIndex = match.index + match[0].length;

    // Choice directives (`[choices:A|B|C]`, `【选项：A｜B｜C】`, or `[choice:A]`)
    if (match[4] && match[5]) {
      const kind = match[4].toLowerCase();
      const body = match[5].trim();
      if (kind === 'choice') {
        pushChoice(body);
      } else {
        for (const part of splitChoicesBody(body)) {
          pushChoice(part);
        }
      }
      continue;
    }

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

  if (options.isFinal) {
    const unclosed = displayRaw.match(UNCLOSED_TRAILING_CHOICES_REGEX);
    if (unclosed && unclosed[2]) {
      const kind = unclosed[1].toLowerCase();
      if (kind === 'choice') {
        pushChoice(unclosed[2]);
      } else {
        for (const part of splitChoicesBody(unclosed[2])) {
          pushChoice(part);
        }
      }
      displayRaw = displayRaw.slice(0, unclosed.index);
    }
  }

  displayRaw = displayRaw.replace(INCOMPLETE_TRAILING_TAG_REGEX, '');

  // Trim leading whitespace after stripped prefix tags and trailing whitespace left by `[choices:...]`
  const leadingMatch = displayRaw.match(/^\s+/);
  const leadingTrim = leadingMatch ? leadingMatch[0].length : 0;
  const displayText = displayRaw.slice(leadingTrim).trimEnd();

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
    choices,
  };
}

/**
 * Generates 3 natural, emotion- and question-aware fallback quick-reply choices
 * so every completed turn offers clickable responses even if an upstream model
 * omits the `[choices:...]` directive.
 */
export function buildFallbackChoices(params: {
  text: string;
  expression?: ExpressionId;
  locale?: 'zh' | 'en' | 'ja';
}): string[] {
  const locale = params.locale === 'en' || params.locale === 'ja' ? params.locale : 'zh';
  const expr = params.expression || 'normal';
  const asksQuestion = /[？?]\s*$/.test((params.text || '').trim());

  if (locale === 'en') {
    if (asksQuestion) {
      return ['Sounds great to me!', 'Tell me more about it', 'What do you think?'];
    }
    if (expr === 'tsun') {
      return ['Still won\'t admit it?', 'Alright, I believe you', '*gently pats your head*'];
    }
    if (expr === 'blush') {
      return ['You\'re cute when shy!', 'Tell me more about it', '*gently pats your head*'];
    }
    if (expr === 'sleepy') {
      return ['Get some rest soon', 'I\'ll stay right here', 'Want to talk a bit more?'];
    }
    if (expr === 'surprised') {
      return ['Did that surprise you?', 'Really, I mean it!', 'Tell me what you think'];
    }
    return ['That sounds lovely!', 'Tell me more about it', 'What should we talk about?'];
  }

  if (locale === 'ja') {
    if (asksQuestion) {
      return ['うん、いいね！', 'もっと詳しく教えて', '君はどう思う？'];
    }
    if (expr === 'tsun') {
      return ['素直じゃないなぁ', 'はいはい、信じるよ', '（そっと頭をなでる）'];
    }
    if (expr === 'blush') {
      return ['照れてると可愛いね', 'もっと聞かせてよ', '（そっと頭をなでる）'];
    }
    if (expr === 'sleepy') {
      return ['そろそろゆっくり休んでね', 'ここにいるから安心して', 'もう少しだけ話す？'];
    }
    if (expr === 'surprised') {
      return ['びっくりした？', 'ふふ、本当だよ', 'どう思った？'];
    }
    return ['いいね、嬉しいよ', 'もっと詳しく聞かせて', '次は何を話そうか？'];
  }

  if (asksQuestion) {
    return ['好呀，我也这么觉得', '跟我多说说吧', '那你平时怎么看？'];
  }
  if (expr === 'tsun') {
    return ['嘴上还不承认呢', '好啦好啦，我相信你', '（轻轻摸摸你的头）'];
  }
  if (expr === 'blush') {
    return ['哈哈，看你都害羞了', '再跟我多说说嘛', '（轻轻摸摸你的头）'];
  }
  if (expr === 'sleepy') {
    return ['那你早点休息呀', '我就在这里陪着你', '还想再聊一会儿吗？'];
  }
  if (expr === 'surprised') {
    return ['吓到你了吗？', '怎么这么惊讶呀', '和我说说你的想法吧'];
  }
  return ['听起来真不错！', '再和我多说说吧', '接下来想聊点什么？'];
}
