import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Camera,
  Check,
  Copy,
  Download,
  FolderHeart,
  Gift,
  GripVertical,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  PenLine,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CUSTOMIZATION_OPTIONS } from '../shared/catalog';
import { motion } from 'motion/react';
import { useCatalog } from '../shared/useCatalog';
import { CREDIT_COSTS } from '../shared/rules';
import {
  getPreferredAiModelOption,
  normalizePreferredAiModel,
  resolveEffectiveModel,
  type PreferredAiModelId,
} from '../shared/aiModels';
import { useAuth } from '../context/AuthContext';
import {
  deleteUserScenario,
  describeUserSceneFromFile,
  getMyInviteCode,
  getVisualProfile,
  listFaces,
  listGenerations,
  listUserScenarios,
  saveGenerationOrder,
  saveUserScenario,
  toggleFavorite,
  updateMyPreferredModel,
  uploadUserScenePhoto,
  type GenerationItem,
  type UserScenarioItem,
  type UserSceneDescription,
} from '../lib/db';
import { buildScenarioInviteLink, saveInviteCode } from '../shared/invites';
import { useToast } from '../context/ToastContext';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { CREATE_TOUR_SEEN_KEY, CreateTour } from '../components/CreateTour';
import { isDesktopTourViewport } from '../shared/spotlightTour';
import { PriorityWaitlistCard } from '../components/PriorityWaitlistCard';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { MediaCardSkeletonGrid } from '../components/CardSkeleton';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { CreateDock, type CreateDockKind } from '../components/CreateDock';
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
import { QuickFaceUploadModal } from '../components/QuickFaceUploadModal';
import {
  countCustomizedSceneFields,
  filterCreateLibraryItems,
  formatShortCreationDate,
  type CreateLibraryFilter,
} from '../shared/createLibrary';
import {
  getInitialCreateDraftState,
  useCreateDraftPersistence,
} from '../shared/useCreateDraft';
import { resolveModeFromUrlParams } from '../shared/createDraft';
import { computeGenerationProgress } from '../shared/generationStatus';
import { AnimatedCheckmark } from '../components/TaskSuccessFeedback';

interface FaceSummary {
  id: string;
  url: string;
}

const LOADING_MESSAGES = [
  'Analisando seu rosto...',
  'Montando o cenário...',
  'Ajustando a luz...',
  'Preservando texturas naturais...',
];

const FREE_PROMPT_STARTERS: Array<{ title: string; subtitle: string; prompt: string }> = [
  {
    title: 'Executivo em cobertura',
    subtitle: 'Editorial moderno · Pôr do sol',
    prompt:
      'Retrato editorial masculino/feminino em cobertura panorâmica de cidade moderna ao pôr do sol, roupa social elegante bem ajustada, luz dourada lateral suave, profundidade de campo cinematográfica 50mm.',
  },
  {
    title: 'Café em Paris',
    subtitle: 'Espontâneo · Luz da manhã',
    prompt:
      'Foto espontânea em bistrô parisiense charmoso na calçada, xícara de café na mesa, luz natural suave da manhã, vestimenta casual elegante em tons neutros, lente 35mm com desfoque suave ao fundo.',
  },
  {
    title: 'Estúdio P&B Clássico',
    subtitle: 'Alto contraste · Retrato',
    prompt:
      'Retrato clássico de estúdio em preto e branco de alto contraste, fundo escuro neutro, iluminação lateral dramática estilo Rembrandt valorizando traços naturais do rosto, foco nítido nos olhos.',
  },
  {
    title: 'Mirante ao entardecer',
    subtitle: 'Hora azul · Cinema',
    prompt:
      'Foto cinematográfica em mirante elevado durante a hora azul com luzes da cidade acendendo ao fundo, expressão serena e postura natural, cores fílmicas equilibradas.',
  },
];

