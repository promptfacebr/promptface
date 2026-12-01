import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload, Trash2, ShieldAlert, ArrowRight, Cpu, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  deleteFace,
  getVisualProfile,
  listFaces,
  saveVisualProfile,
  uploadFace,
  type FaceItem,
} from '../lib/db';
import type { VisualProfileData } from '../shared/rules';
import { CREDIT_COSTS } from '../shared/rules';
import {
  DEFAULT_PREFERRED_AI_MODEL,
  PREFERRED_AI_MODELS,
  canUseProModel,
  getAllowedPreferredModels,
  getPreferredAiModelOption,
  normalizePreferredAiModel,
} from '../shared/aiModels';
import {
  DEFAULT_ABSTRACT_AVATARS,
  resolveProfileAvatarDisplay,
} from '../shared/defaultAvatars';
import {
  hasVisualProfileChanges,
  type VisualProfileSyncStatus,
} from '../shared/generationStatus';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { ExpandableTextField } from '../components/ExpandableTextField';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { MediaCardSkeletonGrid } from '../components/CardSkeleton';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { AnimatedCheckmark, TaskSuccessFeedback } from '../components/TaskSuccessFeedback';

const EMPTY_PROFILE: VisualProfileData = {
  eyeColor: '',
  hairColorStyle: '',
  hairType: '',
  beardMustache: '',
  skinTone: '',
  facialFeatures: '',
  heightBodyType: '',
  otherCharacteristics: '',
  preferredModel: DEFAULT_PREFERRED_AI_MODEL,
};

// Os 8 campos de texto do formulário; a completude soma eles + 1 foto (9 itens).
const PROFILE_TEXT_FIELDS: (keyof VisualProfileData)[] = [
  'eyeColor',
  'hairColorStyle',
  'hairType',
  'beardMustache',
  'skinTone',
  'facialFeatures',
  'heightBodyType',
  'otherCharacteristics',
];

