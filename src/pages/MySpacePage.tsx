import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Link, useSearchParams } from 'react-router-dom';
import JSZip from 'jszip';
import {
  Archive,
  Check,
  CheckSquare,
  Columns2,
  Copy,
  Download,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Heart,
  HelpCircle,
  History,
  ImagePlus,
  Info,
  LogOut,
  Maximize2,
  MoreVertical,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  batchDeleteGenerations,
  batchMoveToFolder,
  batchSetTags,
  createFolder,
  deleteFolder,
  deleteGeneration,
  getCredits,
  getSubscription,
  getVisualProfile,
  listFaces,
  listFolders,
  listGenerations,
  moveGenerationToFolder,
  removeFolderCover,
  renameFolder,
  saveFolderOrder,
  setFolderCover,
  setGenerationPublic,
  setGenerationTags,
  toggleFavorite,
} from '../lib/db';
import { useToast } from '../context/ToastContext';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { MediaCardSkeletonGrid, MetricCardSkeletonRow } from '../components/CardSkeleton';
import { MySpaceDashboard } from '../components/MySpaceDashboard';
import { MySpaceActivityHistory } from '../components/MySpaceActivityHistory';
import { PhotoLightboxModal } from '../components/PhotoLightboxModal';
import { PhotoComparisonModal } from '../components/PhotoComparisonModal';
import { FloatingBatchToolbar } from '../components/FloatingBatchToolbar';
import { MySpaceOnboardingTour } from '../components/MySpaceOnboardingTour';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { Tooltip } from '../components/Tooltip';
import { resolveProfileAvatarDisplay } from '../shared/defaultAvatars';
import type { VisualProfileData } from '../shared/rules';
import { getPreferredAiModelOption } from '../shared/aiModels';
import {
  canCompareSelectedPhotos,
  resolveComparisonPair,
  swapComparisonPair,
} from '../shared/photoCompare';
import {
  ARTISTIC_FILTERS,
  SOCIAL_EXPORT_FORMATS,
  buildDownloadFilename,
  getArtisticFilter,
  renderBlobWithArtisticFilter,
  type ArtisticFilterId,
  type SocialExportFormatId,
} from '../shared/artisticFilters';
import { formatPhotoExifMetadata } from '../shared/photoMetadata';
import { buildShareCaption } from '../shared/socialShare';
import {
  SUGGESTED_FOLDER_NAMES,
  applyFolderToGenerations,
  clearDeletedFolderFromGenerations,
  filterGenerationsByFolder,
  getFolderCounts,
  validateNewFolderName,
  validateRenameFolder,
  type FolderItem,
} from '../shared/photoFolders';
import {
  applyBatchFilterToMap,
  buildPhotoRecreateUrl,
  extractPromptHistoryEntries,
  filterMySpacePhotos,
} from '../shared/mySpaceFilters';
import {
  PRESET_PHOTO_TAGS,
  addTagToList,
  getTagCounts,
  hasTag,
  togglePhotoTag,
} from '../shared/photoTags';
import { exportAlbumToPdfBlob } from '../shared/pdfAlbumExport';
import { isDesktopTourViewport } from '../shared/spotlightTour';

const FILTER_PREFS_STORAGE_KEY = 'pf_gallery_filters';
const TOUR_SEEN_STORAGE_KEY = 'pf_myspace_tour_done_v1';

