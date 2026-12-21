import React, { useState } from 'react';
import {
  Sparkles,
  RotateCcw,
  MessageSquareHeart,
  Loader2,
  ChevronDown,
  ChevronUp,
  Check,
  X,
} from 'lucide-react';
import type { CharacterPersona, ExpressionId } from '../types/rig';
import { EXPRESSION_PRESETS } from '../engine/presets';
import { useI18n } from '../i18n/I18nContext';

interface PersonaEditorPanelProps {
  persona: CharacterPersona;
  messageCount: number;
  hasApiKey: boolean;
  isGenerating: boolean;
  savedIndicator?: boolean;
  showEnterChatCta?: boolean;
  onChange: (next: CharacterPersona) => void;
  onGenerateFromImage: () => void;
  onResetDefault: () => void;
  onEnterChatMode?: () => void;
  onOpenApiSettings?: () => void;
  onClose?: () => void;
  className?: string;
}

export const PersonaEditorPanel: React.FC<PersonaEditorPanelProps> = ({
  persona,
  messageCount,
  hasApiKey,
  isGenerating,
  savedIndicator = false,
  showEnterChatCta = true,
  onChange,
  onGenerateFromImage,
  onResetDefault,
  onEnterChatMode,
  onOpenApiSettings,
  onClose,
  className,
}) => {
  const { t, getExprLabel } = useI18n();
  const [showSample, setShowSample] = useState(Boolean(persona.sampleDialogue));

  const patch = <K extends keyof CharacterPersona>(key: K, value: CharacterPersona[K]) => {
    onChange({
      ...persona,
      [key]: value,
      updatedAt: Date.now(),
    });
  };

  return (
    <div
      className={
        className || 'flex-1 min-h-0 flex flex-col bg-[#FAF8F4] text-[#1A1917]'
      }
    >
      {/* Top Action Strip */}
      <div className="px-3.5 py-2.5 border-b border-[#E4DFD5] bg-white/80 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FD] border border-[#254EDB]/20 px-2 py-0.5 text-[10.5px] font-semibold text-[#254EDB] shrink-0">
            <MessageSquareHeart className="w-3 h-3" />
            {t('persona.memoryCount', { count: messageCount })}
          </span>
          {savedIndicator && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#16A34A] whitespace-nowrap">
              <Check className="w-3 h-3" />
              {t('persona.saved')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onResetDefault}
            title={t('persona.resetTitle')}
            className="inline-flex items-center gap-1 rounded-md border border-[#DFD9CE] bg-white hover:border-[#254EDB]/40 hover:text-[#254EDB] px-2 py-1 text-[10.5px] font-medium text-[#5D5851] transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {t('persona.reset')}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('mobile.close')}
              className="p-1.5 rounded-md border border-[#DFD9CE] bg-white text-[#66615B] hover:text-[#1A1917] transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Form */}
      <div className="flex-1 overflow-y-auto atelier-scroll p-3 space-y-3">
        {/* AI Generate Persona From Portrait Button */}
        <button
          type="button"
          data-testid="persona-ai-generate-btn"
          onClick={() => {
            if (!hasApiKey && onOpenApiSettings) {
              onOpenApiSettings();
              return;
            }
            onGenerateFromImage();
          }}
          disabled={isGenerating}
          className="w-full rounded-xl border border-[#254EDB]/30 bg-gradient-to-r from-[#EEF2FD] via-[#F5F3FF] to-[#FFF1F2] hover:border-[#254EDB]/60 px-3.5 py-2.5 flex items-center justify-center gap-2 text-[12px] font-semibold text-[#1E3A8A] shadow-xs transition cursor-pointer disabled:opacity-60"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#254EDB]" />
              <span>{t('persona.generating')}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5 text-[#254EDB]" />
              <span>{hasApiKey ? t('persona.aiGenerate') : t('persona.aiGenerateNeedKey')}</span>
            </>
          )}
        </button>

        {/* Identity Card */}
        <section className="rounded-xl border border-[#E5E0D6] bg-white p-3 space-y-2.5 shadow-[0_1px_2px_rgba(26,25,23,0.03)]">
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#4C4843]">
                {t('persona.displayName')}
              </span>
              <input
                type="text"
                value={persona.displayName}
                onChange={(e) => patch('displayName', e.target.value)}
                placeholder={t('persona.displayNamePh')}
                className="w-full rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#4C4843]">
                {t('persona.userCallName')}
              </span>
              <input
                type="text"
                value={persona.userCallName}
                onChange={(e) => patch('userCallName', e.target.value)}
                placeholder={t('persona.userCallNamePh')}
                className="w-full rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#4C4843]">
              {t('persona.tagline')}
            </span>
            <input
              type="text"
              value={persona.tagline}
              onChange={(e) => patch('tagline', e.target.value)}
              placeholder={t('persona.taglinePh')}
              className="w-full rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
            />
          </label>
        </section>

        {/* Character Soul Card */}
        <section className="rounded-xl border border-[#E5E0D6] bg-white p-3 space-y-2.5 shadow-[0_1px_2px_rgba(26,25,23,0.03)]">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#4C4843]">
              {t('persona.personality')}
            </span>
            <textarea
              rows={3}
              value={persona.personality}
              onChange={(e) => patch('personality', e.target.value)}
              placeholder={t('persona.personalityPh')}
              className="w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs leading-relaxed text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#4C4843]">
              {t('persona.speakingStyle')}
            </span>
            <textarea
              rows={2}
              value={persona.speakingStyle}
              onChange={(e) => patch('speakingStyle', e.target.value)}
              placeholder={t('persona.speakingStylePh')}
              className="w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs leading-relaxed text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#4C4843]">
              {t('persona.backstory')}
            </span>
            <textarea
              rows={2}
              value={persona.backstory}
              onChange={(e) => patch('backstory', e.target.value)}
              placeholder={t('persona.backstoryPh')}
              className="w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs leading-relaxed text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
            />
          </label>
        </section>

        {/* Opening Line & Expression Card */}
        <section className="rounded-xl border border-[#E5E0D6] bg-white p-3 space-y-2.5 shadow-[0_1px_2px_rgba(26,25,23,0.03)]">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#4C4843]">
              {t('persona.greeting')}
            </span>
            <textarea
              rows={2}
              value={persona.greeting}
              onChange={(e) => patch('greeting', e.target.value)}
              placeholder={t('persona.greetingPh')}
              className="w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs leading-relaxed text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#4C4843] block">
              {t('persona.greetingExpr')}
            </span>
            <div className="flex flex-wrap gap-1">
              {EXPRESSION_PRESETS.map((expr) => {
                const active = (persona.greetingExpression || 'normal') === expr.id;
                return (
                  <button
                    key={expr.id}
                    type="button"
                    onClick={() => patch('greetingExpression', expr.id as ExpressionId)}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[#254EDB] text-white shadow-xs'
                        : 'bg-[#F4F1EA] text-[#4C4843] hover:bg-[#E7E2D7]'
                    }`}
                  >
                    {getExprLabel(expr.id)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Sample Dialogue */}
          <div className="pt-1 border-t border-[#F0ECE3]">
            <button
              type="button"
              onClick={() => setShowSample((v) => !v)}
              className="w-full py-1 flex items-center justify-between text-[11px] font-semibold text-[#5D5851] hover:text-[#1A1917] cursor-pointer"
            >
              <span>{t('persona.sampleDialogue')}</span>
              {showSample ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            {showSample && (
              <textarea
                rows={3}
                value={persona.sampleDialogue || ''}
                onChange={(e) => patch('sampleDialogue', e.target.value)}
                placeholder={t('persona.sampleDialoguePh')}
                className="mt-1.5 w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs leading-relaxed text-[#1A1917] focus:border-[#254EDB] focus:bg-white focus:outline-none"
              />
            )}
          </div>
        </section>

        <p className="text-[10.5px] text-[#7A746C] px-1 leading-relaxed">
          {t('persona.exportHint')}
        </p>
      </div>

      {/* Bottom Primary CTA in Studio Mode */}
      {showEnterChatCta && onEnterChatMode && (
        <div className="p-3 border-t border-[#E4DFD5] bg-white shrink-0">
          <button
            type="button"
            data-testid="persona-enter-chat-btn"
            onClick={onEnterChatMode}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#254EDB] hover:bg-[#1D40BC] px-4 py-2.5 text-[12.5px] font-semibold text-white shadow-sm transition cursor-pointer"
          >
            <MessageSquareHeart className="w-4 h-4" />
            {t('persona.enterChat')}
          </button>
        </div>
      )}
    </div>
  );
};
