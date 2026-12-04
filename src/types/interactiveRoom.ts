import type React from 'react';

export type RoomTheme = 'heartlink' | 'mozfacil';

export interface InteractiveRoomMediaItem {
  id: string;
  type: 'photo' | 'video';
  title: string;
  subtitle?: string;
  priceLabel?: string;
  url: string;
  photos?: string[];
  isLocalObjectUrl?: boolean;
}

export interface InteractiveRoomMessageReply {
  id: string;
  senderName: string;
  text: string;
}

export interface InteractiveRoomChatMessage {
  id: string;
  senderId: string;
  sender: 'me' | 'other';
  senderName: string;
  text: string;
  time: string;
  reaction?: string;
  edited?: boolean;
  forwarded?: boolean;
  replyTo?: InteractiveRoomMessageReply;
  media?: InteractiveRoomMediaItem;
}

export interface DeletedRoomChatRecord {
  message: InteractiveRoomChatMessage;
  deletedAt: number;
}

export interface InteractiveRoomParticipant {
  peerId: string;
  name: string;
  roleLabel?: string;
  isOnline: boolean;
  isMuted?: boolean;
  isCamOn?: boolean;
  updatedAtMs?: number;
}

export interface InteractiveRoomConfig {
  roomId: string;
  moduleKey: string;
  moduleLabel: string;
  roomTitle: string;
  accentTheme?: RoomTheme;
  hostName?: string;
  hostAvatarUrl?: string;
  allowScreenCapture?: boolean;
  isHostSession?: boolean;
  initialItems?: InteractiveRoomMediaItem[];
  initialSharedMedia?: InteractiveRoomMediaItem | null;
}

export interface InteractiveRoomExtraShortcut {
  id: string;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  badgeCount?: number;
  onClick: () => void;
}

export const ROOM_DELETED_RECOVERY_LIMIT_DAYS = 30;
export const ROOM_DELETED_RECOVERY_LIMIT_MS =
  ROOM_DELETED_RECOVERY_LIMIT_DAYS * 24 * 60 * 60 * 1000;

export function sanitizeInteractiveRoomId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  return cleaned || `sala_${Date.now()}`;
}

export function generateInteractiveRoomId(prefix = 'sala'): string {
  const safePrefix = prefix
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20) || 'sala';
  const rand = Math.random().toString(36).slice(2, 7);
  return sanitizeInteractiveRoomId(`${safePrefix}_${Date.now()}_${rand}`);
}

export function buildInteractiveRoomInviteUrl(params: {
  roomId: string;
  moduleKey?: string;
  roomTitle?: string;
}): string {
  const safeRoomId = sanitizeInteractiveRoomId(params.roomId);
  const host =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mozfacil2027.vercel.app';
  const origin =
    host.includes('ais-dev-') || host.includes('localhost') || host.includes('127.0.0.1')
      ? 'https://mozfacil2027.vercel.app'
      : host;
  const url = new URL(origin);
  url.searchParams.set('salaLink', safeRoomId);
  if (params.moduleKey) {
    url.searchParams.set('mod', params.moduleKey);
  }
  if (params.roomTitle) {
    url.searchParams.set('titulo', params.roomTitle.slice(0, 80));
  }
  return url.toString();
}

export function parseInteractiveRoomInviteFromUrl(search: string): {
  roomId: string;
  moduleKey: string;
  roomTitle: string;
} | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawRoomId = params.get('salaLink');
  if (!rawRoomId || !rawRoomId.trim()) return null;
  return {
    roomId: sanitizeInteractiveRoomId(rawRoomId),
    moduleKey: (params.get('mod') || 'explore').trim(),
    roomTitle: (params.get('titulo') || 'Sala Interativa').trim(),
  };
}