export function CreatePage() {
  const { user, config, updateCredits, refreshConfig, getMediaUrl } = useAuth();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  // Chegada por link de convite com cenário (?ref=CODIGO): guarda o código
  // no navegador para aplicar no cadastro, mesmo sem estar logado.
  useEffect(() => {
    saveInviteCode(searchParams.get('ref'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { categories, scenarios } = useCatalog();
  const initialDraft = useMemo(
    () =>
      getInitialCreateDraftState({
        urlParams: {
          cenario: searchParams.get('cenario'),
          modo: searchParams.get('modo'),
          prompt: searchParams.get('prompt'),
          formato: searchParams.get('formato'),
        },
        validScenarioIds: scenarios.filter((s) => s.active !== false).map((s) => s.id),
        fallbackScenarioId: scenarios[0]?.id || 'luxo-1',
        defaultLighting: CUSTOMIZATION_OPTIONS.lighting[0],
        defaultStyle: CUSTOMIZATION_OPTIONS.styles[0],
        validAspectRatios: CUSTOMIZATION_OPTIONS.aspectRatios.map((r) => r.id),
      }),
    // Only evaluate initial snapshot once at mount from URL + localStorage
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [mode, setMode] = useState<'preset' | 'free' | 'copy'>(initialDraft.mode);
  const [dockKind, setDockKind] = useState<CreateDockKind>(initialDraft.dockKind);

  // O endereço é a fonte da verdade do modo: navegar pelo menu lateral
  // (que só troca a URL, sem remontar a página) tem que trocar o
  // conteúdo também — senão o modo fica preso no anterior.
  useEffect(() => {
    const next = resolveModeFromUrlParams({
      cenario: searchParams.get('cenario'),
      modo: searchParams.get('modo'),
      prompt: searchParams.get('prompt'),
    });
    if (next.mode !== mode) setMode(next.mode);
    if (next.dockKind !== dockKind) setDockKind(next.dockKind);
    // O efeito só reage à troca do endereço.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>(
    initialDraft.selectedCategoryFilter
  );
  const [selectedScenarioId, setSelectedScenarioId] = useState(initialDraft.selectedScenarioId);
  const [scenarioPickerOpen, setScenarioPickerOpen] = useState(false);
  const [scenarioPickerQuery, setScenarioPickerQuery] = useState('');
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined' || !isDesktopTourViewport(window.innerWidth)) {
        return false;
      }
      return !window.localStorage.getItem(CREATE_TOUR_SEEN_KEY);
    } catch {
      return false;
    }
  });

  // Visual profile pre-check
  const [faces, setFaces] = useState<FaceSummary[]>([]);
  const [faceUploadModalOpen, setFaceUploadModalOpen] = useState(false);
  const [preferredModel, setPreferredModel] = useState<PreferredAiModelId>(() =>
    normalizePreferredAiModel(user?.preferredModel)
  );
  // Prompt negativo ("Realismo máximo"): escolha do usuário, ligada por
  // padrão, lembrada neste navegador. Vale para o prompt montado (Copiar
  // foto e, na Fase 2, a geração); o texto livre que a pessoa digita não
  // é alterado — o bloco é acrescentado na montagem do prompt.
  const [useNegativePrompt, setUseNegativePrompt] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('pf-use-negative-prompt') !== '0';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('pf-use-negative-prompt', useNegativePrompt ? '1' : '0');
    } catch {
      // Sem armazenamento — a escolha vale só nesta sessão.
    }
  }, [useNegativePrompt]);
  const [loadingProfile, setLoadingProfile] = useState(true);

  // Creations Library (resultados reais salvos no Supabase)
  const [libraryItems, setLibraryItems] = useState<GenerationItem[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryFilter, setLibraryFilter] = useState<CreateLibraryFilter>('all');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [selectedItem, setSelectedItem] = useState<GenerationItem | null>(null);
  const [togglingFavoriteId, setTogglingFavoriteId] = useState<string | null>(null);

  // Reordenação da biblioteca por arrastar e soltar (mouse): a ordem é
  // aplicada na hora com animação e salva no banco ao soltar — vale para
  // a lista inteira, mesmo com filtro/busca ativos. Se o salvamento
  // falhar, a ordem volta ao que era.
  const [draggedLibraryId, setDraggedLibraryId] = useState<string | null>(null);
  const [dragOverLibraryId, setDragOverLibraryId] = useState<string | null>(null);
  const libraryItemsRef = useRef<GenerationItem[]>([]);
  const libraryOrderBeforeDragRef = useRef<GenerationItem[] | null>(null);
  useEffect(() => {
    libraryItemsRef.current = libraryItems;
  }, [libraryItems]);

  const moveLibraryItem = useCallback((fromId: string, toId: string) => {
    setLibraryItems((prev) => {
      const from = prev.findIndex((item) => item.id === fromId);
      const to = prev.findIndex((item) => item.id === toId);
      if (from < 0 || to < 0 || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  const finishLibraryReorder = useCallback(() => {
    const draggedId = draggedLibraryId;
    if (!draggedId) return;
    const order = libraryItemsRef.current.map((item) => item.id);
    setDraggedLibraryId(null);
    setDragOverLibraryId(null);
    void saveGenerationOrder(order).catch(() => {
      if (libraryOrderBeforeDragRef.current) {
        setLibraryItems(libraryOrderBeforeDragRef.current);
      }
      addToast({
        variant: 'error',
        title: 'Não foi possível salvar a nova ordem',
        description: 'A ordem voltou ao que era. Tente arrastar de novo.',
      });
    });
  }, [draggedLibraryId, addToast]);

  const handleLibraryDragStart = (id: string) => (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    libraryOrderBeforeDragRef.current = libraryItemsRef.current;
    setDraggedLibraryId(id);
  };

  const handleLibraryDragOver = (id: string) => (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedLibraryId && draggedLibraryId !== id) {
      setDragOverLibraryId(id);
      moveLibraryItem(draggedLibraryId, id);
    }
  };

  const handleLibraryDrop = () => (e: React.DragEvent) => {
    e.preventDefault();
    finishLibraryReorder();
  };

  const handleLibraryDragEnd = () => {
    finishLibraryReorder();
  };

  // Preset customizations (restaurados do rascunho se aplicável)
  const [outfit, setOutfit] = useState(initialDraft.outfit);
  const [environment, setEnvironment] = useState(initialDraft.environment);
  const [pose, setPose] = useState(initialDraft.pose);
  const [lighting, setLighting] = useState(initialDraft.lighting);
  const [style, setStyle] = useState(initialDraft.style);
  const [aspectRatio, setAspectRatio] = useState(initialDraft.aspectRatio);

  // Free mode
  const [freePrompt, setFreePrompt] = useState(initialDraft.freePrompt);
  const [enhancedDraft, setEnhancedDraft] = useState<string | null>(null);
  const [enhancing] = useState(false);

  // Generation flow
  const [generating] = useState(false);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [betaWaitlistMode, setBetaWaitlistMode] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [copiedInviteNotice, setCopiedInviteNotice] = useState(false);

  void updateCredits;
  void refreshConfig;

  const activeScenarios = useMemo(
    () => scenarios.filter((s) => s.active !== false),
    [scenarios]
  );

  const filteredScenarios = useMemo(() => {
    if (selectedCategoryFilter === 'all') return activeScenarios;
    return activeScenarios.filter((s) => s.categoryId === selectedCategoryFilter);
  }, [activeScenarios, selectedCategoryFilter]);

  const selectedScenario = useMemo(
    () => activeScenarios.find((s) => s.id === selectedScenarioId) || activeScenarios[0],
    [activeScenarios, selectedScenarioId]
  );

  const pickerScenarios = useMemo(() => {
    const q = scenarioPickerQuery.trim().toLowerCase();
    if (!q) return activeScenarios;
    return activeScenarios.filter((s) => s.title.toLowerCase().includes(q));
  }, [activeScenarios, scenarioPickerQuery]);

  const filteredLibraryItems = useMemo(
    () =>
      filterCreateLibraryItems(libraryItems, {
        filterTab: libraryFilter,
        query: libraryQuery,
      }),
    [libraryItems, libraryFilter, libraryQuery]
  );

  const favoritesCount = useMemo(
    () => libraryItems.filter((item) => item.status !== 'failed' && item.favorite).length,
    [libraryItems]
  );

  const loadLibrary = useCallback(async () => {
    if (!user) {
      setLibraryItems([]);
      setLibraryError(null);
      setLoadingLibrary(false);
      return;
    }
    setLoadingLibrary(true);
    setLibraryError(null);
    try {
      const items = await listGenerations();
      setLibraryItems(items);
    } catch (err) {
      setLibraryError(
        err instanceof Error ? err.message : 'Não foi possível carregar suas fotos geradas.'
      );
    } finally {
      setLoadingLibrary(false);
    }
  }, [user]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    if (!scenarioPickerOpen && !selectedItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setScenarioPickerOpen(false);
        setSelectedItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scenarioPickerOpen, selectedItem]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getVisualProfile(), listFaces()])
      .then(([profileResult, faceList]) => {
        if (cancelled) return;
        setFaces(faceList.map((face) => ({ id: face.id, url: face.url })));
        setPreferredModel(
          normalizePreferredAiModel(
            profileResult.profile?.preferredModel ??
              profileResult.preferredModel ??
              user?.preferredModel
          )
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingProfile(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lastScenarioIdRef = useRef<string | null>(
    initialDraft.hasCustomizedScenarioFields ? initialDraft.selectedScenarioId : null
  );
  const hasEditedScenarioFieldsRef = useRef(initialDraft.hasCustomizedScenarioFields);
  const [hasCustomizedScenarioState, setHasCustomizedScenarioState] = useState(
    initialDraft.hasCustomizedScenarioFields
  );

  useCreateDraftPersistence({
    mode,
    dockKind,
    selectedCategoryFilter,
    selectedScenarioId,
    outfit,
    environment,
    pose,
    lighting,
    style,
    aspectRatio,
    freePrompt,
    hasCustomizedScenarioFields: hasCustomizedScenarioState,
  });

  useEffect(() => {
    if (!selectedScenario) return;
    const isSameScenario = lastScenarioIdRef.current === selectedScenario.id;
    if (isSameScenario && hasEditedScenarioFieldsRef.current) return;
    lastScenarioIdRef.current = selectedScenario.id;
    hasEditedScenarioFieldsRef.current = false;
    setHasCustomizedScenarioState(false);
    setOutfit(selectedScenario.defaultOutfit);
    setEnvironment(selectedScenario.defaultEnvironment);
    setPose(selectedScenario.defaultPose);
    setLighting(selectedScenario.defaultLighting);
    setStyle(selectedScenario.defaultStyle);
  }, [selectedScenario]);

  useEffect(() => {
    if (!generating) return;
    const timer = setInterval(() => {
      setLoadingMsgIdx((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1800);
    return () => clearInterval(timer);
  }, [generating]);

  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategoryFilter(categoryId);
    if (categoryId === 'all') return;
    const matches = activeScenarios.filter((s) => s.categoryId === categoryId);
    if (matches.length > 0 && !matches.some((s) => s.id === selectedScenarioId)) {
      setSelectedScenarioId(matches[0].id);
    }
  };

  const handleRestoreDefaults = () => {
    if (!selectedScenario) return;
    hasEditedScenarioFieldsRef.current = false;
    setHasCustomizedScenarioState(false);
    setOutfit(selectedScenario.defaultOutfit);
    setEnvironment(selectedScenario.defaultEnvironment);
    setPose(selectedScenario.defaultPose);
    setLighting(selectedScenario.defaultLighting);
    setStyle(selectedScenario.defaultStyle);
  };

  const handleModeSwitch = (nextMode: 'preset' | 'free' | 'copy') => {
    setMode(nextMode);
    setDockKind(nextMode);
    setErrorMsg(null);
    if (nextMode === 'free') {
      searchParams.set('modo', 'livre');
    } else if (nextMode === 'copy') {
      searchParams.set('modo', 'copiar');
    } else {
      searchParams.delete('modo');
    }
    setSearchParams(searchParams, { replace: true });
  };

  // --- Copiar foto: a pessoa manda uma foto, a IA descreve só o cenário
  // (5 campos, nunca o rosto) e monta o prompt pronto. Se tem pessoa na
  // foto, o app pergunta se ela quer copiar o estilo e a roupa também. ---
  const emptyCopyFields: CopySceneFields = { outfit: '', environment: '', pose: '', lighting: '', style: '' };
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
  const [copyImagePath, setCopyImagePath] = useState<string | null>(null);
  const [copySaving, setCopySaving] = useState(false);
  const [copySavedNotice, setCopySavedNotice] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [myScenarios, setMyScenarios] = useState<UserScenarioItem[]>([]);
  const [myScenariosLoading, setMyScenariosLoading] = useState(false);
  const [myScenariosLoaded, setMyScenariosLoaded] = useState(false);

  const loadMyScenarios = useCallback(async () => {
    setMyScenariosLoading(true);
    try {
      setMyScenarios(await listUserScenarios());
      setMyScenariosLoaded(true);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Não foi possível carregar seus cenários',
        description: err instanceof Error ? err.message : 'Tente de novo.',
      });
    } finally {
      setMyScenariosLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (mode === 'copy' && !myScenariosLoaded) {
      void loadMyScenarios();
    }
  }, [mode, myScenariosLoaded, loadMyScenarios]);

  useEffect(() => {
    const aba = searchParams.get('aba');
    if (aba === 'salvos') {
      setCopyActiveTab('saved');
    }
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
  };

  const handleCopyGenerateHere = () => {
    if (!copyDescription) return;
    hasEditedScenarioFieldsRef.current = true;
    setHasCustomizedScenarioState(true);
    const { effectiveFields } = copyPromptComposition;
    setOutfit(effectiveFields.outfit);
    setEnvironment(effectiveFields.environment);
    setPose(effectiveFields.pose);
    setLighting(effectiveFields.lighting);
    setStyle(effectiveFields.style);
    setFreePrompt(copyPromptPreview);
    handleModeSwitch('free');
  };

  const handleCopySaveScenario = async () => {
    if (!copyDescription || copySaving) return;
    if (!copyTitle.trim()) {
      setCopyDescribeError('Dê um título para o cenário antes de salvar.');
      return;
    }
    setCopySaving(true);
    try {
      let imagePath = copyImagePath;
      if (!imagePath && copyPhoto?.file) {
        imagePath = await uploadUserScenePhoto(copyPhoto.file);
        setCopyImagePath(imagePath);
      }
      const { effectiveFields } = copyPromptComposition;
      const saved = await saveUserScenario({
        title: copyTitle,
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
      setCopySavedNotice(true);
    } catch (err) {
      setCopyDescribeError(err instanceof Error ? err.message : 'Não foi possível salvar o cenário.');
    } finally {
      setCopySaving(false);
    }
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
        title: 'Não foi possível excluir o cenário',
        description: err instanceof Error ? err.message : 'Tente de novo.',
      });
    }
  };

  const copyPanelProps = {
    userCredits: user?.credits ?? 0,
    hasFaces: faces.length > 0,
    onOpenFaceUpload: () => setFaceUploadModalOpen(true),
    photo: copyPhoto,
    onPhotoSelect: handleCopyPhotoSelect,
    onPhotoClear: handleCopyPhotoClear,
    description: copyDescription,
    describing: copyDescribing,
    onDescribe: handleCopyDescribe,
    describeError: copyDescribeError,
    title: copyTitle,
    onTitleChange: setCopyTitle,
    fields: copyFields,
    onFieldsChange: setCopyFields,
    withPersonStyle: copyWithPersonStyle,
    onChoosePersonStyle: handleCopyChoosePersonStyle,
    preGoal: copyPreGoal,
    onPreGoalChange: handleCopyPreGoalChange,
    includeFlags: copyIncludeFlags,
    onIncludeFlagToggle: handleCopyIncludeFlagToggle,
    variation: copyVariation,
    onVariationChange: handleCopyVariationChange,
    cameraPreset: copyCameraPreset,
    onCameraPresetChange: handleCopyCameraPresetChange,
    framingPreset: copyFramingPreset,
    onFramingPresetChange: setCopyFramingPreset,
    quickModifiers: copyQuickModifiers,
    onQuickModifierToggle: handleCopyQuickModifierToggle,
    extraNote: copyExtraNote,
    onExtraNoteChange: setCopyExtraNote,
    aspectRatio,
    onAspectRatioChange: setAspectRatio,
    useNegativePrompt,
    onNegativePromptChange: setUseNegativePrompt,
    hasEditsToRestore: copyHasEditsToRestore,
    onRestoreOriginal: handleCopyRestoreOriginal,
    promptPreview: copyPromptPreview,
    copiedPrompt,
    onCopyPrompt: handleCopyPromptCopy,
    onGenerateHere: handleCopyGenerateHere,
    onSaveScenario: handleCopySaveScenario,
    saving: copySaving,
    savedNotice: copySavedNotice,
    activeTab: copyActiveTab,
    onTabChange: (tab: 'editor' | 'saved') => {
      setCopyActiveTab(tab);
      const nextParams = new URLSearchParams(searchParams);
      if (tab === 'saved') {
        nextParams.set('aba', 'salvos');
      } else {
        nextParams.delete('aba');
      }
      setSearchParams(nextParams, { replace: true });
    },
    myScenarios,
    myScenariosLoading,
    onLoadScenario: handleCopyLoadScenario,
    onDeleteScenario: handleCopyDeleteScenario,
  };

  const handleEnhanceDescription = async () => {
    setErrorMsg(null);
    if (!freePrompt.trim()) {
      setErrorMsg('Escreva uma ideia inicial antes de usar Melhorar minha descrição.');
      return;
    }
    // Fase 1: melhoria automática desativada — precisa de chave secreta e
    // chega na Fase 2 via Edge Function. Nenhum crédito é descontado.
    setErrorMsg('Melhoria automática em breve — estamos ativando os servidores de IA.');
  };

  const runGeneration = async (isVariation = false) => {
    void isVariation;
    setErrorMsg(null);
    if (dockKind === 'video') {
      setErrorMsg(
        'Criação de vídeos com o seu rosto chega na Fase 3, em breve. Nenhum crédito foi descontado.'
      );
      return;
    }
    // Fase 1: geração desativada — precisa de chave secreta e chega na
    // Fase 2 via Edge Function. Nenhum crédito é descontado; mostra a tela
    // de lista de espera quando não há conta logada.
    setErrorMsg('Geração em breve — estamos ativando nossa infraestrutura de imagem.');
    setBetaWaitlistMode(true);
  };

  const handleToggleItemFavorite = async (id: string) => {
    setTogglingFavoriteId(id);
    try {
      const favorite = await toggleFavorite(id);
      setLibraryItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, favorite } : item))
      );
      setSelectedItem((prev) => (prev && prev.id === id ? { ...prev, favorite } : prev));
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Falha ao favoritar',
        description: err instanceof Error ? err.message : 'Não foi possível atualizar a foto.',
      });
    } finally {
      setTogglingFavoriteId(null);
    }
  };

  const handleShareItem = async (item: GenerationItem) => {
    const shareText = `Minha foto criada no PromptFace: ${item.scenarioTitle}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'PromptFace',
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await navigator.clipboard.writeText(`${shareText} — ${window.location.origin}`);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  /**
   * Compartilha o cenário com o convite junto: quem abrir o link cai na
   * criação já naquele cenário, com o código de quem indicou.
   */
  const handleShareScenarioInvite = async (scenarioId = selectedScenarioId) => {
    if (!user) return;
    try {
      const code = await getMyInviteCode();
      const link = `${window.location.origin}${buildScenarioInviteLink(scenarioId, code)}`;
      const shareText = `Cria sua foto nesse cenário no PromptFace: ${link}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'PromptFace', text: shareText, url: link });
          return;
        } catch {
          // Fallback to copy
        }
      }
      await navigator.clipboard.writeText(link);
      setCopiedInviteNotice(true);
      setTimeout(() => setCopiedInviteNotice(false), 2500);
    } catch {
      addToast({
        variant: 'info',
        title: 'Não foi possível gerar o link de convite',
        description: 'Tente novamente em instantes.',
      });
    }
  };

  // Troca de modelo ali mesmo no /criar: vale na hora para a próxima
  // foto (custo recalculado pelo modelo efetivo) e é salva no Perfil
  // Visual para valer nas próximas visitas. Se o salvamento falhar, a
  // escolha local continua valendo nesta sessão.
  const handlePreferredModelChange = (next: PreferredAiModelId) => {
    setPreferredModel(next);
    void updateMyPreferredModel(next).catch(() => {});
  };

  const hasFaces = faces.length > 0;
  const effectiveGenerationModel = resolveEffectiveModel(
    user?.planId ?? 'free_trial',
    preferredModel,
    user?.credits ?? 0
  );
  const generationCost =
    effectiveGenerationModel.model === 'gemini-nano-banana-pro'
      ? CREDIT_COSTS.generate_pro
      : CREDIT_COSTS.generate;
  const modelLabel = getPreferredAiModelOption(effectiveGenerationModel.model).shortLabel;
  const hasEnoughCredits = (user?.credits ?? 0) >= generationCost;
  const falQuota = config.falQuota;
  const falBlocked = Boolean(falQuota?.active && falQuota.exhausted);

  const customizedCount = countCustomizedSceneFields({
    mode,
    outfit,
    environment,
    pose,
    lighting,
    style,
    defaults: selectedScenario,
    defaultLightingFallback: CUSTOMIZATION_OPTIONS.lighting[0],
    defaultStyleFallback: CUSTOMIZATION_OPTIONS.styles[0],
  });
  const hasAnyCustomization = customizedCount > 0;
  const generationProgress = computeGenerationProgress(loadingMsgIdx, LOADING_MESSAGES);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-5 min-h-[calc(100vh-4rem)] flex flex-col justify-between gap-6">
      <div className="space-y-5 sm:space-y-6">
        <CreateTour open={tourOpen && mode !== 'copy'} onOpenChange={setTourOpen} />

        {/* Alertas de status contextuais (sem esconder a biblioteca) */}
        {!loadingProfile && !hasFaces && (
          <div
            role="region"
            aria-label="Aviso de Perfil Visual"
            className="rounded-2xl border border-violet-600/60 bg-white dark:border-[#7C3AED]/70 dark:bg-[#17171F] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm dark:shadow-none"
          >
            <div className="space-y-0.5">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                Envie pelo menos 1 foto do seu rosto para ativar a criação
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Suas referências privadas garantem que cada cenário preserve exatamente sua fisionomia e iluminação natural.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFaceUploadModalOpen(true)}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white whitespace-nowrap shrink-0 hover:brightness-110 transition-all"
            >
              Enviar meu rosto agora
            </button>
          </div>
        )}

        {!hasEnoughCredits && (
          <div className="rounded-2xl border border-amber-600/45 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-amber-950 dark:text-white">
                  Saldo baixo para novas gerações
                </p>
                <p className="text-xs text-amber-900 dark:text-[#A1A1AA]">
                  Você possui {user?.credits ?? 0} créditos. Cada foto custa {generationCost} créditos.
                </p>
              </div>
            </div>
            <Link
              to="/planos"
              className="px-4 py-2 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 bg-white hover:bg-violet-50 dark:border-[#7C3AED] dark:bg-transparent dark:text-white whitespace-nowrap shrink-0 dark:hover:bg-[#7C3AED]/15"
            >
              Ver planos
            </Link>
          </div>
        )}

        {falBlocked && (
          <div
            role="alert"
            className="rounded-2xl bg-amber-50 border border-amber-600/45 text-amber-950 dark:bg-amber-950/35 dark:border-amber-500/40 px-4 py-3 text-xs dark:text-amber-200"
          >
            Limite de proteção atingido: as {falQuota?.limit ?? 12} gerações gratuitas de proteção do beta já foram usadas.
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50 border border-red-600/45 text-red-950 dark:bg-red-950/40 dark:border-red-500/40 px-4 py-3 text-xs dark:text-red-200 flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Fechar aviso"
              className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {betaWaitlistMode && !user && (
          <PriorityWaitlistCard
            idPrefix="create-waitlist"
            source="generation"
            badgeText="Beta fechado · Acesso por ondas"
            title="Geração em breve — garanta sua vaga na 1ª onda"
            description="Nenhum crédito foi descontado da sua conta. Nossa infraestrutura de geração está em fase final de ativação — entre na lista prioritária para receber acesso imediato e desbloquear créditos extras convidando amigos."
            ctaLabel="Entrar na lista"
            footerSlot={
              <div className="pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setBetaWaitlistMode(false)}
                  className="text-xs font-medium text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white underline"
                >
                  Voltar para a biblioteca
                </button>
              </div>
            }
          />
        )}

        {/* No modo Copiar, o painel ocupa o lugar da biblioteca, em vez de
            flutuar por cima das fotos; nos outros modos aparece a biblioteca. */}
        {mode === 'copy' ? (
          <section aria-label="Copiar foto" className="space-y-4">
            <CopyScenePanel {...copyPanelProps} />
          </section>
        ) : (
          <section aria-labelledby="results-library-heading" className="space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <h1
                  id="results-library-heading"
                  className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
                >
                  Resultados
                </h1>
                <span className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold font-mono-num text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-[#A1A1AA]">
                  {filteredLibraryItems.length}
                </span>
              </div>

              {libraryItems.length > 1 && (
                <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-[#A1A1AA]">
                  <GripVertical className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  Arraste as fotos para mudar a ordem
                </span>
              )}

              <div
                role="tablist"
                aria-label="Filtrar resultados"
                className="inline-flex h-9 items-center rounded-xl bg-slate-100 p-1 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={libraryFilter === 'all'}
                  onClick={() => setLibraryFilter('all')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    libraryFilter === 'all'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  Todas
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={libraryFilter === 'favorites'}
                  onClick={() => setLibraryFilter('favorites')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    libraryFilter === 'favorites'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  <span>Favoritas</span>
                  {favoritesCount > 0 && (
                    <span className="font-mono-num opacity-85">({favoritesCount})</span>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] sm:w-56 sm:flex-initial">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#A1A1AA] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder="Buscar por cenário ou descrição..."
                  aria-label="Buscar fotos geradas"
                  className="h-9 w-full rounded-xl border border-slate-300 bg-white pl-8 pr-8 text-xs text-slate-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none dark:border-white/12 dark:bg-[#13121B] dark:text-white dark:placeholder:text-[#71717A] dark:focus:border-[#8B5CF6]"
                />
                {libraryQuery && (
                  <button
                    type="button"
                    onClick={() => setLibraryQuery('')}
                    aria-label="Limpar busca de resultados"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <Link
                to="/meu-espaco"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:border-violet-600 hover:text-slate-950 dark:border-white/10 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6] dark:hover:text-white transition-colors"
              >
                <FolderHeart className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <span>Meu Espaço</span>
                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              </Link>

              {/* Status do Perfil Visual compacto e refinado */}
              {!loadingProfile && !hasFaces ? (
                <button
                  type="button"
                  onClick={() => setFaceUploadModalOpen(true)}
                  data-tour="upload"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-3 text-xs font-semibold text-white shadow-sm shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Enviar rosto</span>
                </button>
              ) : (
                <Link
                  to="/perfil-visual"
                  data-tour="upload"
                  className="group inline-flex h-9 items-center gap-2 rounded-xl border border-slate-300 bg-white pl-1.5 pr-3 text-xs font-medium text-slate-800 shadow-xs transition-all hover:border-violet-600 hover:bg-violet-50/40 dark:border-white/12 dark:bg-[#161520] dark:text-zinc-100 dark:hover:border-[#8B5CF6]/70 dark:hover:bg-[#1D1B2A]"
                >
                  <ProfileAvatar
                    faces={faces}
                    seed={user?.id || user?.email}
                    getMediaUrl={getMediaUrl}
                    size="xs"
                    className="shadow-none ring-1 ring-[#8B5CF6]/35 group-hover:ring-[#A855F7]/70 transition-all"
                  />
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                    <span>
                      {faces.length} {faces.length === 1 ? 'rosto salvo' : 'rostos salvos'}
                    </span>
                  </span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => setTourOpen((prev) => !prev)}
                aria-expanded={tourOpen}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                  tourOpen
                    ? 'border-violet-600 bg-violet-50 text-violet-900 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-violet-600 hover:text-slate-950 dark:border-white/10 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6] dark:hover:text-white'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <span>Como usar</span>
              </button>
            </div>
          </div>

          {libraryError ? (
            <div className="rounded-2xl border border-red-500/40 bg-red-50 dark:bg-red-950/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-red-900 dark:text-red-200">{libraryError}</p>
              <button
                type="button"
                onClick={() => void loadLibrary()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-white px-3.5 py-2 text-xs font-semibold text-red-900 hover:bg-red-100 dark:bg-white/5 dark:text-white dark:hover:bg-red-500/20"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : loadingLibrary ? (
            <MediaCardSkeletonGrid
              count={4}
              aspectClassName="aspect-[3/4]"
              columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
              testId="create-library-skeleton-grid"
            />
          ) : filteredLibraryItems.length === 0 && !generating ? (
            libraryItems.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#13121A] p-4 sm:p-6">
                {mode === 'preset' && selectedScenario ? (
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
                    {/* Prévia do cenário ativo */}
                    <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-white/12 flex flex-col">
                      <div className="relative aspect-[4/5] lg:aspect-auto lg:flex-1 lg:min-h-[360px] w-full overflow-hidden">
                        <ImageWithFallback
                          src={getMediaUrl(selectedScenario.image)}
                          alt={selectedScenario.title}
                          showSkeleton
                          className="h-full w-full object-cover object-top"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-4 space-y-1">
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#C4B5FD]">
                            {selectedScenario.categoryName}
                          </span>
                          <h2 className="font-display text-lg font-bold text-white leading-snug">
                            {selectedScenario.title}
                          </h2>
                          <p className="text-xs text-white/80 line-clamp-2">
                            {selectedScenario.description}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#0E0D14] px-3.5 py-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setScenarioPickerOpen(true)}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#C4B5FD] hover:text-white"
                        >
                          <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Explorar todos ({activeScenarios.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModeSwitch('copy')}
                          className="inline-flex items-center gap-1 text-white/80 hover:text-white"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copiar foto</span>
                        </button>
                      </div>
                    </div>

                    {/* Estúdio interativo de escolha rápida */}
                    <div className="lg:col-span-7 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                              Escolha um cenário rápido ou personalize na barra abaixo
                            </h2>
                            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                              Toque em qualquer miniatura para atualizar o estúdio na hora.
                            </p>
                          </div>
                        </div>

                        {/* Categorias rápidas */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                          <button
                            type="button"
                            onClick={() => handleCategoryChange('all')}
                            className={`shrink-0 rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              selectedCategoryFilter === 'all'
                                ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                                : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                            }`}
                          >
                            Todas
                          </button>
                          {categories.slice(0, 6).map((cat) => {
                            const active = selectedCategoryFilter === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => handleCategoryChange(cat.id)}
                                className={`shrink-0 rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                                  active
                                    ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                                }`}
                              >
                                {cat.name}
                              </button>
                            );
                          })}
                        </div>

                        {/* Grade de seleção rápida (6 cenários) */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {filteredScenarios.slice(0, 6).map((s) => {
                            const isSelected = s.id === selectedScenarioId;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setSelectedScenarioId(s.id)}
                                className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                                  isSelected
                                    ? 'border-violet-600 ring-2 ring-violet-600/35 dark:border-[#8B5CF6]'
                                    : 'border-slate-200 bg-slate-50 hover:border-violet-500 dark:border-white/10 dark:bg-[#0B0B10]'
                                }`}
                              >
                                <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                                  <ImageWithFallback
                                    src={getMediaUrl(s.image)}
                                    alt={s.title}
                                    showSkeleton
                                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.04]"
                                  />
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent"
                                  />
                                  {isSelected && (
                                    <span className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#7C3AED] text-white shadow">
                                      <Check className="h-3 w-3" aria-hidden="true" />
                                    </span>
                                  )}
                                  <span className="absolute inset-x-2 bottom-1.5 truncate text-[11px] font-semibold text-white">
                                    {s.title}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-[#0E0D14]">
                        <span className="text-slate-600 dark:text-[#A1A1AA]">
                          Modelo ativo: <strong className="text-slate-950 dark:text-white">{modelLabel}</strong> · Proporção{' '}
                          <strong className="text-slate-950 dark:text-white">{aspectRatio}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleModeSwitch('free')}
                          className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline dark:text-[#C4B5FD]"
                        >
                          <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Prefiro escrever do zero</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                          Ideias prontas para começar na Criação Livre
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                          Clique em qualquer modelo abaixo para preencher a barra e personalizar do seu jeito.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleModeSwitch('preset')}
                        className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-violet-600 dark:border-white/15 dark:bg-[#191824] dark:text-white"
                      >
                        <LayoutGrid className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                        <span>Voltar aos cenários prontos</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {FREE_PROMPT_STARTERS.map((starter) => (
                        <button
                          key={starter.title}
                          type="button"
                          onClick={() => setFreePrompt(starter.prompt)}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-violet-500 hover:bg-violet-50/40 dark:border-white/10 dark:bg-[#0B0B10] dark:hover:border-[#8B5CF6] dark:hover:bg-[#191824]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-950 dark:text-white">
                              {starter.title}
                            </span>
                            <span className="text-[11px] font-medium text-violet-700 dark:text-[#C4B5FD]">
                              {starter.subtitle}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-600 dark:text-[#A1A1AA] line-clamp-2">
                            {starter.prompt}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 dark:border-white/12 dark:bg-[#121119]/80 px-6 py-10 text-center space-y-3">
                <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                  Nenhuma foto encontrada com esse filtro
                </h3>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Tente limpar a busca ou voltar para a aba Todas.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryFilter('all');
                    setLibraryQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-700 px-4 py-2 text-xs font-semibold text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                >
                  Limpar filtros
                </button>
              </div>
            )
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {generating && (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="create-generation-progress-card"
                  className="relative aspect-[3/4] rounded-2xl border border-violet-500/60 bg-white dark:bg-[#14131D] p-4 flex flex-col items-center justify-center text-center gap-3.5 overflow-hidden shadow-lg shadow-[#7C3AED]/15"
                >
                  <div className="absolute inset-0 skeleton-violet opacity-65" aria-hidden="true" />
                  <div className="relative z-10 w-full flex flex-col items-center gap-2.5">
                    <ButtonSpinner size="md" className="text-violet-700 dark:text-[#A855F7]" />
                    <span className="rounded-full border border-violet-500/30 bg-white/85 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-violet-900 dark:border-white/15 dark:bg-[#08080C]/80 dark:text-[#DDD6FE]">
                      Etapa {generationProgress.stepNumber} de {generationProgress.totalSteps} · {generationProgress.percent}%
                    </span>
                    <p className="font-display text-xs sm:text-sm font-semibold text-slate-950 dark:text-white">
                      {generationProgress.label}
                    </p>
                    <div
                      className="w-full max-w-[180px] h-1.5 rounded-full bg-slate-200/90 dark:bg-white/15 overflow-hidden"
                      role="progressbar"
                      aria-valuenow={generationProgress.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="Progresso da criação da foto"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] transition-all duration-500 ease-out"
                        style={{ width: `${generationProgress.percent}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-[#A1A1AA] line-clamp-2">
                      {mode === 'preset'
                        ? selectedScenario?.title || 'Montando cenário'
                        : freePrompt.trim() || 'Criação livre'}
                    </p>
                  </div>
                </div>
              )}

              {filteredLibraryItems.map((item, idx) => {
                const isToggling = togglingFavoriteId === item.id;
                const itemModelShort = getPreferredAiModelOption(
                  normalizePreferredAiModel(item.model)
                ).shortLabel;
                const shortDate = formatShortCreationDate(item.createdAt);
                const staggerMs = Math.min(idx, 10) * 40;

                const isDragging = draggedLibraryId === item.id;
                const isDragOver = dragOverLibraryId === item.id && !isDragging;

                return (
                  <motion.article
                    key={item.id}
                    layout
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    style={{ animationDelay: `${staggerMs}ms` }}
                    draggable
                    onDragStartCapture={handleLibraryDragStart(item.id)}
                    onDragOver={handleLibraryDragOver(item.id)}
                    onDrop={handleLibraryDrop()}
                    onDragEndCapture={handleLibraryDragEnd}
                    aria-grabbed={isDragging}
                    className={`pf-card-enter group relative aspect-[3/4] rounded-2xl border border-slate-300 bg-slate-950 overflow-hidden shadow-sm hover:shadow-xl hover:shadow-[#7C3AED]/15 hover:border-violet-500/70 dark:border-white/10 dark:hover:border-[#8B5CF6]/70 dark:hover:shadow-[#8B5CF6]/20 transition-all duration-200 ease-out cursor-grab active:cursor-grabbing ${
                      isDragging
                        ? 'scale-[1.04] opacity-60 ring-2 ring-violet-500 z-10'
                        : isDragOver
                          ? 'ring-2 ring-violet-400/80'
                          : 'hover:scale-[1.02]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      aria-label={`Abrir foto ${item.scenarioTitle}`}
                      className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                    >
                      <ImageWithFallback
                        src={getMediaUrl(item.url)}
                        alt={item.scenarioTitle}
                        showSkeleton
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07070B] via-[#07070B]/75 to-transparent pt-14 pb-3 px-3"
                        aria-hidden="true"
                      >
                        <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2 leading-snug">
                          {item.scenarioTitle}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-white/75 font-mono-num">
                          <span className="hidden sm:inline truncate">{itemModelShort}</span>
                          <span className="sm:hidden truncate">{item.categoryName}</span>
                          {shortDate && <span className="shrink-0">{shortDate}</span>}
                        </div>
                      </div>
                    </button>

                    <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#08080C]/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                        <ImageIcon className="w-3 h-3 text-[#C4B5FD]" aria-hidden="true" />
                        <span>{item.aspectRatio || '3:4'}</span>
                      </span>
                    </div>

                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                      <Link
                        to={`/studio?foto=${item.id}`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Editar ${item.scenarioTitle} no Studio`}
                        title="Editar no Studio"
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#08080C]/75 text-white/90 backdrop-blur-sm transition-all hover:bg-[#7C3AED] hover:text-white"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                      <a
                        href={getMediaUrl(item.url)}
                        download={`promptface-${item.id}.png`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Baixar ${item.scenarioTitle}`}
                        title="Baixar foto"
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#08080C]/75 text-white/90 backdrop-blur-sm transition-all hover:bg-[#7C3AED] hover:text-white"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleItemFavorite(item.id);
                        }}
                        aria-label={item.favorite ? 'Remover dos favoritos' : 'Favoritar foto'}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-sm transition-colors ${
                          item.favorite
                            ? 'border-pink-400/60 bg-pink-500/25 text-white'
                            : 'border-white/15 bg-[#08080C]/70 text-white/85 hover:bg-[#08080C] hover:text-white'
                        }`}
                      >
                        {isToggling ? (
                          <ButtonSpinner size="sm" />
                        ) : (
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              item.favorite ? 'fill-[#EC4899] text-[#EC4899]' : ''
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>
        )}
      </div>

      {/* Barra fixa inferior do Estúdio — fora do modo Copiar foto, que
          tem o painel próprio e não usa a barra de geração. */}
      {mode !== 'copy' && (
        <CreateDock
        mode={mode}
        onModeChange={handleModeSwitch}
        dockKind={dockKind}
        onDockKindChange={(nextKind) => {
          setDockKind(nextKind);
          if (nextKind === 'preset' || nextKind === 'free' || nextKind === 'copy') {
            handleModeSwitch(nextKind);
          }
        }}
        copy={copyPanelProps}
        categories={categories}
        selectedCategoryFilter={selectedCategoryFilter}
        onCategoryChange={handleCategoryChange}
        scenarios={activeScenarios}
        filteredScenarios={filteredScenarios}
        selectedScenarioId={selectedScenarioId}
        selectedScenario={selectedScenario}
        onScenarioChange={(id) => setSelectedScenarioId(id)}
        onOpenScenarioPicker={() => setScenarioPickerOpen(true)}
        freePrompt={freePrompt}
        onFreePromptChange={setFreePrompt}
        enhancedDraft={enhancedDraft}
        onEnhancedDraftChange={setEnhancedDraft}
        enhancing={enhancing}
        onEnhanceDescription={handleEnhanceDescription}
        outfit={outfit}
        onOutfitChange={(value) => {
          hasEditedScenarioFieldsRef.current = true;
          setHasCustomizedScenarioState(true);
          setOutfit(value);
        }}
        environment={environment}
        onEnvironmentChange={(value) => {
          hasEditedScenarioFieldsRef.current = true;
          setHasCustomizedScenarioState(true);
          setEnvironment(value);
        }}
        pose={pose}
        onPoseChange={(value) => {
          hasEditedScenarioFieldsRef.current = true;
          setHasCustomizedScenarioState(true);
          setPose(value);
        }}
        lighting={lighting}
        onLightingChange={(value) => {
          hasEditedScenarioFieldsRef.current = true;
          setHasCustomizedScenarioState(true);
          setLighting(value);
        }}
        style={style}
        onStyleChange={(value) => {
          hasEditedScenarioFieldsRef.current = true;
          setHasCustomizedScenarioState(true);
          setStyle(value);
        }}
        aspectRatio={aspectRatio}
        onAspectRatioChange={setAspectRatio}
        customizedCount={customizedCount}
        hasAnyCustomization={hasAnyCustomization}
        onRestoreDefaults={handleRestoreDefaults}
        modelLabel={modelLabel}
        preferredModel={preferredModel}
        onPreferredModelChange={handlePreferredModelChange}
        useNegativePrompt={useNegativePrompt}
        onNegativePromptChange={setUseNegativePrompt}
        userCredits={user?.credits ?? 0}
        costCredits={generationCost}
        hasFaces={hasFaces}
        hasEnoughCredits={hasEnoughCredits}
        generating={generating}
        generationProgress={generationProgress}
        falBlocked={falBlocked}
        falLimit={falQuota?.limit ?? 12}
        canShareInvite={Boolean(user)}
        copiedInviteNotice={copiedInviteNotice}
        onShareScenarioInvite={() => void handleShareScenarioInvite(selectedScenarioId)}
        onOpenFaceUpload={() => setFaceUploadModalOpen(true)}
        onGenerate={() => void runGeneration(false)}
        getMediaUrl={getMediaUrl}
        />
      )}

      {/* Modal: Detalhe / Lightbox de uma foto da biblioteca */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes da foto ${selectedItem.scenarioTitle}`}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-300 bg-white dark:border-white/15 dark:bg-[#13121A] shadow-2xl grid grid-cols-1 lg:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lg:col-span-7 relative bg-slate-950 flex items-center justify-center min-h-[300px] overflow-hidden">
              {/* Fundo desfocado com a mesma imagem: preenche as sobras
                  ao redor da foto, em vez de deixar faixas escuras. */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-cover bg-center blur-2xl scale-110 opacity-60"
                style={{ backgroundImage: `url(${getMediaUrl(selectedItem.url)})` }}
              />
              <div aria-hidden="true" className="absolute inset-0 bg-slate-950/30" />
              <ImageWithFallback
                src={getMediaUrl(selectedItem.url)}
                alt={selectedItem.scenarioTitle}
                className="relative w-full max-h-[75vh] object-contain"
              />
              <div className="absolute bottom-3 left-3 text-xs text-white bg-[#08080C]/85 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/15">
                Foto gerada por IA {selectedItem.synthIdMarked ? '· Assinatura digital' : ''}
              </div>
            </div>

            <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                      {selectedItem.categoryName}
                    </p>
                    <h2 className="mt-1 font-display text-lg font-bold text-slate-950 dark:text-white">
                      {selectedItem.scenarioTitle}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Fechar detalhes da foto"
                    onClick={() => setSelectedItem(null)}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-white/12 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {selectedItem.promptUsed && (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA] rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#0B0B10] line-clamp-5">
                    {selectedItem.promptUsed}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <a
                  href={getMediaUrl(selectedItem.url)}
                  download={`promptface-${selectedItem.id}.png`}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  Baixar em alta resolução
                </a>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => {
                      setSelectedItem(null);
                      void runGeneration(false);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-violet-700 text-xs font-medium text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 disabled:opacity-50"
                  >
                    {generating ? (
                      <ButtonSpinner size="xs" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{generating ? 'Gerando...' : 'Gerar novamente'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => {
                      setSelectedItem(null);
                      void runGeneration(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-violet-700 text-xs font-medium text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 disabled:opacity-50"
                  >
                    {generating ? (
                      <ButtonSpinner size="xs" />
                    ) : (
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{generating ? 'Criando...' : 'Criar variações'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={togglingFavoriteId === selectedItem.id}
                    onClick={() => void handleToggleItemFavorite(selectedItem.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors disabled:opacity-60 ${
                      selectedItem.favorite
                        ? 'border-pink-600 bg-pink-50 text-pink-950 dark:border-[#EC4899] dark:bg-[#EC4899]/15 dark:text-white'
                        : 'border-slate-300 text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5'
                    }`}
                  >
                    {togglingFavoriteId === selectedItem.id ? (
                      <ButtonSpinner size="xs" />
                    ) : (
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          selectedItem.favorite ? 'fill-[#EC4899] text-[#EC4899]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {togglingFavoriteId === selectedItem.id
                        ? 'Salvando...'
                        : selectedItem.favorite
                          ? 'Favoritada'
                          : 'Favoritar'}
                    </span>
                  </button>

                  <Link
                    to={`/studio?foto=${selectedItem.id}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Editar no Studio</span>
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => void handleShareItem(selectedItem)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5"
                >
                  {copiedNotice ? (
                    <>
                      <AnimatedCheckmark size="sm" />
                      <span>Link copiado para compartilhar</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-4 h-4" aria-hidden="true" />
                      <span>Compartilhar</span>
                    </>
                  )}
                </button>

                {user && selectedItem.scenarioId && (
                  <button
                    type="button"
                    onClick={() => void handleShareScenarioInvite(selectedItem.scenarioId)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-violet-600/40 bg-violet-600/10 text-xs font-medium text-violet-700 hover:bg-violet-600/20 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/10 dark:text-[#A855F7] dark:hover:bg-[#8B5CF6]/20"
                  >
                    {copiedInviteNotice ? (
                      <AnimatedCheckmark size="sm" />
                    ) : (
                      <Gift className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {copiedInviteNotice
                        ? 'Link com convite copiado'
                        : 'Compartilhar cenário com meu convite'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: escolher cenário vendo as fotos */}
      {scenarioPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Escolher cenário vendo as fotos"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center sm:justify-center"
          onClick={() => setScenarioPickerOpen(false)}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#12121A] border border-slate-300 dark:border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-4 pb-3 border-b border-slate-200 dark:border-white/10 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                    Escolher vendo as fotos
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                    {pickerScenarios.length}{' '}
                    {pickerScenarios.length === 1 ? 'cenário' : 'cenários'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar escolha de cenário"
                  onClick={() => setScenarioPickerOpen(false)}
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-[#A1A1AA] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={scenarioPickerQuery}
                  onChange={(e) => setScenarioPickerQuery(e.target.value)}
                  placeholder="Buscar cenário (ex.: Dubai, CEO, Paris)"
                  aria-label="Buscar cenário"
                  className="w-full min-h-[44px] pl-10 pr-9 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 dark:bg-[#17171F] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/70 focus:outline-none focus:border-[#8B5CF6]"
                />
                {scenarioPickerQuery && (
                  <button
                    type="button"
                    onClick={() => setScenarioPickerQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto px-4 sm:px-5 py-4">
              {pickerScenarios.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-[#A1A1AA] text-center py-8">
                  Nenhum cenário encontrado para &ldquo;{scenarioPickerQuery.trim()}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {pickerScenarios.map((s) => {
                    const active = s.id === selectedScenarioId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedScenarioId(s.id);
                          setScenarioPickerOpen(false);
                        }}
                        aria-pressed={active}
                        className={`text-left rounded-2xl border overflow-hidden transition-colors ${
                          active
                            ? 'border-violet-600 ring-2 ring-violet-600/40 dark:border-[#8B5CF6]'
                            : 'border-slate-300 dark:border-white/10 hover:border-violet-500 dark:hover:border-[#8B5CF6]/60'
                        }`}
                      >
                        <span className="relative block aspect-[5/6] overflow-hidden bg-slate-900">
                          <ImageWithFallback
                            src={getMediaUrl(s.image)}
                            alt={s.title}
                            showSkeleton
                            className="w-full h-full origin-top scale-[1.1] object-cover object-top"
                          />
                          {active && (
                            <span className="absolute top-2 right-2 inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#7C3AED] text-white">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            </span>
                          )}
                        </span>
                        <span className="block p-3">
                          <span className="block text-[11px] text-slate-600 dark:text-[#A1A1AA] truncate">
                            {s.categoryName}
                          </span>
                          <span className="block text-xs font-semibold text-slate-950 dark:text-white line-clamp-2">
                            {s.title}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <QuickFaceUploadModal
        open={faceUploadModalOpen}
        onClose={() => setFaceUploadModalOpen(false)}
        onUploaded={(newFace) => {
          setFaces((prev) => [newFace, ...prev]);
          addToast({
            variant: 'success',
            title: 'Rosto salvo com sucesso',
            description: 'Sua selfie já está ativa para preservar sua identidade.',
          });
        }}
      />
    </div>
  );
}