export function VisualProfilePage() {
  const { user, getMediaUrl, refreshUser } = useAuth();
  const { addToast } = useToast();
  const [faces, setFaces] = useState<FaceItem[]>([]);
  const [profile, setProfile] = useState<VisualProfileData>(() => ({
    ...EMPTY_PROFILE,
    preferredModel: normalizePreferredAiModel(user?.preferredModel),
  }));
  const [baselineProfile, setBaselineProfile] = useState<VisualProfileData | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadSuccessPulse, setUploadSuccessPulse] = useState(false);
  const [deletingFaceId, setDeletingFaceId] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [hasExplicitSave, setHasExplicitSave] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string; title?: string } | null>(null);

  // O Pro custa 20 créditos por foto: sem saldo para 1 foto Pro, ele nem
  // aparece como escolha — e quem já tinha ele salvo volta para 'auto'.
  const canUsePro = canUseProModel(user?.credits);
  const planAllowedModelIds = getAllowedPreferredModels(user?.planId ?? 'free_trial');
  const allowedModelIds = planAllowedModelIds.filter(
    (id) => id !== 'gemini-nano-banana-pro' || canUsePro
  );
  const rawPreferredModel = normalizePreferredAiModel(profile.preferredModel);
  const effectivePreferredModel = allowedModelIds.includes(rawPreferredModel)
    ? rawPreferredModel
    : 'auto';
  const proWasCoerced =
    rawPreferredModel === 'gemini-nano-banana-pro' &&
    effectivePreferredModel !== 'gemini-nano-banana-pro';
  const selectedModelOption = getPreferredAiModelOption(effectivePreferredModel);
  const filledTextFields = PROFILE_TEXT_FIELDS.filter(
    (key) => String(profile[key] ?? '').trim() !== ''
  ).length;
  const hasReferencePhoto = faces.length > 0;
  const completedItems = filledTextFields + (hasReferencePhoto ? 1 : 0);
  const completionPercent = Math.round((completedItems / 9) * 100);
  const avatarDisplay = resolveProfileAvatarDisplay({
    faces,
    seed: user?.id || user?.email,
    getMediaUrl,
  });

  const isDirty = hasVisualProfileChanges(profile, baselineProfile);
  const syncStatus: VisualProfileSyncStatus = loading
    ? 'loading'
    : savingProfile
      ? 'saving'
      : saveFailed
        ? 'error'
        : isDirty
          ? 'dirty'
          : hasExplicitSave || baselineProfile !== null
            ? 'saved'
            : 'idle';

  const loadData = async () => {
    try {
      const [{ profile: savedProfile, preferredModel }, loadedFaces] = await Promise.all([
        getVisualProfile(),
        listFaces(),
      ]);
      const resolvedModel = normalizePreferredAiModel(
        savedProfile?.preferredModel ?? preferredModel ?? user?.preferredModel
      );
      const hydrated: VisualProfileData = {
        ...EMPTY_PROFILE,
        ...(savedProfile || {}),
        preferredModel: resolvedModel,
      };
      setProfile(hydrated);
      setBaselineProfile(hydrated);
      setFaces(loadedFaces);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUploadFace = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFeedback(null);
    if (!consentAccepted) {
      setFeedback({
        type: 'err',
        text: 'Marque a caixa de consentimento explícito antes de enviar sua foto.',
      });
      return;
    }

    setUploading(true);
    setUploadSuccessPulse(false);
    try {
      const face = await uploadFace(file, consentAccepted);
      setFaces((prev) => [face, ...prev]);
      setUploadSuccessPulse(true);
      window.setTimeout(() => setUploadSuccessPulse(false), 1800);
      setFeedback({
        type: 'ok',
        title: 'Foto de referência enviada!',
        text: 'Sua foto de referência foi validada e salva de forma privada na sua conta.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao processar a foto.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteFace = async (id: string) => {
    setFeedback(null);
    setDeletingFaceId(id);
    try {
      await deleteFace(id);
      setFaces((prev) => prev.filter((f) => f.id !== id));
      setFeedback({
        type: 'ok',
        title: 'Foto removida',
        text: 'Foto removida permanentemente dos nossos servidores.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível excluir a foto.',
      });
    } finally {
      setDeletingFaceId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSaveFailed(false);
    setFeedback(null);
    try {
      // Salva o modelo efetivo (não o bruto): se o Pro estava salvo mas o
      // saldo não cobre 1 foto Pro, ele volta para 'auto' em vez de ficar
      // travado no perfil.
      const profileToSave = { ...profile, preferredModel: effectivePreferredModel };
      await saveVisualProfile(profileToSave);
      await refreshUser();
      setProfile(profileToSave);
      setBaselineProfile(profileToSave);
      setHasExplicitSave(true);
      setLastSavedAt(
        new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      );
      setFeedback({
        type: 'ok',
        title: 'Perfil Visual salvo com sucesso!',
        text: proWasCoerced
          ? `Preferência definida para ${selectedModelOption.label}. O PromptFace Ultra HD precisa de pelo menos ${CREDIT_COSTS.generate_pro} créditos, então a qualidade voltou para Automático até você recarregar.`
          : `Preferência definida para ${selectedModelOption.label}. Suas características foram sincronizadas.`,
      });
      addToast({
        variant: 'success',
        title: 'Preferências salvas',
        description: proWasCoerced
          ? `Qualidade preferida definida para ${selectedModelOption.label}. O PromptFace Ultra HD volta a ficar disponível quando seu saldo chegar a ${CREDIT_COSTS.generate_pro} créditos.`
          : `Qualidade preferida definida para ${selectedModelOption.label}.`,
      });
    } catch (err) {
      setSaveFailed(true);
      setFeedback({
        type: 'err',
        text:
          err instanceof Error ? err.message : 'Não foi possível salvar o Perfil Visual.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
        <div className="flex items-start sm:items-center gap-4">
          <ProfileAvatar
            faces={faces}
            seed={user?.id || user?.email}
            getMediaUrl={getMediaUrl}
            size="lg"
          />
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
              Privado por padrão · LGPD
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white">
              Meu Perfil Visual
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-700 dark:text-[#A1A1AA] max-w-2xl">
              {avatarDisplay.isDefault
                ? `${avatarDisplay.label} em uso automaticamente até você enviar uma foto do seu rosto.`
                : 'Sua foto de referência facial ativa está pronta para preservar sua identidade em cada criação.'}
            </p>
          </div>
        </div>
        {faces.length > 0 && (
          <Link
            to="/criar"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white whitespace-nowrap shrink-0"
          >
            Ir para Criar Foto
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {feedback && (
        feedback.type === 'ok' ? (
          <TaskSuccessFeedback
            title={feedback.title || 'Atualização concluída'}
            description={feedback.text}
            onDismiss={() => setFeedback(null)}
            testId="visual-profile-success-feedback"
          />
        ) : (
          <div
            role="status"
            className="rounded-xl px-4 py-3 text-sm border flex items-center gap-2.5 bg-red-50 border-red-600/45 text-red-950 dark:bg-red-950/40 dark:border-red-500/40 dark:text-red-200"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{feedback.text}</span>
          </div>
        )
      )}

      {/* Photo Upload + Guidelines */}
      <section className="rounded-2xl border border-slate-300 pf-card-surface dark:border-white/10 p-6 sm:p-8 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Orientações para melhor preservação facial
            </h2>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-[#A1A1AA]">
              <li>· Boa iluminação natural ou frontal sem sombras duras</li>
              <li>· Rosto bem visível e centralizado</li>
              <li>· Preferencialmente sem filtros de redes sociais</li>
              <li>· Evitar óculos escuros, bonés ou objetos cobrindo o rosto</li>
              <li>· Evitar fotos desfocadas ou em baixa resolução</li>
              <li>· Se possível, envie fotos frontais e em diferentes ângulos</li>
            </ul>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-300 bg-slate-100 dark:border-white/10 dark:bg-[#08080C] cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-1 h-4 w-4 rounded accent-[#7C3AED]"
              />
              <span className="text-xs sm:text-sm text-slate-800 dark:text-[#A1A1AA] leading-relaxed">
                Confirmo que esta foto é exclusivamente do meu próprio rosto (ou possuo autorização expressa), concordo com o processamento para geração de imagens conforme a{' '}
                <Link to="/lgpd" className="text-violet-700 dark:text-[#8B5CF6] underline">
                  LGPD
                </Link>{' '}
                e sei que minhas referências nunca são públicas nem usadas para treinar modelos.
              </span>
            </label>

            <label
              className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
                uploadSuccessPulse
                  ? 'pf-success-glow border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/30 cursor-pointer'
                  : consentAccepted
                    ? 'border-violet-700/70 hover:border-violet-700 bg-violet-50/70 dark:border-[#7C3AED]/70 dark:hover:border-[#8B5CF6] dark:bg-[#08080C]/60 cursor-pointer'
                    : 'border-slate-300 bg-slate-100/60 dark:border-white/10 dark:bg-[#08080C]/30 opacity-75 cursor-not-allowed'
              }`}
            >
              {uploading ? (
                <ButtonSpinner size="md" className="w-6 h-6 text-violet-700 dark:text-[#8B5CF6]" />
              ) : uploadSuccessPulse ? (
                <AnimatedCheckmark />
              ) : (
                <Upload className="w-6 h-6 text-violet-700 dark:text-[#8B5CF6]" aria-hidden="true" />
              )}
              <div>
                <p className="text-sm font-medium text-slate-950 dark:text-white">
                  {uploading
                    ? 'Validando e salvando foto...'
                    : uploadSuccessPulse
                      ? 'Foto adicionada com sucesso!'
                      : 'Selecionar foto do meu rosto'}
                </p>
                <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">JPG, PNG ou WebP até 6 MB</p>
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading || !consentAccepted}
                onChange={handleUploadFace}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {/* Uploaded references grid */}
        <div className="pt-4 border-t border-slate-300 dark:border-white/10">
          <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white mb-4">
            Minhas referências faciais ({faces.length})
          </h3>
          {loading ? (
            <MediaCardSkeletonGrid
              count={4}
              aspectClassName="aspect-[3/4]"
              columnsClassName="grid-cols-2 sm:grid-cols-4"
              testId="visual-profile-faces-skeleton"
            />
          ) : faces.length === 0 ? (
            <div
              data-testid="default-avatar-showcase"
              className="rounded-xl border border-slate-300 bg-slate-50 dark:border-white/10 dark:bg-[#08080C] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5"
            >
              <div className="flex items-center gap-4">
                <ProfileAvatar
                  faces={faces}
                  seed={user?.id || user?.email}
                  getMediaUrl={getMediaUrl}
                  size="lg"
                />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-950 dark:text-white">
                    {avatarDisplay.avatar?.name ?? 'Avatar padrão'} ativo no seu perfil
                  </p>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA] max-w-md leading-relaxed">
                    Enquanto você ainda não envia uma foto do seu rosto, exibimos automaticamente este avatar abstrato exclusivo. Assim que enviar sua primeira selfie acima, ela passa a representar seu perfil.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0" aria-label="Série de avatares abstratos padrão">
                {DEFAULT_ABSTRACT_AVATARS.map((item) => {
                  const isCurrent = avatarDisplay.avatar?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      title={item.name}
                      className={`w-11 h-11 rounded-xl overflow-hidden border transition-all ${
                        isCurrent
                          ? 'border-violet-700 ring-2 ring-violet-600/35 dark:border-[#A855F7] dark:ring-[#A855F7]/35 scale-105'
                          : 'border-slate-300 opacity-75 dark:border-white/15'
                      }`}
                    >
                      <ImageWithFallback
                        src={item.src}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {faces.map((face) => (
                <div
                  key={face.id}
                  className="relative aspect-[3/4] rounded-xl overflow-hidden border border-slate-300 dark:border-white/10 bg-slate-900 dark:bg-[#08080C]"
                >
                  <ImageWithFallback
                    src={getMediaUrl(face.url)}
                    alt="Referência facial privada"
                    showSkeleton
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    disabled={deletingFaceId === face.id}
                    onClick={() => handleDeleteFace(face.id)}
                    aria-label="Excluir foto de referência"
                    className="absolute top-2 right-2 p-2 rounded-lg bg-[#08080C]/85 text-white hover:bg-red-600 disabled:opacity-60 transition-colors"
                  >
                    {deletingFaceId === face.id ? (
                      <ButtonSpinner size="md" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </button>
                  <span className="absolute bottom-2 left-2 text-[11px] text-white/90 bg-[#08080C]/80 px-2 py-0.5 rounded">
                    Privada
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Optional Visual Profile Attributes */}
      <section className="rounded-2xl border border-slate-300 pf-card-surface dark:border-white/10 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              Características visuais opcionais
            </h2>
            <p className="mt-1 text-sm text-slate-700 dark:text-[#A1A1AA]">
              Esses campos complementam suas fotos de referência para manter consistência entre cenários.
            </p>
          </div>

          {!loading && (
            <div
              data-testid="visual-profile-sync-status"
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                syncStatus === 'saving'
                  ? 'border-violet-500/45 bg-violet-50 text-violet-900 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]'
                  : syncStatus === 'dirty'
                    ? 'border-amber-500/45 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200'
                    : syncStatus === 'error'
                      ? 'border-red-500/45 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200'
                      : 'border-emerald-600/40 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200'
              }`}
            >
              {syncStatus === 'saving' ? (
                <>
                  <ButtonSpinner size="xs" />
                  <span>Salvando alterações...</span>
                </>
              ) : syncStatus === 'dirty' ? (
                <>
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Alterações não salvas</span>
                </>
              ) : syncStatus === 'error' ? (
                <>
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Erro ao salvar</span>
                </>
              ) : (
                <>
                  <AnimatedCheckmark size="sm" />
                  <span>
                    {lastSavedAt ? `Salvo às ${lastSavedAt}` : 'Salvo'}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div
            data-testid="visual-profile-form-skeleton"
            className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
            aria-label="Carregando características visuais..."
          >
            <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="h-3.5 w-44 skeleton-text" />
                <div className="h-3.5 w-24 skeleton-text" />
              </div>
              <div className="h-2.5 w-full rounded-full skeleton-violet" />
              <div className="h-3 w-56 skeleton-text" />
            </div>

            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <div
                  className="h-3 w-28 skeleton-text"
                  style={{ animationDelay: `${idx * 60}ms` }}
                />
                <div
                  className="h-10 w-full rounded-xl skeleton-violet"
                  style={{ animationDelay: `${idx * 60 + 40}ms` }}
                />
              </div>
            ))}

            <div className="sm:col-span-2 space-y-2">
              <div className="h-3 w-40 skeleton-text" />
              <div className="h-20 w-full rounded-xl skeleton-violet" />
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="h-24 rounded-xl skeleton-violet" />
              <div className="h-24 rounded-xl skeleton-violet" style={{ animationDelay: '90ms' }} />
            </div>
          </div>
        ) : (
        <form onSubmit={handleSaveProfile} className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#08080C] px-4 py-3.5 space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-slate-950 dark:text-white">
                Completude do Perfil Visual
              </span>
              <span className="font-mono-num text-slate-700 dark:text-[#A1A1AA] shrink-0">
                {completedItems} de 9 itens · {completionPercent}%
              </span>
            </div>
            <div
              className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden"
              role="progressbar"
              aria-valuenow={completionPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Completude do Perfil Visual"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#EC4899] transition-all"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
              {filledTextFields} de 8 campos preenchidos ·{' '}
              {hasReferencePhoto
                ? `${faces.length} ${faces.length === 1 ? 'foto de referência' : 'fotos de referência'}`
                : 'nenhuma foto de referência ainda'}
            </p>
          </div>

          {[
            { key: 'eyeColor', label: 'Cor dos olhos', placeholder: 'Ex.: Castanhos escuros' },
            {
              key: 'hairColorStyle',
              label: 'Cor e estilo do cabelo',
              placeholder: 'Ex.: Castanho escuro curto ondulado',
            },
            { key: 'hairType', label: 'Tipo de cabelo', placeholder: 'Ex.: Liso, ondulado, cacheado, crespo' },
            { key: 'beardMustache', label: 'Barba e bigode', placeholder: 'Ex.: Barba curta aparada / sem barba' },
            { key: 'skinTone', label: 'Tom de pele', placeholder: 'Ex.: Oliva claro, pardo, retinto' },
            {
              key: 'facialFeatures',
              label: 'Características faciais',
              placeholder: 'Ex.: Sardas sutis, óculos finos, covinhas',
            },
            {
              key: 'heightBodyType',
              label: 'Altura e tipo físico',
              placeholder: 'Ex.: 1,78m, porte atlético / médio',
            },
          ].map((field) => (
            <div key={field.key} className="space-y-1.5">
              <label
                htmlFor={`vp-${field.key}`}
                className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
              >
                {field.label}
              </label>
              <input
                id={`vp-${field.key}`}
                type="text"
                value={profile[field.key as keyof VisualProfileData] || ''}
                onChange={(e) => {
                  setSaveFailed(false);
                  setProfile((prev) => ({ ...prev, [field.key]: e.target.value }));
                }}
                placeholder={field.placeholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#8B5CF6]"
              />
            </div>
          ))}

          <div className="sm:col-span-2">
            <ExpandableTextField
              id="vp-otherCharacteristics"
              label="Outras características visuais"
              value={profile.otherCharacteristics || ''}
              onChange={(value) => {
                setSaveFailed(false);
                setProfile((prev) => ({ ...prev, otherCharacteristics: value }));
              }}
              placeholder="Ex.: Tatuagem discreta no antebraço"
              defaultRows={2}
              expandedRows={5}
            />
          </div>

          <div className="sm:col-span-2 pt-4 mt-2 border-t border-slate-200 dark:border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-white">
                  <Cpu className="w-4 h-4 text-violet-700 dark:text-[#8B5CF6]" aria-hidden="true" />
                  <span>Qualidade PromptFace preferida para gerações futuras</span>
                </span>
                <p className="mt-0.5 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  Define qual nível de qualidade será priorizado nas suas próximas fotografias e edições.
                  Só aparecem as opções incluídas no seu plano.
                </p>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg border border-violet-600/40 bg-violet-50 text-[11px] font-medium text-violet-950 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/15 dark:text-violet-100">
                {selectedModelOption.badge}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Qualidade PromptFace preferida para gerações futuras"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {PREFERRED_AI_MODELS.filter((modelOption) =>
                planAllowedModelIds.includes(modelOption.id)
              ).map((modelOption) => {
                const selected = effectivePreferredModel === modelOption.id;
                // Pro sem saldo para 1 foto: mostra travado, com o motivo e o
                // caminho para recarregar — o link continua clicável.
                const isPro = modelOption.id === 'gemini-nano-banana-pro';
                const disabled = isPro && !canUsePro;
                return (
                  <button
                    key={modelOption.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-disabled={disabled}
                    onClick={() => {
                      if (disabled) return;
                      setSaveFailed(false);
                      setProfile((prev) => ({
                        ...prev,
                        preferredModel: modelOption.id,
                      }));
                    }}
                    className={`text-left rounded-xl border p-4 space-y-1.5 transition-colors ${
                      disabled
                        ? 'border-slate-300 bg-slate-50 opacity-60 cursor-not-allowed dark:border-white/10 dark:bg-[#08080C]'
                        : selected
                          ? 'border-violet-600 bg-violet-50 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                          : 'border-slate-300 bg-white hover:border-slate-400 dark:border-white/15 dark:bg-[#08080C] dark:hover:border-white/30'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-950 dark:text-white">
                        {modelOption.label}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-violet-600/40 bg-violet-50 text-[11px] font-medium text-violet-950 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/15 dark:text-violet-100 shrink-0">
                        {modelOption.badge}
                      </span>
                    </span>
                    <span className="block text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                      {modelOption.description}
                    </span>
                    {disabled && (
                      <span className="block text-xs leading-relaxed text-amber-700 dark:text-amber-300">
                        Precisa de pelo menos {CREDIT_COSTS.generate_pro} créditos para usar — seu
                        saldo é {user?.credits ?? 0}.{' '}
                        <Link
                          to="/planos"
                          className="font-semibold underline underline-offset-2"
                        >
                          Ver planos
                        </Link>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sm:col-span-2 pt-2 flex flex-wrap items-center justify-end gap-3">
            {syncStatus === 'saved' && hasExplicitSave && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <AnimatedCheckmark size="sm" />
                <span>Salvo com sucesso</span>
              </span>
            )}
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-60"
            >
              {savingProfile && <ButtonSpinner size="sm" />}
              <span>{savingProfile ? 'Salvando...' : 'Salvar Perfil Visual'}</span>
            </button>
          </div>
        </form>
        )}
      </section>
    </div>
  );
}