function loadSavedFilters(): Record<string, ArtisticFilterId> {
  try {
    const raw = window.localStorage.getItem(FILTER_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ArtisticFilterId>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function shouldOpenOnboardingTour(): boolean {
  try {
    if (typeof window === 'undefined' || !isDesktopTourViewport(window.innerWidth)) {
      return false;
    }
    return window.localStorage.getItem(TOUR_SEEN_STORAGE_KEY) !== '1';
  } catch {
    return false;
  }
}

/** Mensagem de erro de uma função da camada de dados, com fallback. */
function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

type TabId =
  | 'resumo'
  | 'fotos'
  | 'favoritos'
  | 'prompts'
  | 'historico'
  | 'referencias'
  | 'perfil'
  | 'creditos'
  | 'assinatura';

interface GenerationItem {
  id: string;
  scenarioId?: string;
  scenarioTitle: string;
  categoryId: string;
  categoryName: string;
  promptUsed?: string;
  aspectRatio?: string;
  mimeType?: string;
  mode?: 'preset' | 'free' | 'variation';
  model?: string;
  provider?: string;
  url: string;
  costCredits: number;
  status: string;
  favorite: boolean;
  /** Foto publicada na Galeria da Comunidade (opt-in do dono). */
  isPublic: boolean;
  folderId?: string;
  tags?: string[];
  synthIdMarked: boolean;
  createdAt: string;
}

interface FaceItem {
  id: string;
  url: string;
  createdAt: string;
}

interface LedgerItem {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

interface PaymentItem {
  id: string;
  planId: string;
  billingInterval?: 'monthly' | 'quarterly' | 'yearly';
  amountBrl: number;
  status: string;
  method: string;
  createdAt: string;
}

export function MySpacePage() {
  const { user, getMediaUrl, logout } = useAuth();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  // A aba "Favoritos" foi removida (01/12/2026, pedido da JR): o filtro
  // "Favoritas (2)" já existe dentro de Minhas fotografias. Um link antigo
  // ?tab=favoritos cai em Minhas fotografias em vez de abrir sem aba ativa.
  const rawTab = searchParams.get('tab') as TabId | null;
  const initialTab = rawTab === 'favoritos' ? 'fotos' : rawTab || 'fotos';
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);

  const [generations, setGenerations] = useState<GenerationItem[]>([]);
  const [faces, setFaces] = useState<FaceItem[]>([]);
  const [profile, setProfile] = useState<VisualProfileData | null>(null);
  const [ledger, setLedger] = useState<LedgerItem[]>([]);
  const [subscription, setSubscription] = useState<{
    planId: string;
    billingInterval?: 'monthly' | 'quarterly' | 'yearly';
    subscriptionStatus: string;
    payments: PaymentItem[];
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | '7d' | '30d'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [folderFilter, setFolderFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderInput, setNewFolderInput] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [folderFeedback, setFolderFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [batchTargetFolderId, setBatchTargetFolderId] = useState<string>('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [renamingFolder, setRenamingFolder] = useState(false);
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);
  const [folderMenuId, setFolderMenuId] = useState<string | null>(null);
  const [uploadingCoverFolderId, setUploadingCoverFolderId] = useState<string | null>(null);
  const [draggedFolderId, setDraggedFolderId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverUploadFolderIdRef = useRef<string | null>(null);
  const foldersRef = useRef<FolderItem[]>([]);
  const foldersOrderBeforeDragRef = useRef<FolderItem[] | null>(null);
  const [assigningFolderPhotoId, setAssigningFolderPhotoId] = useState<string | null>(null);
  const [updatingTagPhotoId, setUpdatingTagPhotoId] = useState<string | null>(null);
  const [togglingFavoriteId, setTogglingFavoriteId] = useState<string | null>(null);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [cancelingSubscription, setCancelingSubscription] = useState(false);
  const [movingBatch, setMovingBatch] = useState(false);
  const [taggingBatch, setTaggingBatch] = useState(false);
  const [deletingBatch, setDeletingBatch] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [editingTagsPhotoId, setEditingTagsPhotoId] = useState<string | null>(null);
  const [cardCustomTagInput, setCardCustomTagInput] = useState('');
  const [cardTagError, setCardTagError] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState<boolean>(shouldOpenOnboardingTour);
  const [tourStep, setTourStep] = useState(0);
  const [promptHistoryQuery, setPromptHistoryQuery] = useState('');
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [expandedExifIds, setExpandedExifIds] = useState<string[]>([]);
  const [lightboxItem, setLightboxItem] = useState<GenerationItem | null>(null);
  const [compareLightboxFilter, setCompareLightboxFilter] = useState(false);
  const [comparePairIds, setComparePairIds] = useState<[string, string] | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [showOrganizePanel, setShowOrganizePanel] = useState(false);
  const [showBatchBar, setShowBatchBar] = useState(false);
  const [exportFormat, setExportFormat] = useState<SocialExportFormatId>('original');
  const [appliedFilters, setAppliedFilters] = useState<Record<string, ArtisticFilterId>>(
    loadSavedFilters
  );

  const avatarDisplay = resolveProfileAvatarDisplay({
    faces,
    seed: user?.id || user?.email,
    getMediaUrl,
  });

  const canCompareSelection = canCompareSelectedPhotos(selectedIds);
  const activeComparisonPair = useMemo(
    () =>
      comparePairIds
        ? resolveComparisonPair(generations, comparePairIds)
        : null,
    [generations, comparePairIds]
  );

  const handleOpenComparison = () => {
    const pair = resolveComparisonPair(generations, selectedIds);
    if (!pair) return;
    setComparePairIds([pair[0].id, pair[1].id]);
  };

  const loadSpaceData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [genList, profResult, credResult, subResult, facesList, foldersList] =
        await Promise.all([
          listGenerations(),
          getVisualProfile(),
          getCredits(),
          getSubscription(),
          listFaces(),
          listFolders().catch(() => null),
        ]);

      setGenerations(genList);
      setFaces(facesList);
      setProfile(profResult.profile);
      setLedger(credResult.ledger);
      setSubscription(subResult);

      if (foldersList) {
        setFolders(foldersList);
      }
    } catch {
      setErrorMsg('Falha temporária ao carregar seu espaço pessoal. Atualize a página.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSpaceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    foldersRef.current = folders;
  }, [folders]);

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    searchParams.set('tab', tab);
    setSearchParams(searchParams, { replace: true });
  };

  const uniqueCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of generations) {
      map.set(g.categoryId, g.categoryName);
    }
    return Array.from(map.entries());
  }, [generations]);

  const favoriteCount = useMemo(
    () => generations.filter((g) => g.favorite).length,
    [generations]
  );

  const folderCounts = useMemo(
    () => getFolderCounts(generations, folders),
    [generations, folders]
  );

  const folderById = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const folder of folders) {
      map.set(folder.id, folder);
    }
    return map;
  }, [folders]);

  const tagStats = useMemo(() => getTagCounts(generations), [generations]);

  const quickBarTags = useMemo(() => {
    const core: string[] = ['Retrato', 'Paisagem', 'Artístico'];
    for (const tag of tagStats.availableTags) {
      if (
        !core.some((c) => c.toLowerCase() === tag.toLowerCase()) &&
        (tagStats.countsByTag[tag] || 0) > 0
      ) {
        core.push(tag);
      }
    }
    return core;
  }, [tagStats]);

  const filteredPhotos = useMemo(() => {
    return filterMySpacePhotos(generations, {
      searchQuery,
      categoryFilter,
      folderFilter,
      tagFilter,
      dateFilter,
      onlyFavorites: activeTab === 'favoritos' || onlyFavorites,
      folders,
    });
  }, [generations, folders, activeTab, onlyFavorites, categoryFilter, folderFilter, tagFilter, dateFilter, searchQuery]);

  const promptHistoryEntries = useMemo(
    () => extractPromptHistoryEntries(generations, folders, promptHistoryQuery),
    [generations, folders, promptHistoryQuery]
  );

  const closeOnboardingTour = useCallback(() => {
    setTourOpen(false);
    try {
      window.localStorage.setItem(TOUR_SEEN_STORAGE_KEY, '1');
    } catch {
      // Optional storage
    }
  }, []);

  const setPhotoFilter = (id: string, filterId: ArtisticFilterId) => {
    setAppliedFilters((prev) => {
      const next = applyBatchFilterToMap(prev, [id], filterId);
      try {
        window.localStorage.setItem(FILTER_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors for optional UI preference
      }
      return next;
    });
    if (filterId === 'original') {
      setCompareLightboxFilter(false);
    }
  };

  const handleApplyBatchFilter = (filterId: ArtisticFilterId) => {
    if (selectedIds.length === 0) return;
    setAppliedFilters((prev) => {
      const next = applyBatchFilterToMap(prev, selectedIds, filterId);
      try {
        window.localStorage.setItem(FILTER_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    const filterLabel = getArtisticFilter(filterId).label;
    const msg = `Filtro "${filterLabel}" aplicado em ${selectedIds.length} foto${selectedIds.length > 1 ? 's' : ''}.`;
    setFolderFeedback({
      type: 'success',
      text: msg,
    });
    addToast({
      variant: 'success',
      title: 'Filtro aplicado em lote',
      description: msg,
    });
  };

  const handleCreateFolderByName = async (rawName: string) => {
    setFolderFeedback(null);
    const check = validateNewFolderName(folders, rawName);
    if (check.ok === false) {
      setFolderFeedback({ type: 'error', text: check.error });
      return;
    }

    setCreatingFolder(true);
    try {
      const folder = await createFolder(check.name);
      setFolders((prev) => [...prev, folder]);
      setNewFolderInput('');
      setShowNewFolderForm(false);
      setFolderFeedback({
        type: 'success',
        text: `Pasta "${folder.name}" criada.`,
      });
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao criar a pasta.'),
      });
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleCreateFolderByName(newFolderInput);
  };

  const handleRenameFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFolderId) return;
    setFolderFeedback(null);

    const check = validateRenameFolder(folders, editingFolderId, editingFolderName);
    if (check.ok === false) {
      setFolderFeedback({ type: 'error', text: check.error });
      return;
    }

    setRenamingFolder(true);
    try {
      const folder = await renameFolder(editingFolderId, check.name);
      setFolders((prev) =>
        prev.map((f) => (f.id === folder.id ? folder : f))
      );
      setEditingFolderId(null);
      setEditingFolderName('');
      setFolderMenuId(null);
      setFolderFeedback({
        type: 'success',
        text: `Pasta renomeada para "${folder.name}".`,
      });
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao renomear a pasta.'),
      });
    } finally {
      setRenamingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    setFolderFeedback(null);
    const target = folderById.get(folderId);
    setDeletingFolderId(folderId);
    try {
      await deleteFolder(folderId);
      setFolders((prev) => prev.filter((f) => f.id !== folderId));
      setGenerations((prev) => clearDeletedFolderFromGenerations(prev, folderId));
      setLightboxItem((prev) =>
        prev && prev.folderId === folderId ? { ...prev, folderId: undefined } : prev
      );
      if (folderFilter === folderId) setFolderFilter('all');
      if (batchTargetFolderId === folderId) setBatchTargetFolderId('');
      setConfirmDeleteFolderId(null);
      setFolderMenuId(null);
      setFolderFeedback({
        type: 'success',
        text: target
          ? `Pasta "${target.name}" excluída. Suas fotos continuam em "Todas as fotografias".`
          : 'Pasta excluída.',
      });
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao excluir a pasta.'),
      });
    } finally {
      setDeletingFolderId(null);
    }
  };

  const handleAssignPhotoFolder = async (photoId: string, targetFolderId: string | null) => {
    setFolderFeedback(null);
    setAssigningFolderPhotoId(photoId);
    try {
      const nextFolderId = await moveGenerationToFolder(photoId, targetFolderId);
      setGenerations((prev) =>
        applyFolderToGenerations(prev, [photoId], nextFolderId)
      );
      setLightboxItem((prev) =>
        prev && prev.id === photoId
          ? { ...prev, folderId: nextFolderId ?? undefined }
          : prev
      );
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao atualizar a pasta da foto.'),
      });
    } finally {
      setAssigningFolderPhotoId(null);
    }
  };

  const handleUpdatePhotoTags = async (photoId: string, nextTags: string[]) => {
    setErrorMsg(null);
    setUpdatingTagPhotoId(photoId);
    try {
      const savedTags = await setGenerationTags(photoId, nextTags);
      setGenerations((prev) =>
        prev.map((g) => (g.id === photoId ? { ...g, tags: savedTags } : g))
      );
      setLightboxItem((prev) =>
        prev && prev.id === photoId ? { ...prev, tags: savedTags } : prev
      );
    } catch (err) {
      setErrorMsg(errorMessage(err, 'Erro de conexão ao salvar as tags da foto.'));
    } finally {
      setUpdatingTagPhotoId(null);
    }
  };

  const handleBatchAddTag = async (tagName: string) => {
    if (selectedIds.length === 0) return;
    setTaggingBatch(true);
    setErrorMsg(null);
    try {
      const updated = await batchSetTags(selectedIds, tagName, 'add');
      const updatedMap = new Map(updated.map((u) => [u.id, u.tags]));
      setGenerations((prev) =>
        prev.map((g) => (updatedMap.has(g.id) ? { ...g, tags: updatedMap.get(g.id)! } : g))
      );
      setLightboxItem((prev) =>
        prev && updatedMap.has(prev.id)
          ? { ...prev, tags: updatedMap.get(prev.id)! }
          : prev
      );
      const appliedLabel = tagName;
      addToast({
        variant: 'success',
        title: 'Tag aplicada em lote',
        description: `Tag "${appliedLabel}" adicionada em ${updated.length} foto${
          updated.length > 1 ? 's' : ''
        }.`,
      });
    } catch (err) {
      setErrorMsg(errorMessage(err, 'Erro de conexão ao aplicar tag em lote.'));
    } finally {
      setTaggingBatch(false);
    }
  };

  const handleBatchMoveToFolder = async () => {
    if (selectedIds.length === 0) return;
    setMovingBatch(true);
    setFolderFeedback(null);
    const targetId = batchTargetFolderId || null;

    try {
      const updatedIds = await batchMoveToFolder(selectedIds, targetId);
      const resolvedFolderId = targetId;
      setGenerations((prev) =>
        applyFolderToGenerations(prev, updatedIds, resolvedFolderId)
      );
      const targetName = resolvedFolderId
        ? folderById.get(resolvedFolderId)?.name || 'pasta selecionada'
        : 'Sem pasta';
      const msg = `${updatedIds.length} foto${updatedIds.length > 1 ? 's' : ''} movida${updatedIds.length > 1 ? 's' : ''} para ${targetName}.`;
      setFolderFeedback({
        type: 'success',
        text: msg,
      });
      addToast({
        variant: 'success',
        title: 'Fotos movidas com sucesso',
        description: msg,
      });
      setSelectedIds([]);
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao mover fotos em lote.'),
      });
    } finally {
      setMovingBatch(false);
    }
  };

  const handleBatchDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    setDeletingBatch(true);
    setFolderFeedback(null);
    setErrorMsg(null);
    try {
      const deletedIds = await batchDeleteGenerations(selectedIds);
      const deletedSet = new Set(deletedIds);
      setGenerations((prev) => prev.filter((g) => !deletedSet.has(g.id)));
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      if (lightboxItem && deletedSet.has(lightboxItem.id)) {
        setLightboxItem(null);
      }
      const msg = `${deletedSet.size} fotografia${deletedSet.size > 1 ? 's' : ''} excluída${deletedSet.size > 1 ? 's' : ''} com sucesso.`;
      setFolderFeedback({
        type: 'success',
        text: msg,
      });
      addToast({
        variant: 'success',
        title: 'Exclusão em lote concluída',
        description: msg,
      });
    } catch (err) {
      setErrorMsg(errorMessage(err, 'Erro de conexão ao excluir fotografias em lote.'));
    } finally {
      setDeletingBatch(false);
    }
  };

  const handleSelectFolderPhotos = (folderId: string) => {
    const scopeItems = filterGenerationsByFolder(generations, folderId, folders);
    const scopeIds = scopeItems.map((item) => item.id);
    if (scopeIds.length === 0) return;
    const allInScopeSelected = scopeIds.every((id) => selectedIds.includes(id));
    if (allInScopeSelected) {
      const removeSet = new Set(scopeIds);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      const merged = new Set(selectedIds);
      for (const id of scopeIds) merged.add(id);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const folderId = coverUploadFolderIdRef.current;
    e.target.value = '';
    if (!file || !folderId) return;
    setFolderMenuId(null);
    setFolderFeedback(null);
    setUploadingCoverFolderId(folderId);
    try {
      const folder = await setFolderCover(folderId, file);
      setFolders((prev) => prev.map((f) => (f.id === folder.id ? folder : f)));
      setFolderFeedback({
        type: 'success',
        text: `Foto de capa da pasta "${folder.name}" atualizada.`,
      });
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao salvar a foto de capa.'),
      });
    } finally {
      setUploadingCoverFolderId(null);
    }
  };

  const handleRemoveFolderCover = async (folderId: string) => {
    setFolderMenuId(null);
    setFolderFeedback(null);
    setUploadingCoverFolderId(folderId);
    try {
      const folder = await removeFolderCover(folderId);
      setFolders((prev) => prev.map((f) => (f.id === folder.id ? folder : f)));
      setFolderFeedback({
        type: 'success',
        text: `Foto de capa da pasta "${folder.name}" removida.`,
      });
    } catch (err) {
      setFolderFeedback({
        type: 'error',
        text: errorMessage(err, 'Erro de conexão ao remover a foto de capa.'),
      });
    } finally {
      setUploadingCoverFolderId(null);
    }
  };

  const moveFolder = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setFolders((prev) => {
      const fromIndex = prev.findIndex((f) => f.id === fromId);
      const toIndex = prev.findIndex((f) => f.id === toId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const finishFolderReorder = async () => {
    const before = foldersOrderBeforeDragRef.current;
    foldersOrderBeforeDragRef.current = null;
    setDraggedFolderId(null);
    setDragOverFolderId(null);
    const current = foldersRef.current;
    if (!before || before.map((f) => f.id).join(',') === current.map((f) => f.id).join(',')) {
      return;
    }
    try {
      await saveFolderOrder(current.map((f) => f.id));
    } catch {
      if (before) setFolders(before);
      addToast({ variant: 'error', title: 'Não foi possível salvar a nova ordem das pastas.' });
    }
  };

  const handleExportPdfAlbum = async (itemsToExport: GenerationItem[], albumTitle: string) => {
    if (itemsToExport.length === 0) return;
    setExportingPdf(true);
    setErrorMsg(null);
    try {
      const { blob, filename } = await exportAlbumToPdfBlob({
        albumTitle,
        photos: itemsToExport.map((g) => ({
          id: g.id,
          scenarioTitle: g.scenarioTitle,
          categoryName: g.categoryName,
          promptUsed: g.promptUsed,
          createdAt: g.createdAt,
          url: g.url,
          folderName: g.folderId ? folderById.get(g.folderId)?.name ?? null : null,
        })),
        appliedFilters,
        fetchImageBlob: async (url) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error('Falha ao carregar imagem para o PDF.');
          return res.blob();
        },
      });
      triggerBlobDownload(blob, filename);
      const msg = `Álbum "${albumTitle}" exportado em PDF (${itemsToExport.length} foto${itemsToExport.length > 1 ? 's' : ''}).`;
      setFolderFeedback({
        type: 'success',
        text: msg,
      });
      addToast({
        variant: 'success',
        title: 'Álbum PDF exportado',
        description: msg,
      });
    } catch {
      setErrorMsg('Não foi possível exportar o álbum em PDF agora. Tente novamente.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopyPrompt = async (entryId: string, promptText: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(promptText);
      }
      setCopiedPromptId(entryId);
      window.setTimeout(() => {
        setCopiedPromptId((curr) => (curr === entryId ? null : curr));
      }, 2000);
    } catch {
      // Clipboard optional
    }
  };

  const buildRecreateUrl = (item: GenerationItem): string => buildPhotoRecreateUrl(item);

  const toggleSelectPhoto = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleExifPanel = (id: string) => {
    setExpandedExifIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filteredPhotos.length > 0 &&
    filteredPhotos.every((item) => selectedIds.includes(item.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      const visibleIds = new Set(filteredPhotos.map((item) => item.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set(selectedIds);
      for (const item of filteredPhotos) {
        merged.add(item.id);
      }
      setSelectedIds(Array.from(merged));
    }
  };

  const handleToggleFavorite = async (id: string) => {
    setTogglingFavoriteId(id);
    try {
      const favorite = await toggleFavorite(id);
      setGenerations((prev) =>
        prev.map((g) => (g.id === id ? { ...g, favorite } : g))
      );
      if (lightboxItem?.id === id) {
        setLightboxItem((prev) => (prev ? { ...prev, favorite } : null));
      }
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Não foi possível favoritar',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
      });
    } finally {
      setTogglingFavoriteId(null);
    }
  };

  const handleTogglePublic = async (id: string) => {
    const current = generations.find((g) => g.id === id);
    if (!current) return;
    const next = !current.isPublic;
    try {
      const updated = await setGenerationPublic(id, next);
      if (!updated) return;
      setGenerations((prev) =>
        prev.map((g) => (g.id === id ? { ...g, isPublic: next } : g))
      );
      if (lightboxItem?.id === id) {
        setLightboxItem((prev) => (prev ? { ...prev, isPublic: next } : null));
      }
      addToast({
        variant: 'success',
        title: next ? 'Foto publicada na Galeria' : 'Foto removida da Galeria',
        description: next
          ? 'Qualquer visitante pode ver e curtir esta foto na Galeria da Comunidade.'
          : 'A foto voltou a ser só sua e não aparece mais na Galeria.',
      });
    } catch {
      addToast({
        variant: 'error',
        title: 'Não foi possível atualizar a foto',
        description: 'Tente novamente em instantes.',
      });
    }
  };

  const handleDeleteGeneration = async (id: string) => {
    setDeletingPhotoId(id);
    try {
      await deleteGeneration(id);
      setGenerations((prev) => prev.filter((g) => g.id !== id));
      setSelectedIds((prev) => prev.filter((item) => item !== id));
      if (lightboxItem?.id === id) setLightboxItem(null);
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Não foi possível excluir a foto',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
      });
    } finally {
      setDeletingPhotoId(null);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  const handleDownloadImage = async (
    item: GenerationItem,
    formatOverride?: SocialExportFormatId
  ) => {
    setDownloadingId(item.id);
    setErrorMsg(null);
    const activeFormat = formatOverride ?? exportFormat;
    try {
      const res = await fetch(item.url);
      if (!res.ok) {
        throw new Error('Falha ao baixar imagem');
      }
      const rawBlob = await res.blob();
      const filterId = appliedFilters[item.id] ?? 'original';
      const { blob, ext } = await renderBlobWithArtisticFilter(
        rawBlob,
        filterId,
        activeFormat
      );
      const filename = buildDownloadFilename(
        item.scenarioTitle,
        item.id,
        filterId,
        ext,
        activeFormat
      );
      triggerBlobDownload(blob, filename);
    } catch {
      setErrorMsg('Não foi possível baixar esta fotografia agora. Tente novamente.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleShareInstagram = async (
    item: GenerationItem
  ): Promise<{ mode: 'native' | 'downloaded'; message: string }> => {
    const res = await fetch(item.url);
    if (!res.ok) {
      throw new Error('Falha ao carregar imagem para o Instagram.');
    }
    const rawBlob = await res.blob();
    const filterId = appliedFilters[item.id] ?? 'original';
    const targetFormat = exportFormat === 'original' ? 'instagram' : exportFormat;
    const { blob, ext } = await renderBlobWithArtisticFilter(
      rawBlob,
      filterId,
      targetFormat
    );
    const filename = buildDownloadFilename(
      item.scenarioTitle,
      item.id,
      filterId,
      ext,
      targetFormat
    );
    const caption = buildShareCaption({
      scenarioTitle: item.scenarioTitle,
      categoryName: item.categoryName,
      appUrl: window.location.origin,
    });

    const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
    const navWithShare = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };

    if (navWithShare.share && navWithShare.canShare?.({ files: [file] })) {
      try {
        await navWithShare.share({
          files: [file],
          title: item.scenarioTitle,
          text: caption,
        });
        return {
          mode: 'native',
          message: 'Compartilhamento enviado ao menu nativo do dispositivo.',
        };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return {
            mode: 'native',
            message: 'Compartilhamento cancelado.',
          };
        }
      }
    }

    triggerBlobDownload(blob, filename);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
        copied = true;
      }
    } catch {
      copied = false;
    }

    return {
      mode: 'downloaded',
      message: copied
        ? 'Foto baixada no formato Instagram (4:5) e legenda copiada! Publique no Instagram.'
        : 'Foto baixada no formato Instagram (4:5)! Abra o Instagram para publicar.',
    };
  };

  const handleDownloadZip = async () => {
    const selectedItems = generations.filter((g) => selectedIds.includes(g.id));
    if (selectedItems.length === 0) return;

    setDownloadingZip(true);
    setErrorMsg(null);
    try {
      const zip = new JSZip();
      for (let i = 0; i < selectedItems.length; i++) {
        const item = selectedItems[i];
        const res = await fetch(item.url);
        if (!res.ok) {
          throw new Error(`Falha ao baixar ${item.scenarioTitle}`);
        }
        const rawBlob = await res.blob();
        const filterId = appliedFilters[item.id] ?? 'original';
        const { blob, ext } = await renderBlobWithArtisticFilter(
          rawBlob,
          filterId,
          exportFormat
        );
        const prefix = String(i + 1).padStart(2, '0');
        const baseName = buildDownloadFilename(
          item.scenarioTitle,
          item.id,
          filterId,
          ext,
          exportFormat
        );
        zip.file(`${prefix}-${baseName}`, blob);
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const formatSuffix = exportFormat !== 'original' ? `-${exportFormat}` : '';
      triggerBlobDownload(
        zipBlob,
        `promptface-selecao-${selectedItems.length}${formatSuffix}.zip`
      );
      addToast({
        variant: 'success',
        title: 'Pacote ZIP gerado',
        description: `${selectedItems.length} fotografia${selectedItems.length > 1 ? 's' : ''} empacotada${selectedItems.length > 1 ? 's' : ''} para download.`,
      });
    } catch {
      setErrorMsg('Não foi possível gerar o arquivo ZIP com as fotos selecionadas. Tente novamente.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCancelSubscription = () => {
    // Fase 1: o cancelamento no Stripe precisa de servidor e chega na Fase 2
    // via Edge Function. Não altera o estado da assinatura.
    setErrorMsg(
      'O cancelamento da assinatura chega junto com os pagamentos (Fase 2). Por enquanto, fale com o suporte.'
    );
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'fotos', label: 'Minhas fotografias' },
    { id: 'prompts', label: 'Histórico de prompts' },
    { id: 'historico', label: 'Histórico de gerações' },
    { id: 'referencias', label: 'Minhas referências faciais' },
    { id: 'perfil', label: 'Meu perfil visual' },
    { id: 'creditos', label: 'Meus créditos' },
    { id: 'assinatura', label: 'Minha assinatura' },
  ];

  // Fila — números REAIS das gerações (nada inventado): concluídas e
  // pendentes vêm do status que já existe em GenerationItem.
  const completedCount = generations.filter((g) => g.status === 'completed').length;
  const pendingCount = generations.filter((g) => g.status === 'pending').length;

  return (
    <div
      className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8 ${
        selectedIds.length > 0 ? 'pb-32' : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <ProfileAvatar
            faces={faces}
            seed={user?.id || user?.email}
            getMediaUrl={getMediaUrl}
            size="md"
          />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
              Área pessoal · {user?.email}
            </p>
            <h1 className="mt-0.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
              Meu Espaço
            </h1>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-[#A1A1AA]">
              {avatarDisplay.label}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (!tourOpen && activeTab !== 'fotos' && activeTab !== 'favoritos') {
                switchTab('fotos');
              }
              setTourStep(0);
              setTourOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:text-slate-950 hover:border-violet-700 dark:border-white/15 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:hover:text-white dark:hover:border-[#8B5CF6] transition-colors whitespace-nowrap"
          >
            <HelpCircle className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            <span>Guia rápido</span>
          </button>
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className="px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
            >
              Painel Admin
            </Link>
          )}
          <Link
            to="/criar"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition"
          >
            Nova foto
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:text-slate-950 dark:border-white/15 dark:bg-transparent dark:text-[#A1A1AA] dark:hover:text-white"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sair
          </button>
        </div>
      </div>

      {/* Fila — números reais das gerações */}
      {!loading && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Status das gerações">
          <Tooltip content="Total de fotografias já finalizadas e disponíveis na sua galeria" side="bottom" align="start">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-white/15 dark:bg-[#17171F] dark:text-white">
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Geradas: {completedCount} de {generations.length}
            </span>
          </Tooltip>
          <Tooltip content="Criações que ainda estão sendo processadas em fila" side="bottom">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-white/15 dark:bg-[#17171F] dark:text-white">
              <History className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
              Em andamento: {pendingCount}
            </span>
          </Tooltip>
        </div>
      )}

      {/* Guia interativo na primeira visita */}
      <MySpaceOnboardingTour
        open={tourOpen}
        stepIndex={tourStep}
        onChangeStep={(idx) => setTourStep(idx)}
        onClose={closeOnboardingTour}
      />

      {/* Tabs */}
      <div role="tablist" aria-label="Abas do Meu Espaço" className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-white/10 dark:bg-[#121219]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-myspace-tour={tab.id === 'prompts' ? 'prompts' : undefined}
            aria-selected={activeTab === tab.id}
            onClick={() => switchTab(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-md shadow-[#7C3AED]/25'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-red-600/45 bg-red-50 dark:border-red-500/40 dark:bg-red-950/30 p-6 flex items-center justify-between gap-4">
          <p className="text-sm text-red-950 dark:text-red-200">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadSpaceData()}
            className="px-4 py-2 rounded-xl border border-red-600/45 text-xs font-medium text-red-950 dark:border-white/20 dark:text-white"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-6" data-testid="myspace-loading-skeleton">
          <MetricCardSkeletonRow count={4} />
          <MediaCardSkeletonGrid
            count={4}
            aspectClassName="aspect-[5/6]"
            columnsClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            showFooterLines
            showActionBar
            testId="myspace-cards-skeleton-grid"
          />
        </div>
      ) : (
        <>
          {/* TAB RESUMO: estatísticas, gráficos e histórico — antes ficavam
              fixos no topo do Meu Espaço em todas as abas e empurravam as
              fotos para baixo; agora vivem só aqui. */}
          {activeTab === 'resumo' && !errorMsg && (
            <div className="space-y-4">
              <MySpaceDashboard
                generations={generations}
                remainingCredits={user?.credits ?? 0}
                planId={subscription?.planId ?? user?.planId}
                ledger={ledger}
                defaultExpandedCharts
              />
              <MySpaceActivityHistory
                generations={generations}
                getMediaUrl={getMediaUrl}
                downloadingId={downloadingId}
                deletingPhotoId={deletingPhotoId}
                defaultExpanded
                onDownload={(item) => {
                  const full = generations.find((g) => g.id === item.id);
                  if (full) void handleDownloadImage(full);
                }}
                onDelete={(id) => void handleDeleteGeneration(id)}
                onOpen={(item) => {
                  const full = generations.find((g) => g.id === item.id);
                  if (full) setLightboxItem(full);
                }}
              />
            </div>
          )}
          {/* TAB 1 & 2: GALLERY & FAVORITES */}
          {(activeTab === 'fotos' || activeTab === 'favoritos') && (() => {
            const activeExtraFilters =
              (categoryFilter !== 'all' ? 1 : 0) +
              (folderFilter !== 'all' ? 1 : 0) +
              (tagFilter !== 'all' ? 1 : 0) +
              (dateFilter !== 'all' ? 1 : 0);
            const isOrganizeVisible =
              showOrganizePanel ||
              activeExtraFilters > 0 ||
              (tourOpen && tourStep === 0);
            const isBatchVisible = showBatchBar || selectedIds.length > 0;
            const projects: {
              id: string;
              name: string;
              count: number;
              coverUrl: string | null;
              folderId?: string;
            }[] = [
              {
                id: 'all',
                name: 'Todas as fotografias',
                count: generations.length,
                coverUrl: generations[0] ? getMediaUrl(generations[0].url) : null,
              },
              ...folders.map((folder) => ({
                id: folder.id,
                name: folder.name,
                count: folderCounts.byFolderId[folder.id] || 0,
                coverUrl: folder.coverUrl ?? null,
                folderId: folder.id,
              })),
            ];

            return (
            <div className="space-y-4">
              {/* Projetos — painel estilo estúdio (filtra a galeria pela pasta) */}
              <section aria-label="Projetos" className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                    Projetos
                  </h2>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                    {projects.length} {projects.length === 1 ? 'projeto' : 'projetos'}
                  </p>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
                  {projects.map((project) => {
                    const isActive = folderFilter === project.id;
                    const isFolder = Boolean(project.folderId);
                    const isDragged = draggedFolderId === project.id;
                    const isDropTarget =
                      dragOverFolderId === project.id && draggedFolderId !== project.id;
                    const card = (
                      <button
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setFolderFilter(project.id)}
                        className={`group w-full overflow-hidden rounded-2xl border text-left transition-all ${
                          isActive
                            ? 'border-[#8B5CF6] shadow-lg shadow-[#7C3AED]/15 ring-2 ring-[#8B5CF6]/40'
                            : 'border-slate-300 hover:border-violet-400 dark:border-white/10 dark:hover:border-[#8B5CF6]/60'
                        }`}
                      >
                        <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-[#1B1030] via-[#17171F] to-[#08080C]">
                          {project.coverUrl ? (
                            <ImageWithFallback
                              src={project.coverUrl}
                              alt=""
                              showSkeleton
                              className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div
                              className={`flex h-full w-full flex-col items-center justify-center gap-1.5 ${
                                isFolder
                                  ? 'bg-gradient-to-br from-[#7C3AED]/35 via-[#1B1030] to-[#08080C]'
                                  : ''
                              }`}
                            >
                              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#8B5CF6]/40 bg-[#7C3AED]/20 shadow-lg shadow-[#7C3AED]/20">
                                <Folder className="h-6 w-6 text-[#C4B5FD]" aria-hidden="true" />
                              </span>
                            </div>
                          )}
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080C]/70 via-transparent to-transparent" />
                          <span className="absolute bottom-2 left-2.5 rounded-full bg-[#08080C]/80 px-2 py-0.5 text-[11px] font-medium text-white">
                            {project.count} {project.count === 1 ? 'foto' : 'fotos'}
                          </span>
                        </div>
                        <div className="pf-card-surface px-3 py-2.5">
                          <p className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                            {project.name}
                          </p>
                        </div>
                      </button>
                    );

                    if (!isFolder) {
                      return (
                        <div key={project.id} className="w-44 shrink-0 sm:w-52">
                          {card}
                        </div>
                      );
                    }

                    const menuOpen = folderMenuId === project.id;
                    const menuItemClass =
                      'flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-white dark:hover:bg-white/5 disabled:opacity-50';
                    return (
                      <motion.div
                        key={project.id}
                        layout
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        draggable
                        onDragStartCapture={(e) => {
                          foldersOrderBeforeDragRef.current = [...foldersRef.current];
                          setDraggedFolderId(project.id);
                          setFolderMenuId(null);
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', project.id);
                          } catch {
                            // Ignora: nem todo navegador exige o payload.
                          }
                        }}
                        onDragOver={(e) => {
                          if (!draggedFolderId || draggedFolderId === project.id) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          setDragOverFolderId(project.id);
                          moveFolder(draggedFolderId, project.id);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          void finishFolderReorder();
                        }}
                        onDragEndCapture={() => {
                          void finishFolderReorder();
                        }}
                        className={`relative w-44 shrink-0 cursor-grab sm:w-52 ${
                          isDragged ? 'opacity-60' : ''
                        } ${isDropTarget ? 'ring-2 ring-[#8B5CF6]/60 rounded-2xl' : ''}`}
                        title="Arraste para mudar a ordem"
                      >
                        {card}
                        <button
                          type="button"
                          aria-label={`Opções da pasta ${project.name}`}
                          aria-expanded={menuOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingFolderId(null);
                            setConfirmDeleteFolderId(null);
                            setFolderMenuId(menuOpen ? null : project.id);
                          }}
                          className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-lg border border-white/20 bg-[#08080C]/80 text-white shadow-md backdrop-blur-sm hover:bg-[#08080C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                        >
                          <MoreVertical className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {uploadingCoverFolderId === project.id && (
                          <span className="absolute left-2 top-2 z-10 rounded-full bg-[#08080C]/80 px-2 py-0.5 text-[11px] font-medium text-white">
                            Enviando capa…
                          </span>
                        )}
                        {menuOpen && (
                          <>
                            <button
                              type="button"
                              aria-label="Fechar menu da pasta"
                              onClick={() => {
                                setFolderMenuId(null);
                                setEditingFolderId(null);
                                setConfirmDeleteFolderId(null);
                              }}
                              className="fixed inset-0 z-20 cursor-default bg-transparent"
                            />
                            <div className="absolute right-2 top-10 z-30 w-56 overflow-hidden rounded-2xl border border-slate-300 bg-white py-1 shadow-xl dark:border-white/10 dark:bg-[#17171F]">
                              {editingFolderId === project.id ? (
                                <form
                                  onSubmit={handleRenameFolder}
                                  className="space-y-2 px-3 py-2"
                                >
                                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                                    Novo nome da pasta
                                  </label>
                                  <input
                                    type="text"
                                    value={editingFolderName}
                                    onChange={(e) => setEditingFolderName(e.target.value)}
                                    aria-label={`Novo nome para ${project.name}`}
                                    maxLength={32}
                                    autoFocus
                                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-950 focus:outline-none focus:border-[#7C3AED] dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                  />
                                  <div className="flex gap-1.5">
                                    <button
                                      type="submit"
                                      disabled={renamingFolder}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#7C3AED] text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
                                    >
                                      {renamingFolder ? 'Salvando…' : 'Salvar'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingFolderId(null);
                                        setEditingFolderName('');
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </form>
                              ) : confirmDeleteFolderId === project.id ? (
                                <div className="space-y-2 px-3 py-2">
                                  <p className="text-xs text-slate-800 dark:text-white">
                                    Excluir “{project.name}”? As fotos continuam em
                                    “Todas as fotografias”.
                                  </p>
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      disabled={deletingFolderId === project.id}
                                      onClick={() => void handleDeleteFolder(project.id)}
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                                    >
                                      {deletingFolderId === project.id
                                        ? 'Excluindo…'
                                        : 'Excluir pasta'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteFolderId(null)}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteFolderId(null);
                                      setEditingFolderId(project.id);
                                      setEditingFolderName(project.name);
                                    }}
                                    className={menuItemClass}
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                                    Renomear pasta
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      coverUploadFolderIdRef.current = project.id;
                                      coverFileInputRef.current?.click();
                                    }}
                                    className={menuItemClass}
                                  >
                                    <ImagePlus className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                                    Colocar foto de capa
                                  </button>
                                  {project.coverUrl && (
                                    <button
                                      type="button"
                                      onClick={() => void handleRemoveFolderCover(project.id)}
                                      className={menuItemClass}
                                    >
                                      <X className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                                      Remover foto de capa
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={project.count === 0 || exportingPdf}
                                    onClick={() => {
                                      setFolderMenuId(null);
                                      void handleExportPdfAlbum(
                                        filterGenerationsByFolder(
                                          generations,
                                          project.id,
                                          folders
                                        ),
                                        project.name
                                      );
                                    }}
                                    className={menuItemClass}
                                  >
                                    <FileText className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                                    {exportingPdf ? 'Gerando PDF…' : 'Exportar álbum PDF'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={project.count === 0}
                                    onClick={() => {
                                      setFolderMenuId(null);
                                      handleSelectFolderPhotos(project.id);
                                    }}
                                    className={menuItemClass}
                                  >
                                    <CheckSquare className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                                    Selecionar fotos da pasta
                                  </button>
                                  <div className="my-1 border-t border-slate-200 dark:border-white/10" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingFolderId(null);
                                      setConfirmDeleteFolderId(project.id);
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Excluir pasta
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </motion.div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewFolderForm(true);
                      setFolderFeedback(null);
                    }}
                    className="flex w-44 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 text-slate-700 transition-colors hover:border-[#8B5CF6] hover:text-violet-700 sm:w-52 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6] dark:hover:text-white"
                  >
                    <Plus className="h-5 w-5" aria-hidden="true" />
                    <span className="text-xs font-medium">Novo projeto</span>
                  </button>
                </div>
              </section>

              {/* Nova pasta + avisos de pasta (ficavam dentro do card
                  "Pastas por tema ou evento", removido para liberar espaço) */}
              <input
                ref={coverFileInputRef}
                type="file"
                accept="image/*"
                aria-label="Foto de capa da pasta"
                className="hidden"
                onChange={(e) => void handleCoverFileChange(e)}
              />
              {showNewFolderForm && (
                <div className="rounded-2xl border border-violet-500/45 bg-slate-50 dark:border-[#8B5CF6]/40 dark:bg-[#08080C] p-3 space-y-2.5">
                  <form onSubmit={handleCreateFolder} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={newFolderInput}
                      onChange={(e) => setNewFolderInput(e.target.value)}
                      placeholder="Ex.: Viagens, Formatura, LinkedIn"
                      aria-label="Nome da nova pasta"
                      maxLength={32}
                      className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-950 focus:outline-none focus:border-violet-700 dark:bg-[#17171F] dark:border-white/15 dark:text-white dark:focus:border-[#8B5CF6]"
                    />
                    <button
                      type="submit"
                      disabled={creatingFolder}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-60"
                    >
                      {creatingFolder && <ButtonSpinner size="xs" />}
                      <span>{creatingFolder ? 'Criando...' : 'Criar pasta'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewFolderForm(false);
                        setNewFolderInput('');
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                    >
                      Cancelar
                    </button>
                  </form>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">Sugestões rápidas:</span>
                    {SUGGESTED_FOLDER_NAMES.filter(
                      (s) => !folders.some((f) => f.name.toLowerCase() === s.toLowerCase())
                    ).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={creatingFolder}
                        onClick={() => void handleCreateFolderByName(suggestion)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] text-slate-800 hover:text-slate-950 hover:border-violet-700 dark:border-white/10 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:hover:text-white dark:hover:border-[#8B5CF6] disabled:opacity-50 transition-colors"
                      >
                        + {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {folderFeedback && (
                <div
                  role="status"
                  className={`rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                    folderFeedback.type === 'error'
                      ? 'border border-red-600/45 bg-red-50 text-red-950 dark:border-red-500/40 dark:bg-red-950/30 dark:text-red-200'
                      : 'border border-emerald-600/45 bg-emerald-50 text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-950/25 dark:text-emerald-200'
                  }`}
                >
                  <span>{folderFeedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setFolderFeedback(null)}
                    aria-label="Fechar aviso de pasta"
                    className="text-current opacity-80 hover:opacity-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex flex-col md:flex-row md:items-center gap-2.5 rounded-2xl transition-all">
                <div data-myspace-tour="search" className="relative flex-1 min-w-0 rounded-xl">
                  <Search className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nome, pasta, tag ou prompt"
                    aria-label="Buscar fotografias por nome, pasta, tag ou prompt"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 focus:border-[#8B5CF6] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/30 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeTab === 'fotos' && (
                    <button
                      type="button"
                      aria-pressed={onlyFavorites}
                      onClick={() => setOnlyFavorites((prev) => !prev)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                        onlyFavorites
                          ? 'bg-pink-50 border-pink-600 text-pink-950 dark:bg-[#EC4899]/15 dark:border-[#EC4899] dark:text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          onlyFavorites ? 'fill-[#EC4899] text-[#EC4899]' : ''
                        }`}
                        aria-hidden="true"
                      />
                      <span>Favoritas ({favoriteCount})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-myspace-tour="folders"
                    aria-expanded={isOrganizeVisible}
                    onClick={() => setShowOrganizePanel((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                      isOrganizeVisible
                        ? 'bg-violet-50 border-violet-700 text-violet-950 dark:bg-[#7C3AED]/20 dark:border-[#8B5CF6] dark:text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                    <span>
                      Pastas, tags e filtros{activeExtraFilters > 0 ? ` (${activeExtraFilters})` : ''}
                    </span>
                  </button>

                  {filteredPhotos.length > 0 && (
                    <button
                      type="button"
                      data-myspace-tour="batch"
                      aria-expanded={isBatchVisible}
                      onClick={() => setShowBatchBar((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                        isBatchVisible
                          ? 'bg-violet-50 border-violet-700 text-violet-950 dark:bg-[#7C3AED]/20 dark:border-[#8B5CF6] dark:text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      <span>{selectedIds.length > 0 ? `Selecionadas (${selectedIds.length})` : 'Selecionar / ZIP'}</span>
                    </button>
                  )}
                </div>
              </div>

              {isOrganizeVisible && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <select
                    aria-label="Filtrar por categoria"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                  >
                    <option value="all">Todas as categorias</option>
                    {uniqueCategories.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrar por pasta"
                    value={folderFilter}
                    onChange={(e) => setFolderFilter(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                  >
                    <option value="all">Todas as pastas ({folderCounts.total})</option>
                    <option value="unfiled">Sem pasta ({folderCounts.unfiled})</option>
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        Pasta: {folder.name} ({folderCounts.byFolderId[folder.id] || 0})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrar por tag"
                    value={tagFilter}
                    onChange={(e) => setTagFilter(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                  >
                    <option value="all">Todas as tags ({generations.length})</option>
                    <option value="untagged">Sem tags ({tagStats.untaggedCount})</option>
                    {tagStats.availableTags.map((tagName) => (
                      <option key={tagName} value={tagName}>
                        Tag: {tagName} ({tagStats.countsByTag[tagName] || 0})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrar por data"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value as 'all' | '7d' | '30d')}
                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs sm:text-sm text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                  >
                    <option value="all">Qualquer data</option>
                    <option value="7d">Últimos 7 dias</option>
                    <option value="30d">Últimos 30 dias</option>
                  </select>
                </div>

              {/* Barra rápida de organização por Tags */}
              <section
                aria-label="Tags de organização"
                data-testid="myspace-tags-bar"
                className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm dark:shadow-none"
              >
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-950 dark:text-white">
                    Tags para organização
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTagFilter('all')}
                    className={`px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${
                      tagFilter === 'all'
                        ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-800 hover:text-slate-950 dark:bg-[#08080C] dark:border-white/10 dark:text-[#A1A1AA] dark:hover:text-white'
                    }`}
                  >
                    Todas ({generations.length})
                  </button>
                  {quickBarTags.map((tagName) => {
                    const active = tagFilter.toLowerCase() === tagName.toLowerCase();
                    const count = tagStats.countsByTag[tagName] || 0;
                    return (
                      <button
                        key={tagName}
                        type="button"
                        onClick={() => setTagFilter(active ? 'all' : tagName)}
                        className={`px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                            : 'bg-slate-50 border-slate-300 text-slate-800 hover:text-slate-950 dark:bg-[#08080C] dark:border-white/10 dark:text-[#A1A1AA] dark:hover:text-white'
                        }`}
                      >
                        {tagName} <span className="font-mono-num opacity-80">({count})</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setTagFilter(tagFilter === 'untagged' ? 'all' : 'untagged')}
                    className={`px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${
                      tagFilter === 'untagged'
                        ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-800 hover:text-slate-950 dark:bg-[#08080C] dark:border-white/10 dark:text-[#A1A1AA] dark:hover:text-white'
                    }`}
                  >
                    Sem tags <span className="font-mono-num opacity-80">({tagStats.untaggedCount})</span>
                  </button>
                </div>
              </section>
              </div>
              )}

              {isBatchVisible && filteredPhotos.length > 0 && (
                <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm dark:shadow-none">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleSelectAll}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-950 hover:border-violet-700 dark:border-white/15 dark:text-white dark:hover:border-[#8B5CF6] transition-colors"
                    >
                      {allFilteredSelected ? (
                        <CheckSquare className="w-4 h-4 text-violet-700 dark:text-[#8B5CF6]" aria-hidden="true" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA]" aria-hidden="true" />
                      )}
                      <span>{allFilteredSelected ? 'Limpar seleção' : 'Selecionar todas'}</span>
                    </button>
                    <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                      {selectedIds.length === 1
                        ? '1 selecionada · selecione mais 1 para comparar lado a lado'
                        : selectedIds.length === 2
                        ? '2 selecionadas · prontas para comparar lado a lado'
                        : selectedIds.length > 2
                        ? `${selectedIds.length} selecionadas`
                        : 'Selecione fotos para comparar, mover para pastas ou baixar em ZIP'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canCompareSelection && (
                      <button
                        type="button"
                        onClick={handleOpenComparison}
                        aria-label="Comparar as 2 fotos selecionadas lado a lado"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-700 bg-violet-100 text-xs font-semibold text-violet-950 hover:bg-violet-200 dark:border-[#A855F7] dark:bg-[#7C3AED]/20 dark:text-white dark:hover:bg-[#7C3AED]/35 transition-colors whitespace-nowrap"
                      >
                        <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Comparar lado a lado (2)</span>
                      </button>
                    )}
                    {selectedIds.length > 0 && (
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label="Pasta de destino para seleção"
                          value={batchTargetFolderId}
                          onChange={(e) => setBatchTargetFolderId(e.target.value)}
                          className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                        >
                          <option value="">Sem pasta</option>
                          {folders.map((folder) => (
                            <option key={folder.id} value={folder.id}>
                              Pasta: {folder.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleBatchMoveToFolder()}
                          disabled={movingBatch}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-700 bg-violet-100 text-xs font-semibold text-violet-950 hover:bg-violet-200 dark:border-[#7C3AED] dark:bg-[#7C3AED]/15 dark:text-white dark:hover:bg-[#7C3AED]/30 disabled:opacity-50 transition-colors"
                        >
                          {movingBatch ? (
                            <ButtonSpinner size="sm" />
                          ) : (
                            <FolderInput className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{movingBatch ? 'Movendo...' : 'Mover seleção'}</span>
                        </button>
                      </div>
                    )}
                    <select
                      aria-label="Formato para redes sociais"
                      value={exportFormat}
                      onChange={(e) => setExportFormat(e.target.value as SocialExportFormatId)}
                      className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                    >
                      {SOCIAL_EXPORT_FORMATS.map((fmt) => (
                        <option key={fmt.id} value={fmt.id}>
                          Exportar: {fmt.label}
                        </option>
                      ))}
                    </select>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/10 dark:text-[#A1A1AA] dark:hover:text-white transition-colors"
                      >
                        Desmarcar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownloadZip()}
                      disabled={selectedIds.length === 0 || downloadingZip}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all disabled:opacity-45 ${
                        selectedIds.length > 0
                          ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white shadow-lg shadow-[#7C3AED]/20 hover:brightness-110'
                          : 'border border-slate-300 bg-slate-100 text-slate-600 dark:border-white/15 dark:bg-[#08080C] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {downloadingZip ? (
                        <ButtonSpinner size="sm" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {downloadingZip
                          ? 'Gerando ZIP...'
                          : `Baixar ZIP (${selectedIds.length})`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {filteredPhotos.length === 0 ? (
                <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-12 text-center space-y-4 shadow-sm dark:shadow-none">
                  <p className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                    Nenhum resultado encontrado
                  </p>
                  <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                    {generations.length === 0
                      ? 'Você ainda não gerou nenhuma fotografia.'
                      : 'Nenhuma foto corresponde aos filtros aplicados.'}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    {(searchQuery || categoryFilter !== 'all' || folderFilter !== 'all' || tagFilter !== 'all' || dateFilter !== 'all' || onlyFavorites) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCategoryFilter('all');
                          setFolderFilter('all');
                          setTagFilter('all');
                          setDateFilter('all');
                          setOnlyFavorites(false);
                        }}
                        className="px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 dark:border-[#7C3AED] dark:text-white"
                      >
                        Limpar filtros
                      </button>
                    )}
                    <Link
                      to="/criar"
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                    >
                      Criar nova foto
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 items-start">
                  {filteredPhotos.map((item, idx) => {
                    const isSelected = selectedIds.includes(item.id);
                    const activeFilterId = appliedFilters[item.id] ?? 'original';
                    const activeFilter = getArtisticFilter(activeFilterId);
                    const isExifOpen = expandedExifIds.includes(item.id);
                    const isTagEditorOpen = editingTagsPhotoId === item.id;
                    const itemTags = item.tags ?? [];
                    const staggerMs = Math.min(idx, 11) * 40;
                    const exif = formatPhotoExifMetadata({
                      scenarioTitle: item.scenarioTitle,
                      categoryName: item.categoryName,
                      promptUsed: item.promptUsed,
                      createdAt: item.createdAt,
                      appliedFilterId: activeFilterId,
                      aspectRatio: item.aspectRatio,
                      mimeType: item.mimeType,
                      mode: item.mode,
                      model: item.model,
                      provider: item.provider,
                      synthIdMarked: item.synthIdMarked,
                      costCredits: item.costCredits,
                    });
                    return (
                      <article
                        key={item.id}
                        style={{ animationDelay: `${staggerMs}ms` }}
                        className={`pf-card-enter rounded-2xl border pf-card-surface overflow-hidden flex flex-col transition-all duration-200 ease-out shadow-sm hover:scale-[1.02] hover:shadow-xl hover:shadow-[#7C3AED]/15 dark:shadow-none dark:hover:shadow-[#8B5CF6]/20 ${
                          isSelected
                            ? 'border-violet-700 ring-1 ring-violet-600/40 dark:border-[#8B5CF6] dark:ring-[#8B5CF6]/50'
                            : 'border-slate-300 hover:border-violet-500/45 dark:border-white/10 dark:hover:border-[#8B5CF6]/45'
                        }`}
                      >
                        <div className="relative aspect-[5/6] overflow-hidden bg-[#08080C] group">
                          <button
                            type="button"
                            onClick={() => {
                              setCompareLightboxFilter(false);
                              setLightboxItem(item);
                            }}
                            aria-label={`Visualizar ${item.scenarioTitle} em resolução completa`}
                            className="block w-full h-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                          >
                            <ImageWithFallback
                              src={getMediaUrl(item.url)}
                              alt={item.scenarioTitle}
                              showSkeleton
                              className={`w-full h-full object-cover object-top transition-all duration-200 group-hover:scale-[1.02] ${activeFilter.cssClass}`}
                            />
                          </button>
                          <Tooltip
                            content={isSelected ? 'Remover da seleção em lote' : 'Selecionar para ações em lote'}
                            side="bottom"
                            align="start"
                            className="absolute top-2.5 left-2.5 z-10"
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isSelected}
                              aria-label={`Selecionar ${item.scenarioTitle}`}
                              onClick={() => toggleSelectPhoto(item.id)}
                              className={`p-2 rounded-lg transition-colors ${
                                isSelected
                                  ? 'bg-[#7C3AED] text-white'
                                  : 'bg-[#08080C]/80 text-white hover:bg-[#7C3AED]/80'
                              }`}
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Square className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                          </Tooltip>
                          <div className="absolute top-2.5 right-2.5 z-10 flex gap-1.5">
                            <Tooltip content="Abrir em resolução completa" side="bottom" align="end">
                              <button
                                type="button"
                                onClick={() => {
                                  setCompareLightboxFilter(false);
                                  setLightboxItem(item);
                                }}
                                aria-label={`Ampliar ${item.scenarioTitle}`}
                                className="p-2 rounded-lg bg-[#08080C]/80 text-white hover:bg-[#7C3AED]"
                              >
                                <Maximize2 className="w-4 h-4" />
                              </button>
                            </Tooltip>
                            <Tooltip
                              content={item.favorite ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                              side="bottom"
                              align="end"
                            >
                              <button
                                type="button"
                                disabled={togglingFavoriteId === item.id}
                                aria-pressed={item.favorite}
                                onClick={() => handleToggleFavorite(item.id)}
                                aria-label={
                                  item.favorite
                                    ? `Remover dos favoritos: ${item.scenarioTitle}`
                                    : `Favoritar ${item.scenarioTitle}`
                                }
                                className="p-2 rounded-lg bg-[#08080C]/80 text-white hover:bg-[#EC4899] disabled:opacity-60"
                              >
                                {togglingFavoriteId === item.id ? (
                                  <ButtonSpinner size="md" />
                                ) : (
                                  <Heart
                                    className={`w-4 h-4 ${
                                      item.favorite ? 'fill-[#EC4899] text-[#EC4899]' : ''
                                    }`}
                                  />
                                )}
                              </button>
                            </Tooltip>
                          </div>
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                            <span className="text-[11px] text-white/90 bg-[#08080C]/80 px-2 py-0.5 rounded">
                              Foto gerada por IA
                            </span>
                            {activeFilter.id !== 'original' && (
                              <span className="text-[11px] text-white bg-[#7C3AED]/90 px-2 py-0.5 rounded">
                                {activeFilter.label}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-3.5 sm:p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                                {item.categoryName} · {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                              </p>
                              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white truncate">
                                {item.scenarioTitle}
                              </h2>
                            </div>
                            <Tooltip content="Ver prompt, modelo e metadados da foto" side="top" align="end">
                              <button
                                type="button"
                                aria-expanded={isExifOpen}
                                aria-label={`Metadados EXIF: ${item.scenarioTitle}`}
                                onClick={() => toggleExifPanel(item.id)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium shrink-0 transition-colors ${
                                  isExifOpen
                                    ? 'bg-violet-100 border-violet-700 text-violet-950 dark:bg-[#7C3AED]/20 dark:border-[#8B5CF6] dark:text-white'
                                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:text-slate-950 dark:bg-[#08080C] dark:border-white/10 dark:text-[#A1A1AA] dark:hover:text-white'
                                }`}
                              >
                                <Info className="w-3 h-3" aria-hidden="true" />
                                <span>EXIF</span>
                              </button>
                            </Tooltip>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {(item.model === 'gemini-nano-banana-2.1' ||
                              item.model === 'gemini-nano-banana-pro') && (
                              <span className="inline-flex items-center rounded-full bg-[#7C3AED]/15 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:text-[#C4B5FD]">
                                {getPreferredAiModelOption(item.model).shortLabel}
                              </span>
                            )}
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-white/5 dark:text-[#A1A1AA]">
                              {item.costCredits} créditos
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div className="flex items-center gap-1.5">
                              <Palette className="w-3.5 h-3.5 text-violet-700 dark:text-[#8B5CF6] shrink-0" aria-hidden="true" />
                              <select
                                aria-label={`Filtro artístico: ${item.scenarioTitle}`}
                                value={activeFilterId}
                                onChange={(e) =>
                                  setPhotoFilter(item.id, e.target.value as ArtisticFilterId)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                              >
                                {ARTISTIC_FILTERS.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    Filtro: {f.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Folder className="w-3.5 h-3.5 text-violet-700 dark:text-[#8B5CF6] shrink-0" aria-hidden="true" />
                              <select
                                aria-label={`Pasta: ${item.scenarioTitle}`}
                                disabled={assigningFolderPhotoId === item.id}
                                value={item.folderId && folderById.has(item.folderId) ? item.folderId : ''}
                                onChange={(e) =>
                                  void handleAssignPhotoFolder(item.id, e.target.value || null)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white disabled:opacity-60"
                              >
                                <option value="">Sem pasta</option>
                                  {folders.map((folder) => (
                                    <option key={folder.id} value={folder.id}>
                                      Pasta: {folder.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {/* Tags da fotografia + editor inline */}
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {itemTags.map((tagName) => (
                                  <span
                                    key={tagName}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-violet-600/40 bg-violet-50 text-[11px] font-medium text-violet-950 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/15 dark:text-violet-100"
                                  >
                                    <span>{tagName}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleUpdatePhotoTags(
                                          item.id,
                                          togglePhotoTag(itemTags, tagName)
                                        )
                                      }
                                      aria-label={`Remover tag ${tagName} de ${item.scenarioTitle}`}
                                      className="text-violet-700 hover:text-slate-950 dark:text-violet-300 dark:hover:text-white"
                                    >
                                      <X className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  </span>
                                ))}
                                <button
                                  type="button"
                                  aria-expanded={isTagEditorOpen}
                                  aria-label={`Gerenciar tags: ${item.scenarioTitle}`}
                                  onClick={() => {
                                    setCardTagError(null);
                                    setCardCustomTagInput('');
                                    setEditingTagsPhotoId((curr) =>
                                      curr === item.id ? null : item.id
                                    );
                                  }}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-medium transition-colors ${
                                    isTagEditorOpen
                                      ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                                      : 'border-dashed border-slate-400 text-slate-700 hover:text-slate-950 hover:border-violet-700 dark:border-white/25 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:border-[#8B5CF6]'
                                  }`}
                                >
                                  <Tag className="w-3 h-3" aria-hidden="true" />
                                  <span>{itemTags.length === 0 ? 'Adicionar tag' : '+ Tag'}</span>
                                </button>
                              </div>

                              {isTagEditorOpen && (
                                <div
                                  data-testid={`card-tag-editor-${item.id}`}
                                  className="rounded-xl border border-slate-300 bg-slate-50 dark:border-white/15 dark:bg-[#08080C] p-2.5 space-y-2"
                                >
                                  <div className="flex flex-wrap gap-1.5">
                                    {PRESET_PHOTO_TAGS.map((tagName) => {
                                      const active = hasTag(itemTags, tagName);
                                      return (
                                        <button
                                          key={tagName}
                                          type="button"
                                          aria-pressed={active}
                                          onClick={() =>
                                            void handleUpdatePhotoTags(
                                              item.id,
                                              togglePhotoTag(itemTags, tagName)
                                            )
                                          }
                                          className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                                            active
                                              ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                                              : 'bg-white border-slate-300 text-slate-800 hover:border-violet-700 dark:bg-[#17171F] dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                                          }`}
                                        >
                                          {tagName}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault();
                                      const res = addTagToList(itemTags, cardCustomTagInput);
                                      if (res.ok === false) {
                                        setCardTagError(res.error);
                                        return;
                                      }
                                      setCardTagError(null);
                                      setCardCustomTagInput('');
                                      void handleUpdatePhotoTags(item.id, res.tags);
                                    }}
                                    className="flex items-center gap-1.5"
                                  >
                                    <input
                                      type="text"
                                      value={cardCustomTagInput}
                                      onChange={(e) => setCardCustomTagInput(e.target.value)}
                                      placeholder="Tag personalizada..."
                                      aria-label={`Nova tag para ${item.scenarioTitle}`}
                                      maxLength={24}
                                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs text-slate-950 focus:outline-none focus:border-violet-700 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                                    />
                                    <button
                                      type="submit"
                                      disabled={updatingTagPhotoId === item.id}
                                      aria-label={`Adicionar tag personalizada em ${item.scenarioTitle}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7C3AED] text-[11px] font-medium text-white hover:brightness-110 disabled:opacity-60 shrink-0"
                                    >
                                      {updatingTagPhotoId === item.id ? (
                                        <ButtonSpinner size="xs" />
                                      ) : (
                                        <Plus className="w-3 h-3" aria-hidden="true" />
                                      )}
                                      <span>{updatingTagPhotoId === item.id ? 'Salvando...' : 'Salvar'}</span>
                                    </button>
                                  </form>
                                  {cardTagError && (
                                    <p role="alert" className="text-[11px] text-red-700 dark:text-red-300">
                                      {cardTagError}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>

                          {isExifOpen && (
                            <dl
                              data-testid={`exif-panel-${item.id}`}
                              className="rounded-xl border border-slate-300 bg-slate-50 dark:border-white/10 dark:bg-[#08080C] p-3 space-y-2 text-xs"
                            >
                              <div>
                                <dt className="text-[11px] uppercase tracking-wider text-slate-700 dark:text-[#A1A1AA]">
                                  Prompt utilizado
                                </dt>
                                <dd className="mt-0.5 text-slate-950 dark:text-white/95 leading-relaxed break-words">
                                  {exif.prompt}
                                </dd>
                              </div>
                              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-white/10">
                                <div>
                                  <dt className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">Qualidade PromptFace</dt>
                                  <dd className="font-medium text-slate-950 dark:text-white">{exif.modelLabel}</dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">Criação</dt>
                                  <dd className="font-mono-num text-slate-950 dark:text-white">{exif.createdAtFormatted}</dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">Filtro aplicado</dt>
                                  <dd className="text-violet-700 dark:text-[#A855F7] font-semibold">{exif.appliedFilterLabel}</dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">Proporção · Formato</dt>
                                  <dd className="font-mono-num text-slate-950 dark:text-white">
                                    {exif.aspectRatio} · {exif.formatLabel}
                                  </dd>
                                </div>
                              </div>
                            </dl>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-3">
                              <Tooltip content="Abrir esta foto no Studio para editar com IA ou ajustar luz" side="top" align="start">
                                <Link
                                  to={`/studio?foto=${item.id}`}
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 dark:text-[#8B5CF6] hover:underline"
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                                  Studio
                                </Link>
                              </Tooltip>
                              <Tooltip content="Gerar novamente usando este mesmo cenário ou prompt" side="top">
                                <Link
                                  to={buildRecreateUrl(item)}
                                  aria-label={`Recriar ${item.scenarioTitle}`}
                                  className="inline-flex items-center gap-1 text-xs text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                  Recriar
                                </Link>
                              </Tooltip>
                            </div>
                            <div className="flex items-center gap-2">
                              <Tooltip content="Baixar foto com o filtro e formato escolhidos" side="top" align="end">
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadImage(item)}
                                  disabled={downloadingId === item.id}
                                  aria-label={`Download ${item.scenarioTitle}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-700 text-xs font-medium text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED]/70 dark:text-white dark:hover:bg-[#7C3AED]/20 disabled:opacity-50 transition-colors"
                                >
                                  {downloadingId === item.id ? (
                                    <ButtonSpinner size="sm" />
                                  ) : (
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                  <span>{downloadingId === item.id ? 'Baixando...' : 'Download'}</span>
                                </button>
                              </Tooltip>
                              <Tooltip content="Excluir foto do Meu Espaço" side="top" align="end">
                                <button
                                  type="button"
                                  disabled={deletingPhotoId === item.id}
                                  onClick={() => handleDeleteGeneration(item.id)}
                                  aria-label={`Excluir ${item.scenarioTitle}`}
                                  className="p-2 rounded-lg border border-slate-300 text-slate-700 hover:text-red-700 dark:border-white/10 dark:text-[#A1A1AA] dark:hover:text-red-400 disabled:opacity-50"
                                >
                                  {deletingPhotoId === item.id ? (
                                    <ButtonSpinner size="sm" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </Tooltip>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            );
          })()}

          {/* TAB: PROMPT HISTORY */}
          {activeTab === 'prompts' && (
            <section
              aria-labelledby="historico-prompts-titulo"
              className="space-y-5"
            >
              <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-[#A855F7]">
                    <History className="w-4 h-4" aria-hidden="true" />
                    <span>Biblioteca de criações anteriores</span>
                  </div>
                  <h2
                    id="historico-prompts-titulo"
                    className="mt-1 font-display text-lg font-semibold text-slate-950 dark:text-white"
                  >
                    Histórico de prompts utilizados ({promptHistoryEntries.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    Reaproveite combinações de roupa, ambiente, luz e estilo diretamente no Criador.
                  </p>
                </div>

                <div className="relative sm:w-80">
                  <Search
                    className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={promptHistoryQuery}
                    onChange={(e) => setPromptHistoryQuery(e.target.value)}
                    placeholder="Buscar palavra-chave no prompt ou pasta"
                    aria-label="Buscar no histórico de prompts"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                  />
                </div>
              </div>

              {promptHistoryEntries.length === 0 ? (
                <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-10 text-center space-y-3 shadow-sm dark:shadow-none">
                  <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                    {generations.length === 0
                      ? 'Nenhum prompt registrado ainda. Gere sua primeira foto para salvar o estilo aqui.'
                      : 'Nenhum prompt encontrado para essa busca.'}
                  </p>
                  {generations.length === 0 && (
                    <Link
                      to="/criar"
                      className="inline-flex px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                    >
                      Criar fotografia
                    </Link>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {promptHistoryEntries.map((entry) => (
                    <article
                      key={entry.id}
                      data-testid={`prompt-history-card-${entry.id}`}
                      className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-4 flex gap-4 items-start shadow-sm dark:shadow-none"
                    >
                      <div className="w-20 aspect-[3/4] rounded-xl overflow-hidden bg-slate-200 dark:bg-[#08080C] shrink-0">
                        <ImageWithFallback
                          src={getMediaUrl(entry.url)}
                          alt={entry.scenarioTitle}
                          showSkeleton
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div>
                          <p className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">
                            {entry.categoryName}
                            {entry.folderName ? ` · Pasta: ${entry.folderName}` : ''} ·{' '}
                            {new Date(entry.createdAt).toLocaleDateString('pt-BR')}
                          </p>
                          <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white truncate">
                            {entry.scenarioTitle}
                          </h3>
                        </div>

                        <p className="text-xs text-slate-900 bg-slate-50 border border-slate-300 dark:text-white/90 dark:bg-[#08080C] dark:border-white/10 rounded-xl p-2.5 leading-relaxed break-words">
                          {entry.promptUsed}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <Link
                            to={entry.recreateUrl}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] text-xs font-medium text-white hover:brightness-110 transition-all whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Reutilizar estilo</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleCopyPrompt(entry.id, entry.promptUsed)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 hover:text-slate-950 dark:border-white/15 dark:bg-[#08080C] dark:text-[#A1A1AA] dark:hover:text-white transition-colors whitespace-nowrap"
                          >
                            {copiedPromptId === entry.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                <span className="text-emerald-800 dark:text-emerald-300">Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copiar prompt</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: GENERATION HISTORY */}
          {activeTab === 'historico' && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
              {generations.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-700 dark:text-[#A1A1AA]">
                  Nenhuma geração registrada até o momento.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    <tr>
                      <th className="py-3.5 px-5">Data</th>
                      <th className="py-3.5 px-5">Cenário e prompt</th>
                      <th className="py-3.5 px-5 text-right">Custo</th>
                      <th className="py-3.5 px-5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {generations.map((g) => (
                      <tr key={g.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-3 px-5 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num whitespace-nowrap">
                          {new Date(g.createdAt).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-3 px-5">
                          <p className="text-slate-950 dark:text-white font-medium">{g.scenarioTitle}</p>
                          {g.promptUsed && (
                            <p className="mt-0.5 text-xs text-slate-700 dark:text-[#A1A1AA] line-clamp-2">
                              {g.promptUsed}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-5 text-right font-mono-num text-slate-950 dark:text-white whitespace-nowrap">
                          {g.costCredits} créditos
                        </td>
                        <td className="py-3 px-5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">Concluída</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* TAB 4: FACE REFERENCES */}
          {activeTab === 'referencias' && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-6 shadow-sm dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                    Minhas referências faciais ({faces.length})
                  </h2>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                    Todas as fotos enviadas são privadas e protegidas por LGPD.
                  </p>
                </div>
                <Link
                  to="/perfil-visual"
                  className="px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                >
                  Gerenciar fotos
                </Link>
              </div>
              {faces.length === 0 ? (
                <div className="rounded-xl border border-slate-300 bg-slate-50 dark:border-white/10 dark:bg-[#08080C] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <ProfileAvatar
                      faces={faces}
                      seed={user?.id || user?.email}
                      getMediaUrl={getMediaUrl}
                      size="lg"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-950 dark:text-white">
                        {avatarDisplay.label}
                      </p>
                      <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA] max-w-md">
                        Nenhuma foto de referência enviada ainda. Seu perfil exibe automaticamente um avatar abstrato padrão até o primeiro envio.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/perfil-visual"
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white whitespace-nowrap shrink-0 text-center"
                  >
                    Enviar meu rosto
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {faces.map((f) => (
                    <div
                      key={f.id}
                      className="aspect-[3/4] rounded-xl overflow-hidden border border-slate-300 bg-slate-100 dark:border-white/10 dark:bg-[#08080C]"
                    >
                      <ImageWithFallback
                        src={getMediaUrl(f.url)}
                        alt="Referência facial"
                        showSkeleton
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: VISUAL PROFILE */}
          {activeTab === 'perfil' && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-5 shadow-sm dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <ProfileAvatar
                    faces={faces}
                    seed={user?.id || user?.email}
                    getMediaUrl={getMediaUrl}
                    size="md"
                  />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                      Resumo do Perfil Visual
                    </h2>
                    <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                      {avatarDisplay.label}
                    </p>
                  </div>
                </div>
                <Link
                  to="/perfil-visual"
                  className="px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                >
                  Editar Perfil Visual
                </Link>
              </div>
              {profile ? (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-700 dark:text-[#A1A1AA]">Olhos</dt>
                    <dd className="text-slate-950 dark:text-white">{profile.eyeColor || 'Não informado'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-700 dark:text-[#A1A1AA]">Cabelo</dt>
                    <dd className="text-slate-950 dark:text-white">{profile.hairColorStyle || 'Não informado'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-700 dark:text-[#A1A1AA]">Barba / bigode</dt>
                    <dd className="text-slate-950 dark:text-white">{profile.beardMustache || 'Não informado'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-700 dark:text-[#A1A1AA]">Tom de pele</dt>
                    <dd className="text-slate-950 dark:text-white">{profile.skinTone || 'Não informado'}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-700 dark:text-[#A1A1AA]">Qualidade preferida</dt>
                    <dd className="font-medium text-violet-700 dark:text-[#A855F7]">
                      {getPreferredAiModelOption(profile.preferredModel ?? user?.preferredModel).label}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                  Você ainda não preencheu os detalhes opcionais do seu Perfil Visual.
                </p>
              )}
            </div>
          )}

          {/* TAB 6: CREDITS */}
          {activeTab === 'creditos' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm dark:shadow-none">
                <div>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">Saldo disponível</p>
                  <p className="font-display text-3xl font-bold text-slate-950 dark:text-white font-mono-num">
                    {user?.credits ?? 0} créditos
                  </p>
                </div>
                <Link
                  to="/planos"
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Ver planos mensais
                </Link>
              </div>

              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    <tr>
                      <th className="py-3.5 px-5">Data</th>
                      <th className="py-3.5 px-5">Movimentação</th>
                      <th className="py-3.5 px-5 text-right">Variação</th>
                      <th className="py-3.5 px-5 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {ledger.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 px-5 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num whitespace-nowrap">
                          {new Date(entry.createdAt).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-3 px-5 text-slate-950 dark:text-white">{entry.description}</td>
                        <td
                          className={`py-3 px-5 text-right font-mono-num font-semibold ${
                            entry.amount > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : entry.amount < 0
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-700 dark:text-[#A1A1AA]'
                          }`}
                        >
                          {entry.amount > 0 ? `+${entry.amount}` : entry.amount}
                        </td>
                        <td className="py-3 px-5 text-right font-mono-num text-slate-950 dark:text-white">
                          {entry.balanceAfter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: SUBSCRIPTION */}
          {activeTab === 'assinatura' && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-6 shadow-sm dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">Plano atual</p>
                  <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white uppercase">
                    {subscription?.planId === 'free_trial'
                      ? 'Créditos iniciais de boas-vindas'
                      : `${subscription?.planId ?? ''} ${
                          subscription?.billingInterval === 'quarterly'
                            ? '· Trimestral'
                            : subscription?.billingInterval === 'yearly'
                            ? '· Anual'
                            : subscription?.planId && subscription.planId !== 'free_trial'
                            ? '· Mensal'
                            : ''
                        }`}
                  </h2>
                  <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    Status: {subscription?.subscriptionStatus === 'active' ? 'Ativa' : 'Sem assinatura recorrente ativa'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/planos"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                  >
                    Alterar / Assinar plano
                  </Link>
                  {subscription?.subscriptionStatus === 'active' && (
                    <button
                      type="button"
                      disabled={cancelingSubscription}
                      onClick={handleCancelSubscription}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-60"
                    >
                      {cancelingSubscription && <ButtonSpinner size="sm" />}
                      <span>{cancelingSubscription ? 'Cancelando...' : 'Cancelar renovação'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-white/10">
                <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white mb-3">
                  Histórico de pagamentos
                </h3>
                {!subscription?.payments?.length ? (
                  <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">Nenhum pagamento registrado ainda.</p>
                ) : (
                  <div className="space-y-2">
                    {subscription.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-xs py-2 border-b border-slate-200 dark:border-white/5"
                      >
                        <span className="text-slate-950 dark:text-white uppercase">
                          Plano {p.planId} · {p.method}
                        </span>
                        <span className="text-slate-700 dark:text-[#A1A1AA] font-mono-num">
                          R$ {p.amountBrl.toFixed(2).replace('.', ',')} · {p.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Barra de ferramentas flutuante para ações em lote */}
      {(activeTab === 'fotos' || activeTab === 'favoritos') && (
        <FloatingBatchToolbar
          selectedCount={selectedIds.length}
          folders={folders}
          batchTargetFolderId={batchTargetFolderId}
          onChangeTargetFolderId={setBatchTargetFolderId}
          onMoveToFolder={handleBatchMoveToFolder}
          movingBatch={movingBatch}
          onApplyBatchFilter={handleApplyBatchFilter}
          onApplyBatchTag={handleBatchAddTag}
          taggingBatch={taggingBatch}
          onExportPdf={() =>
            handleExportPdfAlbum(
              generations.filter((g) => selectedIds.includes(g.id)),
              selectedIds.length === 1
                ? generations.find((g) => g.id === selectedIds[0])?.scenarioTitle || 'Seleção PromptFace'
                : `Seleção PromptFace (${selectedIds.length} fotos)`
            )
          }
          exportingPdf={exportingPdf}
          onDownloadZip={handleDownloadZip}
          downloadingZip={downloadingZip}
          onDeleteSelected={handleBatchDeleteSelected}
          deletingBatch={deletingBatch}
          onCompareSelected={handleOpenComparison}
          onClearSelection={() => setSelectedIds([])}
        />
      )}

      {/* Modal de Comparação Lado a Lado */}
      {activeComparisonPair && (
        <PhotoComparisonModal
          pair={activeComparisonPair}
          onSwap={() =>
            setComparePairIds((prev) => (prev ? swapComparisonPair(prev) : null))
          }
          onClose={() => setComparePairIds(null)}
          getMediaUrl={getMediaUrl}
          appliedFilters={appliedFilters}
          buildRecreateUrl={buildRecreateUrl}
          onToggleFavorite={handleToggleFavorite}
          onDownload={(item) => handleDownloadImage(item)}
          onOpenLightbox={(item) => {
            setComparePairIds(null);
            setCompareLightboxFilter(false);
            setLightboxItem(item);
          }}
          downloadingId={downloadingId}
        />
      )}

      {/* Lightbox Modal em resolução completa */}
      {lightboxItem && (
        <PhotoLightboxModal
          item={lightboxItem}
          items={filteredPhotos}
          onSelectItem={(nextItem) => {
            setCompareLightboxFilter(false);
            setLightboxItem(nextItem);
          }}
          onClose={() => {
            setCompareLightboxFilter(false);
            setLightboxItem(null);
          }}
          getMediaUrl={getMediaUrl}
          appliedFilterId={appliedFilters[lightboxItem.id] ?? 'original'}
          onSetFilter={setPhotoFilter}
          compareFilter={compareLightboxFilter}
          onToggleCompareFilter={() => setCompareLightboxFilter((prev) => !prev)}
          folders={folders}
          folderById={folderById}
          onAssignFolder={handleAssignPhotoFolder}
          onUpdateTags={handleUpdatePhotoTags}
          exportFormat={exportFormat}
          onChangeExportFormat={setExportFormat}
          buildRecreateUrl={buildRecreateUrl}
          onToggleFavorite={handleToggleFavorite}
          onTogglePublic={handleTogglePublic}
          onDownload={handleDownloadImage}
          onShareInstagram={handleShareInstagram}
          downloading={downloadingId === lightboxItem.id}
        />
      )}
    </div>
  );
}
