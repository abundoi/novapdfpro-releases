import type { StampType } from '../types';

export interface StampTemplate {
  id?: string;
  type: StampType;
  label: string;
  color: string;
  defaultStyle: 'classic' | 'solid' | 'outline';
  defaultRotation: number;
  isCustom?: boolean;
}

export const STAMP_TEMPLATES: StampTemplate[] = [
  { type: 'APPROVED', label: 'APPROVED', color: '#10b981', defaultStyle: 'classic', defaultRotation: 0 },
  { type: 'CONFIDENTIAL', label: 'CONFIDENTIAL', color: '#ef4444', defaultStyle: 'classic', defaultRotation: -8 },
  { type: 'DRAFT', label: 'DRAFT', color: '#f59e0b', defaultStyle: 'outline', defaultRotation: 0 },
  { type: 'FINAL', label: 'FINAL', color: '#3b82f6', defaultStyle: 'solid', defaultRotation: 0 },
  { type: 'REVISED', label: 'REVISED', color: '#8b5cf6', defaultStyle: 'classic', defaultRotation: 0 },
  { type: 'SIGN_HERE', label: 'SIGN HERE', color: '#06b6d4', defaultStyle: 'solid', defaultRotation: 0 },
  { type: 'VOID', label: 'VOID', color: '#64748b', defaultStyle: 'outline', defaultRotation: -10 },
  { type: 'CUSTOM', label: 'PAID', color: '#059669', defaultStyle: 'classic', defaultRotation: -6 },
];

export const NOTE_COLOR_PRESETS = [
  { label: 'Amber', hex: '#f59e0b' },
  { label: 'Sky', hex: '#38bdf8' },
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Rose', hex: '#f43f5e' },
  { label: 'Violet', hex: '#8b5cf6' },
];

const CUSTOM_STAMPS_KEY = 'novapdfpro_custom_stamps_v1';

export function loadCustomStamps(): StampTemplate[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_STAMPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s) => s && typeof s.label === 'string' && s.label.trim().length > 0);
  } catch {
    return [];
  }
}

export function saveCustomStamp(stamp: Omit<StampTemplate, 'id' | 'type' | 'isCustom'>): StampTemplate[] {
  const existing = loadCustomStamps();
  const cleanLabel = stamp.label.trim().toUpperCase().slice(0, 32);
  if (!cleanLabel) return existing;
  const entry: StampTemplate = {
    id: `cstamp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'CUSTOM',
    label: cleanLabel,
    color: stamp.color || '#10b981',
    defaultStyle: stamp.defaultStyle || 'classic',
    defaultRotation: typeof stamp.defaultRotation === 'number' ? stamp.defaultRotation : -8,
    isCustom: true,
  };
  const deduped = existing.filter((s) => s.label.toUpperCase() !== cleanLabel);
  const next = [entry, ...deduped].slice(0, 16);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_STAMPS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteCustomStamp(id: string): StampTemplate[] {
  const next = loadCustomStamps().filter((s) => s.id !== id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_STAMPS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore
  }
  return next;
}

export function calculateStampDimensions(label: string, hasMeta: boolean = true): { width: number; height: number } {
  const clean = (label || 'STAMP').trim();
  const estimatedWidth = Math.max(128, Math.min(280, Math.round(clean.length * 10.5 + 36)));
  const height = hasMeta ? 50 : 40;
  return { width: estimatedWidth, height };
}
