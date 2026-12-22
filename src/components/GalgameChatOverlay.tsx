import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Square,
  RotateCcw,
  Trash2,
  ScrollText,
  Sparkles,
  Download,
  EyeOff,
  Eye,
  KeyRound,
  X,
  Copy,
  Check,
  Sun,
  Moon,
  UserRoundPen,
  Loader2,
  Play,
} from 'lucide-react';
import type {
  CharacterPersona,
  ChatMessage,
  ExpressionId,
  MotionId,
  StageBackground,
} from '../types/rig';
import { useI18n } from '../i18n/I18nContext';

interface GalgameChatOverlayProps {
  persona: CharacterPersona;
  messages: ChatMessage[];
  activeExpression: ExpressionId;
  activeMotion?: MotionId | null;
  activeDisplayText?: string | null;
  isTyping?: boolean;
  background: StageBackground;
  hasApiKey: boolean;
  isStreaming: boolean;
  isExporting: boolean;
  errorText: string | null;
  onSendMessage: (text: string, opts?: { triggerBounce?: boolean }) => void;
  onStopStreaming: () => void;
  onSkipTyping?: () => void;
  onReplayLast?: () => void;
  onRegenerateLast: () => void;
  onClearChat: () => void;
  onOpenPersonaDrawer: () => void;
  onOpenApiSettings: () => void;
  onExportBundle: () => void;
  onToggleBackground: () => void;
  onDismissError: () => void;
}

