import jsPDF from 'jspdf';
import type { ScenarioItem } from '../shared/catalog';
import {
  buildScenarioFullPrompt,
  type ChatbotVersionEntry,
  type CreatedPromptEntry,
} from '../shared/promptLibrary';

export interface ExportablePromptItem {
  id: string;
  title: string;
  categoryName: string;
  prompt: string;
  folderName?: string;
  versionsCount?: number;
}

export function collectExportablePrompts(params: {
  scenarios: ScenarioItem[];
  favoriteIds: string[];
  createdPrompts: CreatedPromptEntry[];
  foldersByPromptId?: Record<string, string>;
  versionsByPromptId?: Record<string, ChatbotVersionEntry[]>;
}): ExportablePromptItem[] {
  const items: ExportablePromptItem[] = [];
  const seen = new Set<string>();

  for (const created of params.createdPrompts) {
    seen.add(created.id);
    const versions = params.versionsByPromptId?.[created.id] ?? [];
    const latestPrompt = versions[versions.length - 1]?.prompt || created.prompt;
    items.push({
      id: created.id,
      title: created.title,
      categoryName: created.categoryName || 'Criado por foto',
      prompt: latestPrompt,
      folderName: params.foldersByPromptId?.[created.id],
      versionsCount: versions.length,
    });
  }

  for (const sc of params.scenarios) {
    if (!params.favoriteIds.includes(sc.id) && !(params.versionsByPromptId?.[sc.id]?.length)) {
      continue;
    }
    if (seen.has(sc.id)) continue;
    seen.add(sc.id);
    const versions = params.versionsByPromptId?.[sc.id] ?? [];
    const latestPrompt = versions[versions.length - 1]?.prompt || buildScenarioFullPrompt(sc);
    items.push({
      id: sc.id,
      title: sc.title,
      categoryName: sc.categoryName,
      prompt: latestPrompt,
      folderName: params.foldersByPromptId?.[sc.id],
      versionsCount: versions.length,
    });
  }

  return items;
}

export function exportPromptsToPdf(items: ExportablePromptItem[], ownerName?: string): boolean {
  if (items.length === 0) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  let y = 18;

  doc.setFillColor(18, 17, 26);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PromptFace — Biblioteca Pessoal de Prompts', margin, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(212, 212, 224);
  doc.text(
    `${ownerName ? `${ownerName} · ` : ''}${items.length} ${items.length === 1 ? 'prompt exportado' : 'prompts exportados'} · ${new Date().toLocaleDateString('pt-BR')}`,
    margin,
    21
  );

  y = 38;
  doc.setTextColor(24, 24, 32);

  items.forEach((item, index) => {
    const promptLines = doc.splitTextToSize(item.prompt, maxWidth - 8);
    const cardHeight = 18 + promptLines.length * 4.5 + 8;

    if (y + cardHeight > pageHeight - 16) {
      doc.addPage();
      y = 18;
    }

    doc.setDrawColor(210, 206, 232);
    doc.setFillColor(248, 247, 252);
    doc.roundedRect(margin, y, maxWidth, cardHeight, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 32);
    doc.text(`${index + 1}. ${item.title}`, margin + 4, y + 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(109, 40, 217);
    const meta = [
      item.categoryName,
      item.folderName ? `Pasta: ${item.folderName}` : null,
      item.versionsCount && item.versionsCount > 1 ? `${item.versionsCount} versões no chatbot` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    doc.text(meta, margin + 4, y + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(48, 48, 60);
    doc.text(promptLines, margin + 4, y + 18.5);

    y += cardHeight + 6;
  });

  doc.save(`promptface-meus-prompts-${new Date().toISOString().slice(0, 10)}.pdf`);
  return true;
}
