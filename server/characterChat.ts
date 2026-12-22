import {
  DEFAULT_GOOGLE_CHAT_MODEL,
  DEFAULT_GOOGLE_VISION_MODEL,
  DEFAULT_RELAY_CHAT_MODEL,
  DEFAULT_RELAY_VISION_MODEL,
  type ProviderConfig,
  buildRelayHeaders,
  createGeminiClient,
  formatUpstreamError,
  normalizeRelayEndpoint,
  resolveEffectiveModels,
  stripDataUrl,
  toDataUrl,
} from './nanoBanana.js';
import type { CharacterPersona, ExpressionId } from '../src/types/rig.js';

export type ChatLocale = 'zh' | 'en' | 'ja';

export interface ChatModelOption {
  id: string;
  ownedBy?: string;
}

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatStreamEvent {
  type: 'delta' | 'done' | 'error';
  text?: string;
  model?: string;
  error?: string;
}

const VALID_EXPRESSIONS = new Set<ExpressionId>([
  'normal',
  'tsun',
  'blush',
  'wink',
  'surprised',
  'sleepy',
]);

const NON_CHAT_MODEL_PATTERN =
  /(embedding|whisper|tts|audio|speech|dall-e|image-edit|image-gen|nano-banana|moderation|rerank|layer-decomposition|imagen|veo|sora|flux|stable-diffusion|midjourney)/i;

function isFatalAuthError(statusOrMsg: number | string): boolean {
  if (typeof statusOrMsg === 'number') {
    return statusOrMsg === 401 || statusOrMsg === 402;
  }
  return /401|402|unauthorized|invalid[\s_-]?api[\s_-]?key|insufficient|no credit|payment|billing/i.test(
    statusOrMsg
  );
}

function normalizeExpression(raw: unknown): ExpressionId {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase() as ExpressionId;
    if (VALID_EXPRESSIONS.has(clean)) return clean;
  }
  return 'normal';
}

function extractJsonObject(raw: string): Record<string, any> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('AI 未返回有效的 JSON 人设数据');
  }
}

function cleanStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback;
}