export const GalgameChatOverlay: React.FC<GalgameChatOverlayProps> = ({
  persona,
  messages,
  activeExpression,
  activeMotion = null,
  activeDisplayText = null,
  isTyping = false,
  background,
  hasApiKey,
  isStreaming,
  isExporting,
  errorText,
  onSendMessage,
  onStopStreaming,
  onSkipTyping,
  onReplayLast,
  onRegenerateLast,
  onClearChat,
  onOpenPersonaDrawer,
  onOpenApiSettings,
  onExportBundle,
  onToggleBackground,
  onDismissError,
}) => {
  const { t, getExprLabel, getMotionLabel, formatRelativeTime } = useI18n();
  const [input, setInput] = useState('');
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const textViewportRef = useRef<HTMLDivElement>(null);
  const backlogEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const isDark = background === 'ink';

  // Determine the latest character turn & preceding user turn for the visual novel box
  let latestAssistant: ChatMessage | null = null;
  let latestUser: ChatMessage | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (!latestAssistant && messages[i].role === 'assistant') {
      latestAssistant = messages[i];
    } else if (latestAssistant && !latestUser && messages[i].role === 'user') {
      latestUser = messages[i];
      break;
    }
  }
  // If user just sent a message and assistant hasn't produced a turn yet
  if (!latestAssistant && messages.length > 0) {
    latestUser = messages[messages.length - 1].role === 'user' ? messages[messages.length - 1] : null;
  } else if (
    latestAssistant &&
    messages[messages.length - 1]?.role === 'user'
  ) {
    latestUser = messages[messages.length - 1];
  }

  const displayedText =
    activeDisplayText !== null
      ? activeDisplayText
      : latestAssistant
      ? latestAssistant.content
      : persona.greeting || t('chat.defaultGreeting', { name: persona.displayName });
  const isBusySpeaking = isStreaming || isTyping;

  useEffect(() => {
    const el = textViewportRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [displayedText, isStreaming]);

  useEffect(() => {
    if (backlogOpen) {
      backlogEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [backlogOpen, messages.length]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (backlogOpen) setBacklogOpen(false);
        else if (uiHidden) setUiHidden(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [backlogOpen, uiHidden]);

  const handleSubmit = (textOverride?: string, triggerBounce = false) => {
    const content = (textOverride ?? input).trim();
    if (!content || isStreaming) return;
    if (!hasApiKey) {
      onOpenApiSettings();
      return;
    }
    if (!textOverride) setInput('');
    onDismissError();
    onSendMessage(content, { triggerBounce });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1400);
  };

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    onClearChat();
  };

  const chipSurface = isDark
    ? 'bg-[#171B26]/82 border-white/12 text-zinc-100 hover:bg-[#1F2535]/90'
    : 'bg-white/82 border-[#DFD9CE] text-[#2A2825] hover:bg-white';

  const boxSurface = isDark
    ? 'bg-[#141822]/88 border-white/15 text-zinc-100 shadow-[0_20px_60px_rgba(0,0,0,0.48)]'
    : 'bg-[#FFFDF9]/92 border-[#DFD9CE] text-[#1A1917] shadow-[0_18px_48px_rgba(26,25,23,0.14)]';

  const quickActions: Array<{ label: string; prompt: string; bounce?: boolean }> = [
    { label: t('chat.quickGreet'), prompt: t('chat.quickGreetPrompt') },
    { label: t('chat.quickHeadpat'), prompt: t('chat.quickHeadpatPrompt'), bounce: true },
    { label: t('chat.quickIntro'), prompt: t('chat.quickIntroPrompt') },
  ];

  // Hidden HUD mode for pure visual-novel character appreciation
  if (uiHidden) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20">
        <button
          type="button"
          onClick={() => setUiHidden(false)}
          className={`pointer-events-auto absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md shadow-md transition cursor-pointer ${chipSurface}`}
        >
          <Eye className="w-3.5 h-3.5" />
          {t('chat.showUi')}
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* TOP FLOATING HUD */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        {/* Character Identity Pill */}
        <div
          className={`pointer-events-auto inline-flex items-center gap-2 rounded-full border px-3 py-1.5 backdrop-blur-md shadow-sm max-w-[70%] sm:max-w-md ${chipSurface}`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isStreaming ? 'bg-[#E85D2A] animate-pulse' : 'bg-[#16A34A]'
            }`}
          />
          <span className="text-[12.5px] font-bold truncate">{persona.displayName}</span>
          {persona.tagline && (
            <span
              className={`hidden sm:inline text-[11px] truncate ${
                isDark ? 'text-zinc-400' : 'text-[#7A746C]'
              }`}
            >
              · {persona.tagline}
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
              isDark
                ? 'bg-[#254EDB]/35 text-blue-200 border border-blue-400/25'
                : 'bg-[#EEF2FD] text-[#254EDB] border border-[#254EDB]/20'
            }`}
          >
            {getExprLabel(activeExpression)}
            {activeMotion ? ` · ${getMotionLabel(activeMotion)}` : ''}
          </span>
        </div>

        {/* Right Floating Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap justify-end">
          <button
            type="button"
            data-testid="chat-backlog-btn"
            onClick={() => setBacklogOpen(true)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md shadow-xs transition cursor-pointer ${chipSurface}`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('chat.backlog')}</span>
            {messages.length > 0 && (
              <span className="font-mono-num text-[10px] opacity-75">{messages.length}</span>
            )}
          </button>

          <button
            type="button"
            data-testid="chat-persona-btn"
            onClick={onOpenPersonaDrawer}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md shadow-xs transition cursor-pointer ${chipSurface}`}
          >
            <UserRoundPen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('chat.personaBtn')}</span>
          </button>

          <button
            type="button"
            data-testid="chat-export-btn"
            onClick={onExportBundle}
            disabled={isExporting}
            title={t('chat.exportMemoryTitle')}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md shadow-xs transition cursor-pointer disabled:opacity-50 ${chipSurface}`}
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">{t('chat.exportMemory')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleBackground}
            title={t('chat.toggleTheme')}
            className={`inline-flex items-center justify-center rounded-full border p-1.5 backdrop-blur-md shadow-xs transition cursor-pointer ${chipSurface}`}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setUiHidden(true)}
            title={t('chat.hideUi')}
            className={`inline-flex items-center justify-center rounded-full border p-1.5 backdrop-blur-md shadow-xs transition cursor-pointer ${chipSurface}`}
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* BOTTOM CENTERED GALGAME DIALOGUE BOX */}
      <div className="w-full max-w-[820px] mx-auto pointer-events-auto relative mt-auto pt-6">
        {/* Nameplate Tab overlapping top-left of dialogue box */}
        <div className="flex items-end justify-between px-3 sm:px-5 -mb-[1px] relative z-10">
          <div
            className={`inline-flex items-center gap-2 rounded-t-xl border border-b-0 px-4 py-1.5 backdrop-blur-xl ${
              isDark
                ? 'bg-[#1A2030]/94 border-white/15 text-white'
                : 'bg-[#FFFDF9]/96 border-[#DFD9CE] text-[#1A1917]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E85D2A]" />
            <span className="text-[13.5px] font-bold tracking-wide">{persona.displayName}</span>
            {isBusySpeaking && (
              <span className="text-[10px] font-medium text-[#E85D2A] animate-pulse">
                {t('chat.speaking')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 pb-1">
            {messages.length > 0 && !isBusySpeaking && (
              <>
                {latestAssistant && onReplayLast && (
                  <button
                    type="button"
                    data-testid="chat-replay-btn"
                    onClick={onReplayLast}
                    title={t('chat.replay')}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-medium backdrop-blur-md transition cursor-pointer ${chipSurface}`}
                  >
                    <Play className="w-3 h-3" />
                    <span className="hidden sm:inline">{t('chat.replay')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRegenerateLast}
                  title={t('chat.regenerate')}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-medium backdrop-blur-md transition cursor-pointer ${chipSurface}`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="hidden sm:inline">{t('chat.regenerate')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearClick}
                  title={confirmClear ? t('chat.clearConfirm') : t('chat.clear')}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-medium backdrop-blur-md transition cursor-pointer ${
                    confirmClear
                      ? 'border-[#DC2626] bg-[#DC2626] text-white'
                      : chipSurface
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                  <span className="hidden sm:inline">
                    {confirmClear ? t('chat.clearConfirm') : t('chat.clear')}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Main Glass Dialogue Panel */}
        <div
          data-testid="galgame-dialogue-box"
          className={`rounded-2xl rounded-tl-sm border backdrop-blur-xl px-4 sm:px-6 pt-3.5 pb-3.5 space-y-2.5 ${boxSurface}`}
        >
          {/* Subtle recap of user's latest line */}
          {latestUser && (
            <div
              className={`text-[11px] truncate flex items-center gap-1.5 pb-1 border-b ${
                isDark ? 'text-zinc-400 border-white/8' : 'text-[#7A746C] border-[#EFEBE2]'
              }`}
            >
              <span className="font-semibold shrink-0">{t('chat.you')}:</span>
              <span className="truncate">{latestUser.content}</span>
            </div>
          )}

          {/* Character Spoken Line Viewport (click while typing to skip to full text) */}
          <div
            ref={textViewportRef}
            onClick={() => {
              if (isTyping && onSkipTyping) onSkipTyping();
            }}
            className={`min-h-[60px] max-h-[140px] sm:max-h-[156px] overflow-y-auto atelier-scroll pr-1 ${
              isTyping ? 'cursor-pointer' : ''
            }`}
          >
            <p
              className={`text-[14.5px] sm:text-[15.5px] leading-[1.75] whitespace-pre-wrap break-words ${
                isDark ? 'text-zinc-50' : 'text-[#1F1D1A]'
              }`}
            >
              {displayedText || (isBusySpeaking ? '…' : '')}
              {isBusySpeaking && (
                <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-[#E85D2A] animate-pulse rounded-xs" />
              )}
            </p>
            {isTyping && !isStreaming && (
              <div
                className={`text-[10px] mt-1 text-right opacity-70 ${
                  isDark ? 'text-zinc-400' : 'text-[#7A746C]'
                }`}
              >
                {t('chat.skipHint')}
              </div>
            )}
          </div>

          {/* Inline Error Banner */}
          {errorText && (
            <div className="rounded-xl border border-[#E85D2A]/35 bg-[#E85D2A]/12 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-[#C2471B]">
              <span className="line-clamp-2">{errorText}</span>
              <button
                type="button"
                onClick={onDismissError}
                className="p-0.5 rounded hover:bg-black/5 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Missing API Key Hint */}
          {!hasApiKey && (
            <div
              className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-[11.5px] ${
                isDark
                  ? 'border-blue-400/25 bg-[#254EDB]/20 text-blue-100'
                  : 'border-[#254EDB]/25 bg-[#EEF2FD] text-[#1E3A8A]'
              }`}
            >
              <span>{t('chat.needApiKey')}</span>
              <button
                type="button"
                onClick={onOpenApiSettings}
                className="inline-flex items-center gap-1 rounded-lg bg-[#254EDB] hover:bg-[#1D40BC] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer shrink-0"
              >
                <KeyRound className="w-3 h-3" />
                {t('header.apiSettings')}
              </button>
            </div>
          )}

          {/* Contextual Galgame Quick-Reply Choices (3 options generated by the character after each reply) */}
          {!isBusySpeaking &&
            messages.length > 0 &&
            messages[messages.length - 1]?.role === 'assistant' &&
            latestAssistant?.choices &&
            latestAssistant.choices.length > 0 && (
              <div
                data-testid="chat-reply-choices"
                className="flex flex-wrap items-center gap-1.5 pt-0.5"
              >
                {latestAssistant.choices.slice(0, 3).map((choice, idx) => {
                  const isTouchAction = /摸摸头|摸头|抱抱|headpat|pat\s+your\s+head|頭をなでる|なでる/i.test(
                    choice
                  );
                  return (
                    <button
                      key={`${latestAssistant!.id}-choice-${idx}`}
                      type="button"
                      data-testid={`chat-reply-choice-${idx}`}
                      onClick={() => handleSubmit(choice, isTouchAction)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-left text-[12px] font-medium leading-snug transition cursor-pointer ${
                        isDark
                          ? 'border-blue-400/25 bg-[#1F273B]/80 hover:bg-[#254EDB]/35 hover:border-blue-400/55 text-zinc-100'
                          : 'border-[#D9E0F5] bg-[#F5F7FE] hover:bg-[#E8EEFC] hover:border-[#254EDB]/45 text-[#1E3A8A]'
                      }`}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-4 h-4 rounded-md text-[10px] font-mono-num font-bold shrink-0 ${
                          isDark
                            ? 'bg-white/10 text-blue-200'
                            : 'bg-[#254EDB]/12 text-[#254EDB]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span>{choice}</span>
                    </button>
                  );
                })}
              </div>
            )}

          {/* Quick Interaction Chips (shown when chat is empty) */}
          {messages.length === 0 && !isBusySpeaking && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              {quickActions.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => handleSubmit(act.prompt, Boolean(act.bounce))}
                  className={`rounded-full border px-3 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isDark
                      ? 'border-white/15 bg-white/6 hover:bg-white/12 text-zinc-200'
                      : 'border-[#DFD9CE] bg-[#F5F2EB] hover:bg-[#EAE4D9] text-[#3B3834]'
                  }`}
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}

          {/* Input Composer */}
          <div className="flex items-end gap-2 pt-0.5">
            <textarea
              ref={inputRef}
              rows={1}
              data-testid="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={t('chat.inputPlaceholder', { name: persona.displayName })}
              className={`flex-1 max-h-24 resize-none rounded-xl border px-3.5 py-2.5 text-[13px] leading-snug focus:outline-none transition ${
                isDark
                  ? 'border-white/15 bg-black/30 text-white placeholder:text-zinc-500 focus:border-[#60A5FA]'
                  : 'border-[#DCD6C9] bg-[#F7F4EE] text-[#1A1917] placeholder:text-[#968F84] focus:border-[#254EDB] focus:bg-white'
              }`}
            />
            {isStreaming ? (
              <button
                type="button"
                data-testid="chat-stop-btn"
                onClick={onStopStreaming}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-sm shrink-0 transition cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">{t('chat.stop')}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="chat-send-btn"
                onClick={() => handleSubmit()}
                disabled={!input.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#254EDB] hover:bg-[#1D40BC] disabled:opacity-45 px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-sm shrink-0 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('chat.send')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SLIDE-OVER BACKLOG DRAWER */}
      {backlogOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex justify-end bg-[#1A1917]/35 backdrop-blur-xs"
          onClick={() => setBacklogOpen(false)}
        >
          <div
            data-testid="chat-backlog-drawer"
            className="w-full sm:w-[420px] max-w-[94vw] h-full bg-[#FAF8F4] sm:border-l border-[#DFD9CE] shadow-2xl flex flex-col text-[#1A1917]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#E5E0D6] bg-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ScrollText className="w-4 h-4 text-[#254EDB] shrink-0" />
                <h3 className="text-sm font-bold truncate">
                  {t('chat.backlogTitle', { name: persona.displayName })}
                </h3>
                <span className="font-mono-num text-[10.5px] rounded bg-[#EEF2FD] text-[#254EDB] px-1.5 py-0.5 font-semibold">
                  {messages.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBacklogOpen(false)}
                className="p-1.5 rounded-lg text-[#7A746C] hover:text-[#1A1917] hover:bg-[#EFECE4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto atelier-scroll p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="text-center py-12 text-xs text-[#8C867D] space-y-2">
                  <Sparkles className="w-6 h-6 mx-auto text-[#C4BEB3]" />
                  <p>{t('chat.backlogEmpty')}</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isUser
                          ? 'bg-[#EEF2FD]/70 border-[#254EDB]/20 ml-6'
                          : 'bg-white border-[#E5E0D6] mr-4'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`text-[11px] font-bold ${
                              isUser ? 'text-[#254EDB]' : 'text-[#E85D2A]'
                            }`}
                          >
                            {isUser ? t('chat.you') : persona.displayName}
                          </span>
                          {!isUser && msg.expression && (
                            <span className="rounded bg-[#F4F1EA] border border-[#E5E0D6] px-1.5 py-0.2 text-[9.5px] font-medium text-[#6D675F]">
                              {getExprLabel(msg.expression)}
                            </span>
                          )}
                          <span className="text-[10px] text-[#9B958B] font-mono-num">
                            {formatRelativeTime(msg.timestamp)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="p-1 rounded hover:bg-black/5 text-[#8C867D] hover:text-[#1A1917] cursor-pointer"
                          title={t('chat.copy')}
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3 text-[#16A34A]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                      <p className="text-[12.5px] leading-relaxed text-[#2A2825] whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    </div>
                  );
                })
              )}
              <div ref={backlogEndRef} />
            </div>

            {messages.length > 0 && (
              <div className="px-4 py-3 border-t border-[#E5E0D6] bg-white flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleClearClick}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    confirmClear
                      ? 'border-[#DC2626] bg-[#DC2626] text-white'
                      : 'border-[#DFD9CE] bg-white text-[#66615B] hover:border-[#DC2626]/50 hover:text-[#DC2626]'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {confirmClear ? t('chat.clearConfirm') : t('chat.clear')}
                </button>
                <button
                  type="button"
                  onClick={onExportBundle}
                  disabled={isExporting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#254EDB] hover:bg-[#1D40BC] disabled:opacity-50 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  {isExporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {t('chat.exportMemory')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
