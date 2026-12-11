export interface PendingGalleryPhotoHandoff {
  imageUrl: string;
  title: string;
  categoryName?: string;
}

const HANDOFF_STORAGE_KEY = 'pf_pending_gallery_photo_v1';

export function savePendingPhotoForPromptExtraction(
  payload: PendingGalleryPhotoHandoff
): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Sessão indisponível ou cheia.
  }
}

export function consumePendingPhotoForPromptExtraction(): PendingGalleryPhotoHandoff | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingGalleryPhotoHandoff>;
    if (!parsed.imageUrl || typeof parsed.imageUrl !== 'string') return null;
    return {
      imageUrl: parsed.imageUrl,
      title: typeof parsed.title === 'string' ? parsed.title : '',
      categoryName:
        typeof parsed.categoryName === 'string' ? parsed.categoryName : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Converte uma URL de imagem da galeria (local, data: ou assinada) em um
 * File pronto para enviar no endpoint de descrição de cena no /criar.
 */
export async function imageUrlToFile(
  imageUrl: string,
  suggestedName = 'referencia-galeria'
): Promise<File> {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error('Não foi possível baixar a imagem da galeria.');
  }
  const blob = await response.blob();
  const mimeType =
    blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
  const ext =
    mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const safeBase =
    suggestedName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48) || 'referencia-galeria';
  return new File([blob], `${safeBase}.${ext}`, { type: mimeType });
}