export async function listAvailableChatModels(cfg: ProviderConfig): Promise<{
  models: ChatModelOption[];
  defaultModel: string;
}> {
  const resolved = resolveEffectiveModels(cfg);

  if (resolved.protocol === 'gemini') {
    const models: ChatModelOption[] = [
      { id: 'gemini-3.8-flash', ownedBy: 'google' },
      { id: 'gemini-2.5-flash', ownedBy: 'google' },
      { id: 'gemini-2.5-pro', ownedBy: 'google' },
    ];
    return {
      models,
      defaultModel: resolved.chatModel || DEFAULT_GOOGLE_CHAT_MODEL,
    };
  }

  const endpoint = normalizeRelayEndpoint(resolved.baseUrl, '/models');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: buildRelayHeaders(cfg, resolved.baseUrl, false),
      signal: controller.signal,
    });
    const raw = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(raw);
    } catch {
      // ignore non-json body
    }
    if (!res.ok) {
      const detail = json?.error?.message || json?.message || raw.slice(0, 200);
      const hint = res.status === 404 ? '（请检查 Base URL 是否正确，例如是否应为 /v1 或 /api/v1）' : '';
      throw new Error(
        formatUpstreamError(`HTTP ${res.status}: ${detail} [${endpoint}]${hint}`, '获取模型列表失败')
      );
    }

    const rawList: any[] = Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.models)
      ? json.models
      : [];

    const seen = new Set<string>();
    const options: ChatModelOption[] = [];
    for (const item of rawList) {
      const id = typeof item?.id === 'string' ? item.id.trim() : '';
      if (!id || seen.has(id)) continue;
      if (NON_CHAT_MODEL_PATTERN.test(id)) continue;
      seen.add(id);
      options.push({
        id,
        ownedBy: typeof item?.owned_by === 'string' ? item.owned_by : undefined,
      });
    }

    // Sort with default/popular chat families first
    const score = (id: string): number => {
      if (id === resolved.chatModel) return 0;
      if (id === DEFAULT_RELAY_CHAT_MODEL) return 1;
      if (/deepseek/i.test(id)) return 2;
      if (/gemini.*flash/i.test(id)) return 3;
      if (/claude/i.test(id)) return 4;
      if (/gpt-4o|gpt-4\.1|gpt-5/i.test(id)) return 5;
      if (/qwen/i.test(id)) return 6;
      return 10;
    };
    options.sort((a, b) => score(a.id) - score(b.id) || a.id.localeCompare(b.id));

    return {
      models: options,
      defaultModel: resolved.chatModel || DEFAULT_RELAY_CHAT_MODEL,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function generatePersonaFromImage(
  cfg: ProviderConfig,
  args: {
    imageUrl: string;
    modelName?: string;
    locale?: ChatLocale;
    extraPrompt?: string;
  }
): Promise<{ persona: Omit<CharacterPersona, 'modelId' | 'updatedAt'>; model: string }> {
  const resolved = resolveEffectiveModels(cfg);
  const locale: ChatLocale =
    args.locale === 'en' || args.locale === 'ja' ? args.locale : 'zh';

  const langHint =
    locale === 'en'
      ? 'Write EVERY text field in natural, expressive English.'
      : locale === 'ja'
      ? 'すべてのテキスト項目を自然で魅力的な日本語で記述してください。'
      : '所有文本字段请使用自然、生动的简体中文编写。';

  const nameHint = args.modelName?.trim()
    ? `Reference asset name (may be adjusted to a natural character name): "${args.modelName.trim()}"`
    : 'Invent a fitting, memorable character name.';

  const extra = args.extraPrompt?.trim();
  const extraHint = extra
    ? `HIGH-PRIORITY USER REQUIREMENTS (MUST strictly honor and blend seamlessly with the illustration):\n${extra}`
    : '';

  const prompt = [
    'Analyze this 2D anime/VTuber character illustration (hair, eyes, outfit, accessories, facial vibe, color palette).',
    'Design a vivid, charming interactive roleplay persona tailored specifically to how the character looks.',
    extraHint,
    nameHint,
    langHint,
    'Return ONLY a single valid JSON object with these exact keys:',
    '{',
    '  "displayName": "short character name (e.g. Luna / 露娜)",',
    '  "tagline": "short archetype label under 16 chars/5 words",',
    '  "personality": "2-3 vivid sentences describing personality traits and emotional reactions",',
    '  "speakingStyle": "1-2 sentences describing tone, catchphrases, and speech cadence",',
    '  "backstory": "2-3 sentences of background lore, hobbies, and favorite things matching the outfit/theme",',
    '  "userCallName": "how the character addresses the user (e.g. 你 / 搭档 / 主人 / 旅人 / partner)",',
    '  "greeting": "an engaging first-person opening line in character (1-2 sentences)",',
    '  "greetingExpression": "one of: normal | tsun | blush | wink | surprised | sleepy",',
    '  "sampleDialogue": "a brief 2-line example dialogue showing the character voice"',
    '}',
  ]
    .filter(Boolean)
    .join('\n');

  const buildProfileText = (
    p: Omit<CharacterPersona, 'modelId' | 'updatedAt'>
  ): string => {
    if (locale === 'en') {
      const blocks = [
        `Tagline: ${p.tagline}`,
        `Calls You: ${p.userCallName}`,
        `Personality: ${p.personality}`,
        `Speaking Style: ${p.speakingStyle}`,
        `Backstory & Likes: ${p.backstory}`,
        `Opening Greeting: ${p.greeting}`,
      ];
      if (p.sampleDialogue) blocks.push(`Sample Dialogue:\n${p.sampleDialogue}`);
      return blocks.join('\n\n');
    }
    if (locale === 'ja') {
      const blocks = [
        `【肩書き・タグ】${p.tagline}`,
        `【あなたの呼び方】${p.userCallName}`,
        `【性格】${p.personality}`,
        `【口調・口癖】${p.speakingStyle}`,
        `【背景・好きなもの】${p.backstory}`,
        `【最初のセリフ】${p.greeting}`,
      ];
      if (p.sampleDialogue) blocks.push(`【サンプル会話】\n${p.sampleDialogue}`);
      return blocks.join('\n\n');
    }
    const blocks = [
      `【身份标签】${p.tagline}`,
      `【对你的称呼】${p.userCallName}`,
      `【性格特征】${p.personality}`,
      `【说话风格】${p.speakingStyle}`,
      `【背景与喜好】${p.backstory}`,
      `【开场白】${p.greeting}`,
    ];
    if (p.sampleDialogue) blocks.push(`【示例对话】\n${p.sampleDialogue}`);
    return blocks.join('\n\n');
  };

  const parseResult = (rawText: string): Omit<CharacterPersona, 'modelId' | 'updatedAt'> => {
    const obj = extractJsonObject(rawText);
    const parsed: Omit<CharacterPersona, 'modelId' | 'updatedAt'> = {
      displayName: cleanStr(obj.displayName, args.modelName?.trim() || 'Character'),
      tagline: cleanStr(obj.tagline),
      personality: cleanStr(obj.personality),
      speakingStyle: cleanStr(obj.speakingStyle),
      backstory: cleanStr(obj.backstory),
      userCallName: cleanStr(obj.userCallName, locale === 'en' ? 'you' : locale === 'ja' ? 'あなた' : '你'),
      greeting: cleanStr(obj.greeting),
      greetingExpression: normalizeExpression(obj.greetingExpression),
      sampleDialogue: cleanStr(obj.sampleDialogue),
    };
    return {
      ...parsed,
      profileText: buildProfileText(parsed),
    };
  };

  if (resolved.protocol === 'gemini') {
    const ai = createGeminiClient(cfg);
    const imgData = stripDataUrl(args.imageUrl);
    const runGemini = async (modelId: string) => {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: [{ inlineData: imgData }, { text: prompt }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.75,
        },
      });
      const text = response?.text?.trim() || '';
      if (!text) throw new Error('Gemini 未返回人设文本');
      return { persona: parseResult(text), model: modelId };
    };

    try {
      return await runGemini(resolved.visionModel);
    } catch (err: any) {
      if (resolved.visionModel === DEFAULT_GOOGLE_VISION_MODEL || isFatalAuthError(String(err?.message || ''))) {
        throw err;
      }
      return await runGemini(DEFAULT_GOOGLE_VISION_MODEL);
    }
  }

  // Relay (VibeShell / OpenAI-compatible)
  const endpoint = normalizeRelayEndpoint(resolved.baseUrl, '/chat/completions');
  const imageDataUrl = args.imageUrl.startsWith('data:')
    ? args.imageUrl
    : toDataUrl(args.imageUrl, 'image/png');

  const callRelay = async (modelId: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: buildRelayHeaders(cfg, resolved.baseUrl, true),
        body: JSON.stringify({
          model: modelId,
          temperature: 0.75,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
        signal: controller.signal,
      });
      const raw = await res.text();
      let json: any = null;
      try {
        json = JSON.parse(raw);
      } catch {
        // ignore
      }
      if (!res.ok) {
        const detail = json?.error?.message || json?.message || raw.slice(0, 220);
        const hint =
          res.status === 404
            ? '（请检查 Base URL 路径与模型 ID 是否正确，例如 /v1 vs /api/v1）'
            : '';
        const err: any = new Error(
          formatUpstreamError(
            `HTTP ${res.status}: ${detail} [${modelId} @ ${endpoint}]${hint}`,
            'AI 生成人设失败'
          )
        );
        err.status = res.status;
        throw err;
      }
      if (json?.error) {
        throw new Error(formatUpstreamError(json.error?.message || String(json.error), 'AI 生成人设失败'));
      }
      const msgContent = json?.choices?.[0]?.message?.content;
      const text =
        typeof msgContent === 'string'
          ? msgContent.trim()
          : Array.isArray(msgContent)
          ? msgContent.map((b: any) => (typeof b?.text === 'string' ? b.text : '')).join('\n').trim()
          : '';
      if (!text) throw new Error('模型未返回有效的人设内容');
      return { persona: parseResult(text), model: modelId };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await callRelay(resolved.visionModel);
  } catch (err: any) {
    if (
      resolved.visionModel === DEFAULT_RELAY_VISION_MODEL ||
      isFatalAuthError(err?.status || String(err?.message || ''))
    ) {
      throw err;
    }
    return await callRelay(DEFAULT_RELAY_VISION_MODEL);
  }
}

