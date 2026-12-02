import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ShieldAlert, Upload, X } from 'lucide-react';
import { uploadFace, type FaceItem } from '../lib/db';
import { ButtonSpinner } from './ButtonSpinner';
import { AnimatedCheckmark } from './TaskSuccessFeedback';

interface QuickFaceUploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (face: FaceItem) => void;
}

export function QuickFaceUploadModal({
  open,
  onClose,
  onUploaded,
}: QuickFaceUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadedSuccess, setUploadedSuccess] = useState(false);

  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const uploadingRef = useRef(uploading);
  onCloseRef.current = onClose;
  uploadingRef.current = uploading;

  useEffect(() => {
    if (!open) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return;
    }
    setErrorMsg(null);
    setUploadedSuccess(false);
    setDragOver(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploadingRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const processFile = async (file: File | undefined) => {
    if (!file || uploading) return;
    setErrorMsg(null);
    if (!consentAccepted) {
      setErrorMsg('Marque a caixa de consentimento explícito antes de enviar sua foto.');
      return;
    }

    setUploading(true);
    try {
      const saved = await uploadFace(file, consentAccepted);
      setUploadedSuccess(true);
      onUploaded(saved);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onCloseRef.current();
      }, 650);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível enviar sua foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void processFile(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-face-upload-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
      onClick={() => {
        if (!uploading) onClose();
      }}
    >
      <div
        data-testid="quick-face-upload-modal"
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-slate-300 bg-white dark:border-white/15 dark:bg-[#13121A] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-white shadow-md shadow-[#7C3AED]/25">
              <Camera className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="quick-face-upload-title"
                className="font-display text-base font-bold text-slate-950 dark:text-white"
              >
                Enviar foto do seu rosto
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Privado por padrão · Pronto na hora para criar fotos
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Fechar envio de rosto"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-40 dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#A1A1AA]">
            <li>· Rosto nítido e bem iluminado</li>
            <li>· Sem óculos escuros ou boné</li>
            <li>· Preferência sem filtros fortes</li>
            <li>· JPG, PNG ou WebP até 6 MB</li>
          </ul>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-800 cursor-pointer dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#D4D4D8]">
            <input
              type="checkbox"
              data-testid="quick-face-consent-checkbox"
              checked={consentAccepted}
              onChange={(e) => {
                setConsentAccepted(e.target.checked);
                if (e.target.checked) setErrorMsg(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#7C3AED]"
            />
            <span className="leading-relaxed">
              Confirmo que esta foto é do meu próprio rosto (ou tenho autorização), concordo com o processamento pela{' '}
              <Link
                to="/lgpd"
                onClick={onClose}
                className="font-semibold text-violet-700 underline dark:text-[#A855F7]"
              >
                LGPD
              </Link>{' '}
              e sei que nunca fica pública nem treina modelos.
            </span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 dark:bg-red-950/35 dark:text-red-200"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div
            role="button"
            tabIndex={0}
            data-testid="quick-face-dropzone"
            aria-label="Selecionar ou arrastar foto do seu rosto"
            onClick={() => {
              if (!consentAccepted) {
                setErrorMsg('Marque a caixa de consentimento explícito antes de enviar sua foto.');
                return;
              }
              if (!uploading) fileInputRef.current?.click();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (!consentAccepted) {
                  setErrorMsg('Marque a caixa de consentimento explícito antes de enviar sua foto.');
                  return;
                }
                if (!uploading) fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (consentAccepted) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void processFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
              uploadedSuccess
                ? 'pf-success-glow border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/30'
                : dragOver
                  ? 'border-violet-600 bg-violet-50 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 cursor-pointer'
                  : consentAccepted
                    ? 'border-violet-600/70 bg-violet-50/60 hover:border-violet-700 dark:border-[#7C3AED]/70 dark:bg-[#0B0B10]/70 dark:hover:border-[#8B5CF6] cursor-pointer'
                    : 'border-slate-300 bg-slate-100/70 opacity-75 dark:border-white/10 dark:bg-[#0B0B10]/40 cursor-not-allowed'
            }`}
          >
            {uploading ? (
              <ButtonSpinner size="md" className="h-6 w-6 text-violet-700 dark:text-[#8B5CF6]" />
            ) : uploadedSuccess ? (
              <AnimatedCheckmark />
            ) : (
              <Upload className="h-6 w-6 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            )}

            <div>
              <p className="text-sm font-semibold text-slate-950 dark:text-white">
                {uploading
                  ? 'Validando e salvando sua foto...'
                  : uploadedSuccess
                    ? 'Rosto salvo! Voltando para a criação...'
                    : 'Clique para escolher ou arraste sua selfie'}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                {consentAccepted
                  ? 'Sua foto fica salva com segurança na sua conta'
                  : 'Marque o consentimento acima para liberar o envio'}
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              data-testid="quick-face-file-input"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={handleFileChange}
              className="sr-only"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 text-xs">
            <Link
              to="/perfil-visual"
              onClick={onClose}
              className="font-medium text-violet-700 hover:underline dark:text-[#C4B5FD]"
            >
              Abrir Perfil Visual completo →
            </Link>
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
