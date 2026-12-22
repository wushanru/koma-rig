import React, { useState } from 'react';
import {
  Sparkles,
  RotateCcw,
  MessageSquareHeart,
  Loader2,
  Check,
  X,
  FileText,
} from 'lucide-react';
import type { CharacterPersona, ExpressionId } from '../types/rig';
import { EXPRESSION_PRESETS } from '../engine/presets';
import {
  extractMetaFromProfileText,
  formatPersonaProfileText,
  getBlankPersonaTemplate,
} from '../engine/defaultPersonas';
import { useI18n } from '../i18n/I18nContext';

interface PersonaEditorPanelProps {
  persona: CharacterPersona;
  messageCount: number;
  hasApiKey: boolean;
  isGenerating: boolean;
  savedIndicator?: boolean;
  showEnterChatCta?: boolean;
  onChange: (next: CharacterPersona) => void;
  onGenerateFromImage: (extraPrompt?: string) => void;
  onResetDefault: () => void;
  onEnterChatMode?: () => void;
  onOpenApiSettings?: () => void;
  onClose?: () => void;
  className?: string;
}

const QUICK_TRAITS: Record<'zh' | 'en' | 'ja', string[]> = {
  zh: ['傲娇', '温柔', '毒舌', '腹黑', '元气', '害羞', '三无', '古风'],
  en: ['Tsundere', 'Gentle', 'Sassy', 'Cheerful', 'Shy', 'Cool', 'Teasing', 'Poetic'],
  ja: ['ツンデレ', '優しい', '毒舌', '小悪魔', '元気', '照れ屋', 'クーデレ', '和風'],
};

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
  const { locale, t, getExprLabel } = useI18n();
  const [extraPrompt, setExtraPrompt] = useState('');

  const profileValue =
    typeof persona.profileText === 'string'
      ? persona.profileText
      : formatPersonaProfileText(persona, locale);

  const patch = <K extends keyof CharacterPersona>(key: K, value: CharacterPersona[K]) => {
    onChange({
      ...persona,
      [key]: value,
      updatedAt: Date.now(),
    });
  };

  const handleProfileTextChange = (nextText: string) => {
    const meta = extractMetaFromProfileText(nextText, {
      tagline: persona.tagline,
      userCallName: persona.userCallName,
      greeting: persona.greeting,
    });
    onChange({
      ...persona,
      profileText: nextText,
      tagline: meta.tagline,
      userCallName: meta.userCallName,
      greeting: meta.greeting,
      updatedAt: Date.now(),
    });
  };

  const handleInsertTemplate = () => {
    const template = getBlankPersonaTemplate(locale);
    const nextText = profileValue.trim()
      ? `${profileValue.trimEnd()}\n\n${template}`
      : template;
    handleProfileTextChange(nextText);
  };

  const handleToggleTrait = (trait: string) => {
    const sep = locale === 'en' ? ', ' : '、';
    const current = extraPrompt.trim();
    if (!current) {
      setExtraPrompt(trait);
      return;
    }
    const parts = current
      .split(/[、,，\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.includes(trait)) {
      setExtraPrompt(parts.filter((p) => p !== trait).join(sep));
    } else {
      setExtraPrompt([...parts, trait].join(sep));
    }
  };

  const traits = QUICK_TRAITS[locale] || QUICK_TRAITS.zh;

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

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto atelier-scroll p-3 space-y-3 flex flex-col">
        {/* AI Generate Persona From Portrait Card (with Extra Requirements) */}
        <section className="rounded-xl border border-[#254EDB]/25 bg-gradient-to-br from-[#EEF2FD]/85 via-[#F6F3FF]/85 to-[#FFF3F4]/85 p-3 space-y-2.5 shrink-0">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#1E3A8A]">
              {t('persona.extraPromptLabel')}
            </span>
            <textarea
              rows={2}
              data-testid="persona-extra-prompt-input"
              value={extraPrompt}
              onChange={(e) => setExtraPrompt(e.target.value)}
              placeholder={t('persona.extraPromptPh')}
              className="w-full resize-none rounded-lg border border-[#CBD5F5] bg-white/90 px-2.5 py-1.5 text-xs leading-relaxed text-[#1A1917] placeholder:text-[#8E94A8] focus:border-[#254EDB] focus:bg-white focus:outline-none"
            />
          </label>

          {/* Quick trait chips */}
          <div className="flex flex-wrap gap-1">
            {traits.map((trait) => {
              const selected = extraPrompt
                .split(/[、,，\n]+/)
                .map((s) => s.trim())
                .includes(trait);
              return (
                <button
                  key={trait}
                  type="button"
                  onClick={() => handleToggleTrait(trait)}
                  className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition cursor-pointer ${
                    selected
                      ? 'border-[#254EDB] bg-[#254EDB] text-white shadow-xs'
                      : 'border-[#D5DCF5] bg-white/80 text-[#3B4A7D] hover:border-[#254EDB]/50'
                  }`}
                >
                  {trait}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="persona-ai-generate-btn"
            onClick={() => {
              if (!hasApiKey && onOpenApiSettings) {
                onOpenApiSettings();
                return;
              }
              onGenerateFromImage(extraPrompt.trim() || undefined);
            }}
            disabled={isGenerating}
            className="w-full rounded-xl bg-[#254EDB] hover:bg-[#1D40BC] px-3.5 py-2 flex items-center justify-center gap-2 text-[12px] font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t('persona.generating')}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{hasApiKey ? t('persona.aiGenerate') : t('persona.aiGenerateNeedKey')}</span>
              </>
            )}
          </button>
        </section>

        {/* Basic Info: Character Name + Greeting Expression */}
        <section className="rounded-xl border border-[#E5E0D6] bg-white p-3 space-y-2.5 shadow-[0_1px_2px_rgba(26,25,23,0.03)] shrink-0">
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
        </section>

        {/* Unified OC Profile Sheet Textarea */}
        <section className="rounded-xl border border-[#E5E0D6] bg-white p-3 space-y-2 shadow-[0_1px_2px_rgba(26,25,23,0.03)] flex-1 flex flex-col min-h-[280px]">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11.5px] font-semibold text-[#1A1917]">
              {t('persona.profileTextLabel')}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono-num text-[#9B958B]">
                {t('persona.charCount', { count: profileValue.length })}
              </span>
              <button
                type="button"
                data-testid="persona-insert-template-btn"
                onClick={handleInsertTemplate}
                title={t('persona.insertTemplateTitle')}
                className="inline-flex items-center gap-1 rounded-md border border-[#DFD9CE] bg-[#FAF8F4] hover:border-[#254EDB]/45 hover:text-[#254EDB] px-2 py-0.5 text-[10.5px] font-medium text-[#4C4843] transition cursor-pointer"
              >
                <FileText className="w-3 h-3" />
                {t('persona.insertTemplate')}
              </button>
            </div>
          </div>

          <textarea
            data-testid="persona-profile-textarea"
            value={profileValue}
            onChange={(e) => handleProfileTextChange(e.target.value)}
            placeholder={t('persona.profileTextPh')}
            className="flex-1 min-h-[230px] w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-3 py-2.5 text-xs leading-[1.7] text-[#1A1917] placeholder:text-[#968F84] focus:border-[#254EDB] focus:bg-white focus:outline-none atelier-scroll"
          />
        </section>

        <p className="text-[10.5px] text-[#7A746C] px-1 leading-relaxed shrink-0">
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