function buildRoleplaySystemPrompt(persona: CharacterPersona, locale: ChatLocale): string {
  const langRule =
    locale === 'en'
      ? 'Respond in natural English matching the character voice.'
      : locale === 'ja'
      ? 'キャラクターの口調に合った自然な日本語で返信してください。'
      : '使用符合角色口吻的自然简体中文回复。';

  const example =
    locale === 'en'
      ? 'Example: `[expr:tsun][motion:shake][tone:normal][gaze:away] H-Hey, it\'s not like I waited for you! [expr:blush][motion:shy][tone:soft][gaze:down] ...Well, maybe just a little. [choices:Really? I missed you too|Still won\'t admit it?|*gently pats your head*]`'
      : locale === 'ja'
      ? '例：`[expr:tsun][motion:shake][tone:normal][gaze:away] べ、別に待ってたわけじゃないわよ！[expr:blush][motion:shy][tone:soft][gaze:down] ……ほんの少しだけ、だけどね。[choices:本当？僕も会いたかったよ|素直じゃないなぁ|（そっと頭をなでる）]`'
      : '示例：`[expr:tsun][motion:shake][tone:normal][gaze:away] 哼、才不是特意在等你呢！[expr:blush][motion:shy][tone:soft][gaze:down] ……不过、你平安来了就好。[choices:真的吗？我也很想你|嘴上不承认呢|（轻轻摸摸你的头）]`';

  const profileBlock = persona.profileText?.trim()
    ? [`Character Profile (OC Sheet):`, persona.profileText.trim()]
    : [
        persona.tagline ? `Tagline: ${persona.tagline}` : '',
        persona.personality ? `Personality: ${persona.personality}` : '',
        persona.speakingStyle ? `Speaking style & quirks: ${persona.speakingStyle}` : '',
        persona.backstory ? `Backstory & interests: ${persona.backstory}` : '',
        persona.userCallName ? `How you address the user: "${persona.userCallName}"` : '',
        persona.sampleDialogue ? `Example dialogue for voice reference:\n${persona.sampleDialogue}` : '',
      ];

  const sections: string[] = [
    `You are roleplaying as "${persona.displayName}" on a live 2D visual-novel (Galgame) stage.`,
    ...profileBlock,
    '',
    'LIVE2D CHOREOGRAPHY & ACTING PROTOCOL (STRICT):',
    'You directly puppeteer the character\'s face, body motion, mouth intensity, and eye gaze using inline stage tags.',
    'ONLY use the exact supported tag IDs listed below:',
    '1. `[expr:<id>]` — Facial expression (REQUIRED at the start of your reply):',
    '   - `normal` (calm, warm, neutral)',
    '   - `tsun` (pouty, tsundere, playfully annoyed, teasing)',
    '   - `blush` (shy, flustered, touched, embarrassed, affectionate)',
    '   - `wink` (playful, cheerful, confident, teasing smile)',
    '   - `surprised` (shocked, amazed, sudden realization)',
    '   - `sleepy` (tired, cozy, gentle, goodnight)',
    '2. `[motion:<id>]` — Physical body motion (triggers real head/torso/hair physics):',
    '   - `nod` (agreeing, greeting, understanding)',
    '   - `shake` (denying, refusing, flustered head shake)',
    '   - `tilt` (curious, questioning, teasing, cute head tilt)',
    '   - `bounce` (excited, happy hop, startled jump)',
    '   - `shy` (bashful dip & sway, avoiding eyes)',
    '   - `laugh` (cheerful giggle, squinting smile)',
    '   - `sigh` (gentle exhale, tired or resigned droop)',
    '   - `breeze` (dreamy, calm, hair swaying gently)',
    '   - `talk` (animated explanation, lively chat)',
    '3. `[tone:<id>]` — Vocal/mouth intensity & speaking tempo:',
    '   - `soft` (quiet, shy, whispering, sleepy — smaller mouth & slower pace)',
    '   - `normal` (natural everyday voice)',
    '   - `excited` (bright, loud, surprised, energetic — wider mouth & faster pace)',
    '   - `playful` (teasing, chuckling, expressive rhythm)',
    '4. `[gaze:<id>]` — Eye direction:',
    '   - `center` (looking straight at the user)',
    '   - `away` (looking aside — tsundere, hiding feelings)',
    '   - `up` (thinking, recalling, dreaming)',
    '   - `down` (shy, apologetic, sleepy, gentle)',
    '',
    'ACTING DIRECTION RULES:',
    '- Choreograph 1 to 3 emotional beats per reply! Start your reply with tags, and insert a NEW set of tags mid-reply whenever your emotion, posture, gaze, or tone shifts (for example: denying playfully then getting shy).',
    '- Match expressions, body motion, gaze, and tone tightly to your persona and to the exact meaning of each sentence.',
    '- Keep spoken dialogue concise, natural, and vivid like a Galgame (1-4 sentences).',
    '- If you include a brief silent action description, wrap it in parentheses `（...）` or asterisks `*...*` so the character closes her mouth while performing that silent action.',
    '- NEVER invent unsupported tag names, NEVER explain or mention tags, NEVER mention being an AI or language model, NEVER wrap the whole reply in quotes or JSON.',
    `- ${langRule}`,
    '',
    '5. `[choices:<player_reply_1>|<player_reply_2>|<player_reply_3>]` — MANDATORY AT THE VERY END OF EVERY REPLY:',
    '   - Write EXACTLY 3 short, context-specific replies from the **USER / PLAYER\'s perspective speaking TO the character** (NEVER write the character\'s own lines!).',
    '   - Each option should sound like something the user actually taps to reply to what you just said (e.g. affectionate response, curious follow-up question, or playful tease/action).',
    '   - Separate the 3 options with `|`, NO numbering prefixes (`1.`, `2.`), keep each option concise (under ~16 chars in CJK or ~8 words in English).',
    locale === 'en'
      ? '   - Perspective check: write what the PLAYER says TO you (e.g. "Promise you won\'t take it off?"), NOT what you say to the player!'
      : locale === 'ja'
      ? '   - 視点チェック：3つは必ず「プレイヤーからキャラへ返す言葉」（例：「ずっと外さないでね？」）にし、キャラ自身のセリフにしないこと！'
      : '   - 视角要求：3个选项必须是「用户/玩家对角色说的话」（例如“那你以后别摘下来哦”），绝对不能写成角色自己的台词！',
    example,
  ];

  return sections.filter((s) => s !== '').join('\n');
}

