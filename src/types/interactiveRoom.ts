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
  hostProvince?: string;
  hostAvatarUrl?: string;
  sharedByName?: string;
  sharedByReferralCode?: string;
  sharedByCode?: string;
  isInviteEntry?: boolean;
  createdBy?: string;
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

export interface ParsedInteractiveRoomInvite {
  roomId: string;
  moduleKey: string;
  roomTitle: string;
  isInvite: boolean;
  hostName: string;
  hostProvince: string;
  referralCode: string;
}

export function buildInteractiveRoomInviteUrl(params: {
  roomId: string;
  moduleKey?: string;
  roomTitle?: string;
  hostName?: string;
  hostProvince?: string;
  referralCode?: string;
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
  url.searchParams.set('invite', '1');
  if (params.moduleKey) {
    url.searchParams.set('mod', params.moduleKey);
  }
  if (params.roomTitle) {
    url.searchParams.set('titulo', params.roomTitle.trim().slice(0, 80));
  }
  if (params.hostName && params.hostName.trim()) {
    url.searchParams.set('host', params.hostName.trim().slice(0, 80));
  }
  if (params.hostProvince && params.hostProvince.trim()) {
    url.searchParams.set('province', params.hostProvince.trim().slice(0, 60));
  }
  if (params.referralCode && params.referralCode.trim()) {
    url.searchParams.set('convite', params.referralCode.trim().toUpperCase().slice(0, 40));
  }
  return url.toString();
}

export function parseInteractiveRoomInviteFromUrl(
  search: string
): ParsedInteractiveRoomInvite | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const rawRoomId = params.get('salaLink');
  if (!rawRoomId || !rawRoomId.trim()) return null;
  return {
    roomId: sanitizeInteractiveRoomId(rawRoomId),
    moduleKey: (params.get('mod') || 'explore').trim(),
    roomTitle: (params.get('titulo') || 'Sala Interativa').trim(),
    isInvite:
      params.get('invite') === '1' ||
      params.get('quickJoin') === '1' ||
      Boolean((params.get('host') || '').trim()),
    hostName: (params.get('host') || '').trim(),
    hostProvince: (params.get('province') || '').trim(),
    referralCode: (params.get('convite') || '').trim().toUpperCase(),
  };
}

export function syncInteractiveRoomUrlParams(params: {
  roomId: string;
  moduleKey?: string;
  roomTitle?: string;
  hostName?: string;
  hostProvince?: string;
  referralCode?: string;
  isInvite?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const safeRoomId = sanitizeInteractiveRoomId(params.roomId);
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.set('salaLink', safeRoomId);
    if (params.isInvite) {
      nextParams.set('invite', '1');
    }
    if (params.moduleKey) {
      nextParams.set('mod', params.moduleKey);
    }
    if (params.roomTitle && params.roomTitle.trim()) {
      nextParams.set('titulo', params.roomTitle.trim().slice(0, 80));
    }
    if (params.hostName && params.hostName.trim()) {
      nextParams.set('host', params.hostName.trim().slice(0, 80));
    }
    if (params.hostProvince && params.hostProvince.trim()) {
      nextParams.set('province', params.hostProvince.trim().slice(0, 60));
    }
    if (params.referralCode && params.referralCode.trim() && !nextParams.get('convite')) {
      nextParams.set('convite', params.referralCode.trim().toUpperCase().slice(0, 40));
    }
    const nextSearch = `?${nextParams.toString()}`;
    if (window.location.search !== nextSearch) {
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${nextSearch}`
      );
    }
  } catch {
    // Ignore replaceState restrictions in sandboxed environments
  }
}

export function clearInteractiveRoomUrlParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const nextParams = new URLSearchParams(window.location.search);
    const hadRoomParams =
      nextParams.has('salaLink') ||
      nextParams.has('mod') ||
      nextParams.has('titulo') ||
      nextParams.has('invite') ||
      nextParams.has('host') ||
      nextParams.has('province');
    if (!hadRoomParams) return;
    nextParams.delete('salaLink');
    nextParams.delete('mod');
    nextParams.delete('titulo');
    nextParams.delete('invite');
    nextParams.delete('host');
    nextParams.delete('province');
    const serialized = nextParams.toString();
    const targetUrl = serialized
      ? `${window.location.pathname}?${serialized}`
      : window.location.pathname;
    window.history.replaceState(window.history.state, '', targetUrl);
  } catch {
    // Ignore replaceState restrictions
  }
}
