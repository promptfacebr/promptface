import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Camera,
  Clock,
  MessageCircle,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  deleteUserScenario,
  describeUserSceneFromFile,
  listUserScenarios,
  saveUserScenario,
  uploadUserScenePhoto,
  type UserScenarioItem,
  type UserSceneDescription,
} from '../lib/db';
import { saveInviteCode } from '../shared/invites';
import {
  consumePendingPhotoForPromptExtraction,
  imageUrlToFile,
} from '../shared/communityPhotoHandoff';
import { getSupabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { CopyScenePanel, type CopyPreGoal, type CopySceneFields } from '../components/CopyScenePanel';
import {
  applyCopyMoodAndCameraToFields,
  composeCopySceneFieldsForPrompt,
  createCopyIncludeFlagsForChoice,
  DEFAULT_COPY_INCLUDE_FLAGS,
  inferPreGoalFromFlags,
  resolveFlagsForPreGoal,
  resolvePostDescribeCopyState,
  type CopySceneElementKey,
  type CopySceneIncludeFlags,
} from '../shared/copySceneOptions';
import { resolveModeFromUrlParams } from '../shared/createDraft';
import {
  getCurrentMonthKey,
  getPhotoToPromptMonthlyQuota,
  loadPromptLibraryState,
  loadPromptLibraryStateFromSupabase,
  mergeServerLibrarySnapshot,
  savePromptLibraryState,
  setActivePromptLibraryUser,
  type CreatedPromptEntry,
} from '../shared/promptLibrary';
import type { ScenarioItem } from '../shared/catalog';
import { useCatalog } from '../shared/useCatalog';
import { PromptDetailModal } from '../components/PromptDetailModal';
import { CreateTour } from '../components/CreateTour';

export function CreatePage() {
  const { user, config, effectivePlanId, isPlanOverrideActive } = useAuth();
  const { addToast } = useToast();
  const { scenarios } = useCatalog();
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    saveInviteCode(searchParams.get('ref'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialResolved = resolveModeFromUrlParams({
    cenario: searchParams.get('cenario'),
    modo: searchParams.get('modo'),
    prompt: searchParams.get('prompt'),
  });

  const [mode, setMode] = useState<'preset' | 'free' | 'copy'>(initialResolved.mode);
  const [tourOpen, setTourOpen] = useState(false);

  useEffect(() => {
    const next = resolveModeFromUrlParams({
      cenario: searchParams.get('cenario'),
      modo: searchParams.get('modo'),
      prompt: searchParams.get('prompt'),
    });
    if (next.mode !== mode) setMode(next.mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleModeSwitch = (nextMode: 'preset' | 'free' | 'copy') => {
    setMode(nextMode);
    const next = new URLSearchParams(searchParams);
    if (nextMode === 'copy') {
      next.set('modo', 'copiar');
    } else if (nextMode === 'free') {
      next.set('modo', 'livre');
    } else {
      next.delete('modo');
    }
    setSearchParams(next, { replace: true });
  };

  // --- Biblioteca & cota mensal de Criar prompt (a partir de foto) ---
  const [libraryState, setLibraryState] = useState(() => loadPromptLibraryState(user?.id ?? null));
  const [chatbotScenarioModal, setChatbotScenarioModal] = useState<ScenarioItem | null>(null);
  const [activeCreatedPromptId, setActiveCreatedPromptId] = useState<string | null>(null);

  const monthKey = getCurrentMonthKey();
  const isAdmin = user?.role === 'admin';
  const rawPhotoQuota = getPhotoToPromptMonthlyQuota(effectivePlanId);
  // Admin sem override continua ilimitado (comportamento atual). Com o
  // override ativo ("Testar como plano" no /admin), vale a cota do plano
  // de teste — inclusive 0 quando o teste é como Gratuito/Essencial.
  const effectivePhotoQuota = isPlanOverrideActive
    ? rawPhotoQuota
    : isAdmin
      ? 'unlimited'
      : rawPhotoQuota;
  const photoUsedThisMonth = libraryState.photoPromptUsageByMonth[monthKey] ?? 0;

  const canUsePhotoToPrompt =
    effectivePhotoQuota === 'unlimited' ||
    (typeof effectivePhotoQuota === 'number' && photoUsedThisMonth < effectivePhotoQuota);

  const photoPromptQuotaLabel =
    effectivePhotoQuota === 'unlimited'
      ? 'Ilimitado no seu plano · sem descontar créditos'
      : effectivePhotoQuota > 0
        ? `${Math.max(0, effectivePhotoQuota - photoUsedThisMonth)} de ${effectivePhotoQuota} análises restantes este mês`
        : 'Disponível nos planos PRO (10/mês) e PREMIUM (ilimitado)';

  // Hidrata favoritos, pastas, versões do chatbot, votos e pedidos com os
  // dados do servidor (migração 29) na montagem ou troca de conta.
  useEffect(() => {
    setActivePromptLibraryUser(user?.id ?? null);
    setLibraryState(loadPromptLibraryState(user?.id ?? null));
    if (!user?.id) return;
    let alive = true;
    void (async () => {
      const server = await loadPromptLibraryStateFromSupabase();
      if (!alive || !server) return;
      setLibraryState((prev) => mergeServerLibrarySnapshot(prev, server));
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  // Quantos prompts de foto o usuário já salvou neste mês no servidor
  // (user_scenarios). Vale entre aparelhos — o contador local sozinho não
  // enxerga o que foi feito em outro lugar. null = não foi possível ler.
  const getServerPhotoUsedThisMonth = async (): Promise<number | null> => {
    if (!user) return null;
    try {
      const supabase = getSupabase();
      const monthStart = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1,
      ).toISOString();
      const { count, error } = await supabase
        .from('user_scenarios')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', monthStart);
      if (error) return null;
      return count ?? 0;
    } catch {
      return null;
    }
  };

  // --- Estado de "Criar prompt" a partir de foto ---
  const emptyCopyFields: CopySceneFields = {
    outfit: '',
    environment: '',
    pose: '',
    lighting: '',
    style: '',
  };

  const [copyPhoto, setCopyPhoto] = useState<{ file: File | null; previewUrl: string } | null>(null);
  const [copyDescription, setCopyDescription] = useState<UserSceneDescription | null>(null);
  const [copyDescribing, setCopyDescribing] = useState(false);
  const [copyDescribeError, setCopyDescribeError] = useState<string | null>(null);
  const [copyTitle, setCopyTitle] = useState('');
  const [copyFields, setCopyFields] = useState<CopySceneFields>(emptyCopyFields);
  const [copyBaseFields, setCopyBaseFields] = useState<CopySceneFields>(emptyCopyFields);
  const [copyWithPersonStyle, setCopyWithPersonStyle] = useState<boolean | null>(null);
  const [copyPreGoal, setCopyPreGoal] = useState<CopyPreGoal>('auto');
  const [copyActiveTab, setCopyActiveTab] = useState<'editor' | 'saved'>(() =>
    searchParams.get('aba') === 'salvos' ? 'saved' : 'editor'
  );
  const [copyIncludeFlags, setCopyIncludeFlags] = useState<CopySceneIncludeFlags>(DEFAULT_COPY_INCLUDE_FLAGS);
  const [copyVariation, setCopyVariation] = useState<string | null>(null);
  const [copyCameraPreset, setCopyCameraPreset] = useState<string | null>(null);
  const [copyFramingPreset, setCopyFramingPreset] = useState<string | null>(null);
  const [copyQuickModifiers, setCopyQuickModifiers] = useState<string[]>([]);
  const [copyExtraNote, setCopyExtraNote] = useState('');
  const [aspectRatio, setAspectRatio] = useState('3:4');
  const [useNegativePrompt, setUseNegativePrompt] = useState(true);
  const [copyImagePath, setCopyImagePath] = useState<string | null>(null);
  const [copySaving, setCopySaving] = useState(false);
  const [copySavedNotice, setCopySavedNotice] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [myScenarios, setMyScenarios] = useState<UserScenarioItem[]>([]);
  const [myScenariosLoading, setMyScenariosLoading] = useState(false);
  const [myScenariosLoaded, setMyScenariosLoaded] = useState(false);

  const loadMyScenarios = useCallback(async () => {
    if (!user) {
      setMyScenarios([]);
      setMyScenariosLoaded(true);
      return;
    }
    setMyScenariosLoading(true);
    try {
      setMyScenarios(await listUserScenarios());
      setMyScenariosLoaded(true);
    } catch {
      setMyScenariosLoaded(true);
    } finally {
      setMyScenariosLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (mode === 'copy' && !myScenariosLoaded) {
      void loadMyScenarios();
    }
  }, [mode, myScenariosLoaded, loadMyScenarios]);

  useEffect(() => {
    if (searchParams.get('aba') === 'salvos') {
      setCopyActiveTab('saved');
    }
  }, [searchParams]);

  // Recebe uma foto enviada da Galeria da Comunidade (/galeria -> "Gerar prompt")
  useEffect(() => {
    if (searchParams.get('origem') !== 'galeria') return;
    const pending = consumePendingPhotoForPromptExtraction();
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('origem');
    if (nextParams.get('modo') !== 'copiar') {
      nextParams.set('modo', 'copiar');
    }
    setSearchParams(nextParams, { replace: true });
    setMode('copy');
    setCopyActiveTab('editor');

    if (!pending) return;

    let cancelled = false;
    void (async () => {
      try {
        const file = await imageUrlToFile(pending.imageUrl, pending.title);
        if (cancelled) return;
        setCopyPhoto((prev) => {
          if (prev?.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(prev.previewUrl);
          }
          return { file, previewUrl: URL.createObjectURL(file) };
        });
        resetCopyDescription();
        if (pending.title) {
          setCopyTitle(pending.title);
        }
        addToast({
          variant: 'success',
          title: 'Foto da galeria carregada!',
          description:
            'Clique em "Extrair prompt da foto" para gerar a descrição pronta da cena.',
        });
      } catch {
        if (cancelled) return;
        setCopyPhoto({ file: null, previewUrl: pending.imageUrl });
        resetCopyDescription();
        if (pending.title) {
          setCopyTitle(pending.title);
        }
        setCopyDescribeError(
          'A prévia foi carregada, mas este servidor bloqueou a leitura direta do arquivo. Se precisar, envie a imagem salva do seu aparelho.'
        );
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const resetCopyDescription = () => {
    setCopyDescription(null);
    setCopyDescribeError(null);
    setCopyTitle('');
    setCopyFields(emptyCopyFields);
    setCopyBaseFields(emptyCopyFields);
    setCopyWithPersonStyle(null);
    setCopyPreGoal('auto');
    setCopyIncludeFlags(DEFAULT_COPY_INCLUDE_FLAGS);
    setCopyVariation(null);
    setCopyCameraPreset(null);
    setCopyFramingPreset(null);
    setCopyQuickModifiers([]);
    setCopyExtraNote('');
    setCopyImagePath(null);
    setCopySavedNotice(false);
    setActiveCreatedPromptId(null);
  };

  const handleCopyPhotoSelect = (file: File) => {
    if (copyPhoto) URL.revokeObjectURL(copyPhoto.previewUrl);
    setCopyPhoto({ file, previewUrl: URL.createObjectURL(file) });
    resetCopyDescription();
  };

  const handleCopyPhotoClear = () => {
    if (copyPhoto) URL.revokeObjectURL(copyPhoto.previewUrl);
    setCopyPhoto(null);
    resetCopyDescription();
  };

  const handleCopyDescribe = async () => {
    if (!copyPhoto?.file || copyDescribing) return;
    if (!canUsePhotoToPrompt) {
      setCopyDescribeError(
        'Limite mensal atingido ou plano sem acesso. Atualize para PRO ou PREMIUM para analisar novas fotos.'
      );
      return;
    }
    // Trava real da cota mensal: o contador local não enxerga outros
    // aparelhos, então confere também no servidor antes de descrever.
    if (typeof effectivePhotoQuota === 'number' && effectivePhotoQuota > 0 && user) {
      const serverUsed = await getServerPhotoUsedThisMonth();
      if (serverUsed !== null && serverUsed >= effectivePhotoQuota) {
        setCopyDescribeError(
          'Limite mensal atingido ou plano sem acesso. Atualize para PRO ou PREMIUM para analisar novas fotos.'
        );
        return;
      }
    }
    setCopyDescribing(true);
    setCopyDescribeError(null);
    try {
      const result = await describeUserSceneFromFile(copyPhoto.file);
      setCopyDescription(result);
      const baseFields: CopySceneFields = {
        outfit: result.outfit,
        environment: result.environment,
        pose: result.pose,
        lighting: result.lighting,
        style: result.style,
      };
      const postState = resolvePostDescribeCopyState({
        preGoal: copyPreGoal,
        preIncludeFlags: copyIncludeFlags,
        hasPerson: result.hasPerson,
        baseFields,
        personOutfit: result.personOutfit,
        personPose: result.personPose,
        personStyle: result.personStyle,
      });
      setCopyBaseFields(baseFields);
      setCopyFields(postState.fields);
      setCopyTitle(result.title);
      setCopyWithPersonStyle(postState.withPersonStyle);
      setCopyIncludeFlags(postState.includeFlags);
      setCopyVariation(null);
      setCopyCameraPreset(null);
      setCopyFramingPreset(null);
      setCopyQuickModifiers([]);
      setCopyExtraNote('');
      setCopySavedNotice(false);
      setActiveCreatedPromptId(`custom-photo-${Date.now()}`);

      const nextLib = {
        ...libraryState,
        photoPromptUsageByMonth: {
          ...libraryState.photoPromptUsageByMonth,
          [monthKey]: (libraryState.photoPromptUsageByMonth[monthKey] ?? 0) + 1,
        },
      };
      setLibraryState(nextLib);
      savePromptLibraryState(nextLib);
    } catch (err) {
      setCopyDescribeError(err instanceof Error ? err.message : 'Não foi possível descrever a foto.');
    } finally {
      setCopyDescribing(false);
    }
  };

  const handleCopyChoosePersonStyle = (value: boolean | null) => {
    setCopyWithPersonStyle(value);
    setCopyIncludeFlags(createCopyIncludeFlagsForChoice(value));
    if (!copyDescription) return;
    if (value === true) {
      setCopyFields((prev) => ({
        ...prev,
        outfit: copyDescription.personOutfit || prev.outfit,
        pose: copyDescription.personPose || prev.pose,
        style: copyCameraPreset ? prev.style : copyDescription.personStyle || prev.style,
      }));
    } else {
      setCopyFields((prev) => ({
        ...prev,
        outfit: copyBaseFields.outfit,
        pose: copyBaseFields.pose,
        style: copyCameraPreset ? prev.style : copyBaseFields.style,
      }));
    }
  };

  const handleCopyPreGoalChange = (goal: CopyPreGoal) => {
    setCopyPreGoal(goal);
    setCopyIncludeFlags((prev) => resolveFlagsForPreGoal(goal, prev));
  };

  const handleCopyIncludeFlagToggle = (key: CopySceneElementKey) => {
    setCopyIncludeFlags((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (copyDescription === null) {
        setCopyPreGoal(inferPreGoalFromFlags(next));
      }
      return next;
    });
  };

  const handleCopyVariationChange = (id: string | null) => {
    setCopyVariation(id);
    setCopyFields((prev) =>
      applyCopyMoodAndCameraToFields(copyBaseFields, prev, {
        moodId: id,
        cameraId: copyCameraPreset,
        applyMood: true,
        applyCamera: false,
      })
    );
  };

  const handleCopyCameraPresetChange = (id: string | null) => {
    setCopyCameraPreset(id);
    setCopyFields((prev) =>
      applyCopyMoodAndCameraToFields(copyBaseFields, prev, {
        moodId: copyVariation,
        cameraId: id,
        applyMood: false,
        applyCamera: true,
      })
    );
  };

  const handleCopyQuickModifierToggle = (id: string) => {
    setCopyQuickModifiers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyRestoreOriginal = () => {
    if (!copyDescription) return;
    setCopyFields(copyBaseFields);
    setCopyTitle(copyDescription.title);
    setCopyWithPersonStyle(null);
    setCopyIncludeFlags(DEFAULT_COPY_INCLUDE_FLAGS);
    setCopyVariation(null);
    setCopyCameraPreset(null);
    setCopyFramingPreset(null);
    setCopyQuickModifiers([]);
    setCopyExtraNote('');
  };

  const copyHasEditsToRestore = useMemo(() => {
    if (!copyDescription) return false;
    return (
      copyVariation !== null ||
      copyCameraPreset !== null ||
      copyFramingPreset !== null ||
      copyQuickModifiers.length > 0 ||
      copyExtraNote.trim() !== '' ||
      copyWithPersonStyle !== null ||
      Object.values(copyIncludeFlags).some((flag) => !flag) ||
      copyFields.outfit !== copyBaseFields.outfit ||
      copyFields.environment !== copyBaseFields.environment ||
      copyFields.pose !== copyBaseFields.pose ||
      copyFields.lighting !== copyBaseFields.lighting ||
      copyFields.style !== copyBaseFields.style
    );
  }, [
    copyDescription,
    copyVariation,
    copyCameraPreset,
    copyFramingPreset,
    copyQuickModifiers,
    copyExtraNote,
    copyWithPersonStyle,
    copyIncludeFlags,
    copyFields,
    copyBaseFields,
  ]);

  const copyPromptComposition = useMemo(() => {
    if (!copyDescription) {
      return { effectiveBaseDescription: '', effectiveFields: emptyCopyFields, prompt: '' };
    }
    return composeCopySceneFieldsForPrompt({
      baseDescription: copyDescription.description,
      fields: copyFields,
      includeFlags: copyIncludeFlags,
      framingId: copyFramingPreset,
      modifierIds: copyQuickModifiers,
      extraNote: copyExtraNote,
      aspectRatio,
      useNegativePrompt,
    });
  }, [
    copyDescription,
    copyFields,
    copyIncludeFlags,
    copyFramingPreset,
    copyQuickModifiers,
    copyExtraNote,
    aspectRatio,
    useNegativePrompt,
  ]);

  const copyPromptPreview = copyPromptComposition.prompt;

  const handleCopyPromptCopy = async () => {
    if (!copyPromptPreview) return;
    try {
      await navigator.clipboard.writeText(copyPromptPreview);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = copyPromptPreview;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 2000);
    addToast({
      variant: 'success',
      title: 'Prompt copiado! Cole no Gemini, ChatGPT ou Midjourney.',
    });
  };

  const handleCopySaveScenario = async () => {
    if (!copyDescription || copySaving) return;
    const cleanTitle = copyTitle.trim();
    if (!cleanTitle) {
      setCopyDescribeError('Dê um título para o prompt antes de salvar.');
      return;
    }
    setCopySaving(true);
    try {
      const promptId = activeCreatedPromptId || `custom-photo-${Date.now()}`;
      setActiveCreatedPromptId(promptId);

      // A entrada local ("Meus prompts") é salva aqui; a persistência no
      // banco já acontece logo abaixo, em saveUserScenario (tabela
      // user_scenarios, migração 20261201000003) — sem duplicar a escrita.
      const createdEntry: CreatedPromptEntry = {
        id: promptId,
        title: cleanTitle,
        categoryId: 'custom',
        categoryName: 'Criados por você',
        prompt: copyPromptPreview,
        summary: copyPromptComposition.effectiveFields.environment || copyDescription.description,
        image: copyPhoto?.previewUrl,
        createdAt: new Date().toISOString(),
      };

      const existingIdx = libraryState.createdPrompts.findIndex((p) => p.id === promptId);
      const nextCreated =
        existingIdx >= 0
          ? libraryState.createdPrompts.map((p, i) => (i === existingIdx ? createdEntry : p))
          : [createdEntry, ...libraryState.createdPrompts];

      const nextFavs = libraryState.favoriteIds.includes(promptId)
        ? libraryState.favoriteIds
        : [...libraryState.favoriteIds, promptId];

      const nextLib = {
        ...libraryState,
        createdPrompts: nextCreated,
        favoriteIds: nextFavs,
      };
      setLibraryState(nextLib);
      savePromptLibraryState(nextLib);

      if (user) {
        let imagePath = copyImagePath;
        if (!imagePath && copyPhoto?.file) {
          imagePath = await uploadUserScenePhoto(copyPhoto.file);
          setCopyImagePath(imagePath);
        }
        const { effectiveFields } = copyPromptComposition;
        const saved = await saveUserScenario({
          title: cleanTitle,
          description: copyPromptComposition.effectiveBaseDescription || copyDescription.description,
          outfit: effectiveFields.outfit,
          environment: effectiveFields.environment,
          pose: effectiveFields.pose,
          lighting: effectiveFields.lighting,
          style: effectiveFields.style,
          imagePath,
          hasPerson: copyDescription.hasPerson,
          personOutfit: copyDescription.personOutfit,
          personPose: copyDescription.personPose,
          personStyle: copyDescription.personStyle,
        });
        setMyScenarios((prev) => [saved, ...prev]);
      }

      setCopySavedNotice(true);
      addToast({ variant: 'success', title: 'Prompt salvo em Meus prompts!' });
    } catch (err) {
      setCopyDescribeError(err instanceof Error ? err.message : 'Não foi possível salvar o prompt.');
    } finally {
      setCopySaving(false);
    }
  };

  const handleOpenChatbotEdit = () => {
    if (!copyDescription || !copyPromptPreview) return;
    const id = activeCreatedPromptId || `custom-photo-${Date.now()}`;
    setActiveCreatedPromptId(id);
    const { effectiveFields } = copyPromptComposition;

    const syntheticScenario: ScenarioItem = {
      id,
      title: copyTitle.trim() || copyDescription.title || 'Prompt extraído da sua foto',
      categoryId: 'custom',
      categoryName: 'Criado de foto',
      description: copyDescription.description,
      image: copyPhoto?.previewUrl || scenarios[0]?.image || '',
      defaultOutfit: effectiveFields.outfit,
      defaultEnvironment: effectiveFields.environment,
      defaultPose: effectiveFields.pose,
      defaultLighting: effectiveFields.lighting,
      defaultStyle: effectiveFields.style,
      isFree: true,
      active: true,
      tags: ['criado por foto'],
      createdAt: new Date().toISOString(),
    };
    setChatbotScenarioModal(syntheticScenario);
  };

  const handleToggleCreatedFavorite = () => {
    const id = activeCreatedPromptId || `custom-photo-${Date.now()}`;
    setActiveCreatedPromptId(id);
    const isFav = libraryState.favoriteIds.includes(id);
    const nextFavs = isFav
      ? libraryState.favoriteIds.filter((item) => item !== id)
      : [...libraryState.favoriteIds, id];
    const nextLib = {
      ...libraryState,
      favoriteIds: nextFavs,
    };
    setLibraryState(nextLib);
    savePromptLibraryState(nextLib);
    addToast({
      variant: 'info',
      title: isFav ? 'Removido dos favoritos.' : 'Prompt salvo nos favoritos!',
    });
  };

  const handleCopyLoadScenario = (item: UserScenarioItem) => {
    const fields: CopySceneFields = {
      outfit: item.outfit,
      environment: item.environment,
      pose: item.pose,
      lighting: item.lighting,
      style: item.style,
    };
    setCopyPhoto(item.coverUrl !== null ? { file: null, previewUrl: item.coverUrl } : null);
    setCopyImagePath(item.imagePath);
    setCopyDescription({
      title: item.title,
      description: item.description,
      outfit: item.outfit,
      environment: item.environment,
      pose: item.pose,
      lighting: item.lighting,
      style: item.style,
      hasPerson: item.hasPerson,
      personOutfit: item.personOutfit,
      personPose: item.personPose,
      personStyle: item.personStyle,
      creditsCharged: false,
      credits: null,
    });
    setCopyFields(fields);
    setCopyBaseFields(fields);
    setCopyTitle(item.title);
    setCopyWithPersonStyle(null);
    setCopyIncludeFlags(DEFAULT_COPY_INCLUDE_FLAGS);
    setCopyVariation(null);
    setCopyCameraPreset(null);
    setCopyFramingPreset(null);
    setCopyQuickModifiers([]);
    setCopyExtraNote('');
    setCopySavedNotice(false);
    setCopyDescribeError(null);
    setActiveCreatedPromptId(item.id);
    setCopyActiveTab('editor');
    if (mode !== 'copy') handleModeSwitch('copy');
  };

  useEffect(() => {
    const requestedSavedId = searchParams.get('cenarioSalvo');
    if (!requestedSavedId || !myScenariosLoaded) return;
    const match = myScenarios.find((item) => item.id === requestedSavedId);
    if (match) {
      handleCopyLoadScenario(match);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('cenarioSalvo');
      setSearchParams(nextParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myScenariosLoaded, myScenarios, searchParams]);

  const handleCopyDeleteScenario = async (id: string) => {
    try {
      await deleteUserScenario(id);
      setMyScenarios((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Não foi possível excluir o prompt',
        description: err instanceof Error ? err.message : 'Tente de novo.',
      });
    }
  };

  if (mode !== 'copy') {
    return (
      <div
        data-testid="create-coming-soon"
        className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
      >
        <CreateTour open={tourOpen} onOpenChange={setTourOpen} />

        <div className="rounded-3xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#13121A] p-6 sm:p-10 shadow-sm dark:shadow-none space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-[#8B5CF6]/35 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
              <Camera className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Em breve
            </span>
          </div>

          <div className="space-y-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              Criação de fotos com seu rosto no site está chegando
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#A1A1AA] leading-relaxed max-w-2xl">
              Em breve você poderá gerar ensaios completos direto por aqui preservando seu rosto. Enquanto finalizamos essa etapa, explore a biblioteca de prompts prontos, personalize pelo chatbot e use em qualquer ferramenta de IA que preferir — sem descontar nenhum crédito.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                icon: BookOpen,
                title: 'Biblioteca de prompts',
                desc: 'Copie prompts profissionais completos com roupa, iluminação, lente e pose prontos.',
              },
              {
                icon: Bot,
                title: 'Chatbot de ajustes',
                desc: 'Peça mudanças em português ("troca para jaqueta preta", "pôr do sol") em segundos.',
              },
              {
                icon: Wand2,
                title: 'Criar prompt de foto',
                desc: 'Envie uma foto de referência para extrair todo o cenário sem copiar o rosto.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-slate-50/75 p-4 dark:border-white/10 dark:bg-[#0D0D14] space-y-1.5"
                >
                  <Icon className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  <h2 className="text-xs font-bold text-slate-950 dark:text-white">{item.title}</h2>
                  <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>

          {user && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
              Nenhum crédito foi descontado. Você tem{' '}
              <strong className="font-mono-num">{user.credits.toLocaleString('pt-BR')}</strong>{' '}
              créditos guardados para quando a geração abrir no site.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/prompts"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Ir para a biblioteca de prompts</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => handleModeSwitch('copy')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-xs font-semibold text-slate-800 hover:border-violet-600 hover:text-violet-950 dark:border-white/15 dark:bg-[#191824] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:text-white transition-colors"
            >
              <Wand2 className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
              <span>Criar prompt de uma foto</span>
            </button>

            {config.whatsappGroupUrl && (
              <a
                href={config.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-600/35 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20 transition-colors"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Grupo VIP no WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-10 space-y-5">
      <CreateTour open={tourOpen} onOpenChange={setTourOpen} />

      <CopyScenePanel
        userCredits={user?.credits ?? 0}
        photo={copyPhoto}
        onPhotoSelect={handleCopyPhotoSelect}
        onPhotoClear={handleCopyPhotoClear}
        description={copyDescription}
        describing={copyDescribing}
        onDescribe={handleCopyDescribe}
        describeError={copyDescribeError}
        title={copyTitle}
        onTitleChange={setCopyTitle}
        fields={copyFields}
        onFieldsChange={setCopyFields}
        withPersonStyle={copyWithPersonStyle}
        onChoosePersonStyle={handleCopyChoosePersonStyle}
        preGoal={copyPreGoal}
        onPreGoalChange={handleCopyPreGoalChange}
        includeFlags={copyIncludeFlags}
        onIncludeFlagToggle={handleCopyIncludeFlagToggle}
        variation={copyVariation}
        onVariationChange={handleCopyVariationChange}
        cameraPreset={copyCameraPreset}
        onCameraPresetChange={handleCopyCameraPresetChange}
        framingPreset={copyFramingPreset}
        onFramingPresetChange={setCopyFramingPreset}
        quickModifiers={copyQuickModifiers}
        onQuickModifierToggle={handleCopyQuickModifierToggle}
        extraNote={copyExtraNote}
        onExtraNoteChange={setCopyExtraNote}
        aspectRatio={aspectRatio}
        onAspectRatioChange={setAspectRatio}
        useNegativePrompt={useNegativePrompt}
        onNegativePromptChange={setUseNegativePrompt}
        hasEditsToRestore={copyHasEditsToRestore}
        onRestoreOriginal={handleCopyRestoreOriginal}
        promptPreview={copyPromptPreview}
        copiedPrompt={copiedPrompt}
        onCopyPrompt={handleCopyPromptCopy}
        onGenerateHere={() => {}}
        onSaveScenario={handleCopySaveScenario}
        saving={copySaving}
        savedNotice={copySavedNotice}
        activeTab={copyActiveTab}
        onTabChange={(tab) => {
          setCopyActiveTab(tab);
          const nextParams = new URLSearchParams(searchParams);
          if (tab === 'saved') {
            nextParams.set('aba', 'salvos');
          } else {
            nextParams.delete('aba');
          }
          setSearchParams(nextParams, { replace: true });
        }}
        myScenarios={myScenarios}
        myScenariosLoading={myScenariosLoading}
        onLoadScenario={handleCopyLoadScenario}
        onDeleteScenario={handleCopyDeleteScenario}
        canUsePhotoToPrompt={canUsePhotoToPrompt}
        photoPromptQuotaLabel={photoPromptQuotaLabel}
        onOpenChatbotEdit={handleOpenChatbotEdit}
        isFavorited={Boolean(
          activeCreatedPromptId && libraryState.favoriteIds.includes(activeCreatedPromptId)
        )}
        onToggleFavorite={handleToggleCreatedFavorite}
      />

      {chatbotScenarioModal && (
        <PromptDetailModal
          scenario={chatbotScenarioModal}
          allScenarios={scenarios}
          overrideInitialPrompt={copyPromptPreview}
          user={user}
          libraryState={libraryState}
          onUpdateLibraryState={setLibraryState}
          onSelectScenario={(next) => setChatbotScenarioModal(next)}
          onClose={() => setChatbotScenarioModal(null)}
        />
      )}
    </div>
  );
}