function trimHistory(messages: ChatTurnMessage[], maxCount = 30): ChatTurnMessage[] {
  const cleaned = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.trim() }));
  return cleaned.length > maxCount ? cleaned.slice(cleaned.length - maxCount) : cleaned;
}

export async function streamCharacterChat(
  cfg: ProviderConfig,
  args: {
    persona: CharacterPersona;
    messages: ChatTurnMessage[];
    locale?: ChatLocale;
    signal?: AbortSignal;
  },
  onEvent: (ev: ChatStreamEvent) => void | Promise<void>
): Promise<void> {
  const resolved = resolveEffectiveModels(cfg);
  const locale: ChatLocale =
    args.locale === 'en' || args.locale === 'ja' ? args.locale : 'zh';
  const systemPrompt = buildRoleplaySystemPrompt(args.persona, locale);
  const history = trimHistory(args.messages, 30);

  if (history.length === 0) {
    await onEvent({ type: 'error', error: '缺少对话消息内容。' });
    return;
  }

  // Append a concise hidden format anchor directly to the latest user turn sent upstream
  // (never stored in DB or shown in UI) so relays/models that ignore mid-history system messages
  // still reliably emit `[expr:...][motion:...]` and 3 user-perspective `[choices:...|...|...]`.
  const formatReminder =
    locale === 'en'
      ? '\n\n(Format requirement: start with [expr:...][motion:...][tone:...][gaze:...] and end with [choices:player reply 1|player reply 2|player reply 3] — all 3 written as what the USER says TO the character.)'
      : locale === 'ja'
      ? '\n\n（形式指定：冒頭に [expr:...][motion:...][tone:...][gaze:...] を付け、末尾に必ず [choices:プレイヤーの返答1|プレイヤーの返答2|プレイヤーの返答3] を付けること。3つとも「ユーザーからキャラへ言うセリフ」にする。）'
      : '\n\n（系统格式要求：回复开头带 [expr:...][motion:...][tone:...][gaze:...]，结尾必须附带 [choices:玩家回复1|玩家回复2|玩家回复3]，3条都必须是「用户对角色说的话」，紧扣你刚说的内容）';

  const anchoredHistory = history.map((m, idx) =>
    idx === history.length - 1 && m.role === 'user'
      ? { ...m, content: `${m.content}${formatReminder}` }
      : m
  );

  if (resolved.protocol === 'gemini') {
    const ai = createGeminiClient(cfg);
    const contents = anchoredHistory.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const runGeminiStream = async (modelId: string) => {
      let emitted = false;
      const systemInstruction =
        history.length > 1
          ? `${systemPrompt}\n\nIMPORTANT REMINDER FOR THIS TURN: Regardless of earlier plain-text messages in history, ALWAYS start your reply with [expr:...][motion:...][tone:...][gaze:...] and ALWAYS end your reply with [choices:opt1|opt2|opt3] (3 concise clickable user replies separated by |).`
          : systemPrompt;
      const stream = await ai.models.generateContentStream({
        model: modelId,
        contents,
        config: {
          systemInstruction,
          temperature: 0.85,
        },
      });
      for await (const chunk of stream) {
        if (args.signal?.aborted) break;
        const text = chunk?.text;
        if (text) {
          emitted = true;
          await onEvent({ type: 'delta', text });
        }
      }
      await onEvent({ type: 'done', model: modelId });
      return emitted;
    };

    try {
      await runGeminiStream(resolved.chatModel);
    } catch (err: any) {
      if (args.signal?.aborted) return;
      if (
        resolved.chatModel !== DEFAULT_GOOGLE_CHAT_MODEL &&
        !isFatalAuthError(String(err?.message || ''))
      ) {
        try {
          await runGeminiStream(DEFAULT_GOOGLE_CHAT_MODEL);
          return;
        } catch (fbErr: any) {
          await onEvent({
            type: 'error',
            error: formatUpstreamError(fbErr, '对话生成失败，请检查 API 配置。'),
          });
          return;
        }
      }
      await onEvent({
        type: 'error',
        error: formatUpstreamError(err, '对话生成失败，请检查 API 配置。'),
      });
    }
    return;
  }

  // Relay (VibeShell / OpenAI-compatible SSE chat completions)
  const endpoint = normalizeRelayEndpoint(resolved.baseUrl, '/chat/completions');
  const relayMessages = [
    { role: 'system', content: systemPrompt },
    ...anchoredHistory.map((m) => ({ role: m.role, content: m.content })),
  ];

  const runRelayStream = async (modelId: string): Promise<{ emitted: boolean }> => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: buildRelayHeaders(cfg, resolved.baseUrl, true),
      body: JSON.stringify({
        model: modelId,
        stream: true,
        temperature: 0.85,
        messages: relayMessages,
      }),
      signal: args.signal,
    });

    if (!res.ok) {
      const raw = await res.text();
      let detail = raw.slice(0, 240);
      try {
        const parsed = JSON.parse(raw);
        detail = parsed?.error?.message || parsed?.message || detail;
      } catch {
        // ignore
      }
      const hint =
        res.status === 404
          ? '（请检查 Base URL 路径与对话模型 ID 是否正确，例如 /v1 vs /api/v1）'
          : '';
      const err: any = new Error(
        formatUpstreamError(
          `HTTP ${res.status}: ${detail} [${modelId} @ ${endpoint}]${hint}`,
          '对话请求失败'
        )
      );
      err.status = res.status;
      throw err;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    // Handle non-streaming JSON fallback gracefully if a relay ignores stream:true
    if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
      const json: any = await res.json();
      if (json?.error) {
        throw new Error(
          formatUpstreamError(json.error?.message || String(json.error), '对话生成失败')
        );
      }
      const msgContent = json?.choices?.[0]?.message?.content;
      const text =
        typeof msgContent === 'string'
          ? msgContent
          : Array.isArray(msgContent)
          ? msgContent.map((b: any) => (typeof b?.text === 'string' ? b.text : '')).join('')
          : '';
      if (text) {
        await onEvent({ type: 'delta', text });
      }
      await onEvent({ type: 'done', model: modelId });
      return { emitted: Boolean(text) };
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error('无法读取对话流式响应。');
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let emitted = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done || args.signal?.aborted) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(':')) continue;
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;

        let parsed: any = null;
        try {
          parsed = JSON.parse(data);
        } catch {
          continue;
        }
        if (parsed?.error) {
          throw new Error(
            formatUpstreamError(parsed.error?.message || String(parsed.error), '对话流出错')
          );
        }
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          emitted = true;
          await onEvent({ type: 'delta', text: delta });
        } else if (Array.isArray(delta)) {
          const text = delta.map((b: any) => (typeof b?.text === 'string' ? b.text : '')).join('');
          if (text) {
            emitted = true;
            await onEvent({ type: 'delta', text });
          }
        }
      }
    }

    // Flush trailing buffered line if any
    const trailing = buffer.trim();
    if (trailing.startsWith('data:')) {
      const data = trailing.slice(5).trim();
      if (data && data !== '[DONE]') {
        try {
          const parsed = JSON.parse(data);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            emitted = true;
            await onEvent({ type: 'delta', text: delta });
          }
        } catch {
          // ignore incomplete trailing JSON
        }
      }
    }

    await onEvent({ type: 'done', model: modelId });
    return { emitted };
  };

  let emittedAny = false;
  try {
    const out = await runRelayStream(resolved.chatModel);
    emittedAny = out.emitted;
  } catch (err: any) {
    if (args.signal?.aborted) return;
    if (
      !emittedAny &&
      resolved.chatModel !== DEFAULT_RELAY_CHAT_MODEL &&
      !isFatalAuthError(err?.status || String(err?.message || ''))
    ) {
      console.warn(
        `[Chat] 对话模型 "${resolved.chatModel}" 调用失败，回退到 ${DEFAULT_RELAY_CHAT_MODEL}:`,
        err?.message || err
      );
      try {
        await runRelayStream(DEFAULT_RELAY_CHAT_MODEL);
        return;
      } catch (fbErr: any) {
        await onEvent({
          type: 'error',
          error: formatUpstreamError(fbErr, '对话生成失败，请检查模型与 API 配置。'),
        });
        return;
      }
    }
    await onEvent({
      type: 'error',
      error: formatUpstreamError(err, '对话生成失败，请检查模型与 API 配置。'),
    });
  }
}
