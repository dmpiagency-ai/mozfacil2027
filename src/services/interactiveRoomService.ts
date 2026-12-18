import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  type DeletedRoomChatRecord,
  type InteractiveRoomChatMessage,
  type InteractiveRoomConfig,
  type InteractiveRoomMediaItem,
  type InteractiveRoomParticipant,
  ROOM_DELETED_RECOVERY_LIMIT_MS,
  sanitizeInteractiveRoomId,
} from '../types/interactiveRoom';

export interface PersistedInteractiveRoomSnapshot {
  roomId: string;
  moduleKey: string;
  moduleLabel: string;
  roomTitle: string;
  accentTheme: 'heartlink' | 'mozfacil';
  hostName?: string;
  hostProvince?: string;
  hostAvatarUrl?: string;
  sharedByName?: string;
  sharedByCode?: string;
  createdBy?: string;
  allowScreenCapture: boolean;
  status: 'waiting' | 'active' | 'ended';
  startedAtMs: number;
  activeMedia: InteractiveRoomMediaItem | null;
  videoSyncState?: {
    action: 'play' | 'pause' | 'seek';
    currentTime: number;
    byPeerId: string;
    updatedAtMs: number;
  } | null;
}

export interface InteractiveRoomWebRtcSignal {
  id: string;
  roomId: string;
  type: 'offer' | 'answer' | 'ice-candidate' | 'peer-hello' | 'peer-leave';
  fromPeerId: string;
  toPeerId: string;
  fromName: string;
  sdp?: { type: RTCSdpType; sdp: string } | null;
  candidate?: {
    candidate: string;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
    usernameFragment?: string | null;
  } | null;
  createdAtMs: number;
}

function extractMillis(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

function sanitizeDocId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function sanitizeUrlForFirestore(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (trimmed.length <= 880000) return trimmed;
  return '';
}

export async function compressImageDataUrlForDb(
  dataUrl: string,
  maxDimension = 960,
  quality = 0.78
): Promise<string> {
  if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) {
    return sanitizeUrlForFirestore(dataUrl);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(sanitizeUrlForFirestore(dataUrl));
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      let out = canvas.toDataURL('image/jpeg', quality);
      if (out.length > 700000) {
        out = canvas.toDataURL('image/jpeg', 0.58);
      }
      resolve(sanitizeUrlForFirestore(out));
    };
    img.onerror = () => resolve(sanitizeUrlForFirestore(dataUrl));
    img.src = dataUrl;
  });
}

export async function readAndCompressFileForDb(file: File): Promise<{
  ok: boolean;
  url: string;
  isVideo: boolean;
  error?: string;
}> {
  const isVideo = file.type.startsWith('video/');
  if (isVideo) {
    if (file.size > 620 * 1024) {
      return {
        ok: false,
        url: '',
        isVideo: true,
        error: 'O vídeo excede o limite de 600 KB para gravação direta na sala.',
      };
    }
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Falha ao ler vídeo.'));
      reader.readAsDataURL(file);
    });
    const safeUrl = sanitizeUrlForFirestore(rawDataUrl);
    if (!safeUrl) {
      return {
        ok: false,
        url: '',
        isVideo: true,
        error: 'O vídeo excede a capacidade suportada na sala.',
      };
    }
    return { ok: true, url: safeUrl, isVideo: true };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.readAsDataURL(file);
  });
  const compressed = await compressImageDataUrlForDb(rawDataUrl);
  if (!compressed) {
    return {
      ok: false,
      url: '',
      isVideo: false,
      error: 'A imagem é demasiado grande para ser guardada na sala.',
    };
  }
  return { ok: true, url: compressed, isVideo: false };
}

export async function createOrPersistInteractiveRoomInDb(
  config: InteractiveRoomConfig,
  creatorName?: string
): Promise<PersistedInteractiveRoomSnapshot> {
  const safeRoomId = sanitizeInteractiveRoomId(config.roomId);
  const path = `meetingRooms/${safeRoomId}`;
  const docRef = doc(db, 'meetingRooms', safeRoomId);

  try {
    const existing = await getDoc(docRef);
    const nowMs = Date.now();
    const safeTitle = (config.roomTitle || config.moduleLabel || 'Sala MozFácil')
      .trim()
      .slice(0, 120);

    if (!existing.exists()) {
      const initialActiveMedia =
        config.initialSharedMedia &&
        sanitizeUrlForFirestore(config.initialSharedMedia.url)
          ? {
              ...config.initialSharedMedia,
              id: sanitizeDocId(config.initialSharedMedia.id, 'media'),
              url: sanitizeUrlForFirestore(config.initialSharedMedia.url),
              isLocalObjectUrl: false,
            }
          : config.initialItems &&
              config.initialItems[0] &&
              sanitizeUrlForFirestore(config.initialItems[0].url)
            ? {
                ...config.initialItems[0],
                id: sanitizeDocId(config.initialItems[0].id, 'media'),
                url: sanitizeUrlForFirestore(config.initialItems[0].url),
                isLocalObjectUrl: false,
              }
            : null;

      const resolvedHostName = (
        config.sharedByName ||
        config.hostName ||
        creatorName ||
        'Anfitrião'
      )
        .trim()
        .slice(0, 120);
      const resolvedHostProvince = (config.hostProvince || '').trim().slice(0, 80);
      const resolvedSharedCode = (config.sharedByReferralCode || '')
        .trim()
        .toUpperCase()
        .slice(0, 40);
      const resolvedCreatedBy = config.isInviteEntry
        ? ''
        : auth.currentUser?.uid || sanitizeDocId(creatorName || 'host', 'host');

      await setDoc(docRef, {
        id: safeRoomId,
        roomId: safeRoomId,
        roomCode: safeRoomId,
        title: safeTitle,
        roomTitle: safeTitle,
        moduleKey: (config.moduleKey || 'explore').slice(0, 80),
        moduleLabel: (config.moduleLabel || 'MozFácil').slice(0, 120),
        accentTheme: config.accentTheme === 'heartlink' ? 'heartlink' : 'mozfacil',
        hostName: resolvedHostName,
        ...(resolvedHostProvince ? { hostProvince: resolvedHostProvince } : {}),
        hostAvatarUrl: (config.hostAvatarUrl || '').slice(0, 1000),
        sharedByName: resolvedHostName,
        ...(resolvedSharedCode ? { sharedByCode: resolvedSharedCode } : {}),
        allowScreenCapture: Boolean(config.allowScreenCapture),
        status: 'active',
        createdBy: resolvedCreatedBy,
        startedAt: serverTimestamp(),
        endedAt: null,
        startedAtMs: nowMs,
        updatedAt: serverTimestamp(),
        activeMedia: initialActiveMedia,
      });

      if (config.initialItems && config.initialItems.length > 0) {
        const itemsToSeed = config.initialItems.slice(0, 12);
        await Promise.all(
          itemsToSeed.map((item, idx) => {
            const safeUrl = sanitizeUrlForFirestore(item.url);
            if (!safeUrl) return Promise.resolve();
            const safeMediaId = sanitizeDocId(item.id, `seed_${idx}`);
            return setDoc(
              doc(db, 'meetingRooms', safeRoomId, 'media', safeMediaId),
              {
                id: safeMediaId,
                roomId: safeRoomId,
                type: item.type === 'video' ? 'video' : 'photo',
                title: (item.title || safeTitle).slice(0, 200),
                ...(item.subtitle ? { subtitle: item.subtitle.slice(0, 200) } : {}),
                ...(item.priceLabel ? { priceLabel: item.priceLabel.slice(0, 80) } : {}),
                url: safeUrl,
                ...(Array.isArray(item.photos) && item.photos.length > 0
                  ? {
                      photos: item.photos
                        .map((p) => sanitizeUrlForFirestore(p))
                        .filter(Boolean)
                        .slice(0, 10),
                    }
                  : {}),
                createdAtMs: nowMs + idx,
              }
            ).catch(() => {});
          })
        );
      }

      const refreshed = await getDoc(docRef);
      const raw = refreshed.data() || {};
      return {
        roomId: safeRoomId,
        moduleKey: String(raw.moduleKey || config.moduleKey || 'explore'),
        moduleLabel: String(raw.moduleLabel || config.moduleLabel || 'MozFácil'),
        roomTitle: String(raw.roomTitle || safeTitle),
        accentTheme: raw.accentTheme === 'heartlink' ? 'heartlink' : 'mozfacil',
        hostName: typeof raw.hostName === 'string' ? raw.hostName : resolvedHostName,
        hostProvince:
          typeof raw.hostProvince === 'string' ? raw.hostProvince : config.hostProvince,
        hostAvatarUrl:
          typeof raw.hostAvatarUrl === 'string'
            ? raw.hostAvatarUrl
            : config.hostAvatarUrl,
        sharedByName:
          typeof raw.sharedByName === 'string' ? raw.sharedByName : resolvedHostName,
        sharedByCode:
          typeof raw.sharedByCode === 'string' ? raw.sharedByCode : resolvedSharedCode || undefined,
        createdBy:
          typeof raw.createdBy === 'string' && raw.createdBy ? raw.createdBy : undefined,
        allowScreenCapture: Boolean(raw.allowScreenCapture),
        status: 'active',
        startedAtMs:
          extractMillis(raw.startedAt) ??
          (typeof raw.startedAtMs === 'number' ? raw.startedAtMs : nowMs),
        activeMedia: (raw.activeMedia as InteractiveRoomMediaItem | null) || null,
        videoSyncState: null,
      };
    }

    const raw = existing.data();
    const existingCreatedBy =
      typeof raw.createdBy === 'string' && raw.createdBy.trim()
        ? raw.createdBy.trim()
        : '';
    const currentUid = auth.currentUser?.uid || '';
    const isAuthorizedEditor = Boolean(
      config.isHostSession || (currentUid && existingCreatedBy === currentUid)
    );
    const persistedTitle =
      typeof raw.roomTitle === 'string' && raw.roomTitle.trim()
        ? raw.roomTitle.trim()
        : typeof raw.title === 'string' && raw.title.trim()
          ? raw.title.trim()
          : safeTitle;
    const nextRoomTitle = isAuthorizedEditor ? safeTitle : persistedTitle;
    const nextStatus = raw.status === 'ended' ? 'ended' : 'active';

    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (isAuthorizedEditor) {
      updatePayload.roomTitle = nextRoomTitle;
      updatePayload.title = nextRoomTitle;
      if (config.sharedByName || config.hostName) {
        updatePayload.sharedByName = (
          config.sharedByName ||
          config.hostName ||
          raw.sharedByName ||
          ''
        )
          .trim()
          .slice(0, 120);
      }
      if (config.hostProvince) {
        updatePayload.hostProvince = config.hostProvince.trim().slice(0, 80);
      }
      if (config.sharedByReferralCode) {
        updatePayload.sharedByCode = config.sharedByReferralCode
          .trim()
          .toUpperCase()
          .slice(0, 40);
      }
      if (!existingCreatedBy && currentUid && !config.isInviteEntry) {
        updatePayload.createdBy = currentUid;
      }
    }

    await updateDoc(docRef, updatePayload);

    return {
      roomId: safeRoomId,
      moduleKey: String(raw.moduleKey || config.moduleKey || 'explore'),
      moduleLabel: String(raw.moduleLabel || config.moduleLabel || 'MozFácil'),
      roomTitle: nextRoomTitle,
      accentTheme: raw.accentTheme === 'heartlink' ? 'heartlink' : 'mozfacil',
      hostName: typeof raw.hostName === 'string' ? raw.hostName : config.hostName,
      hostProvince:
        typeof raw.hostProvince === 'string' ? raw.hostProvince : config.hostProvince,
      hostAvatarUrl:
        typeof raw.hostAvatarUrl === 'string' ? raw.hostAvatarUrl : config.hostAvatarUrl,
      sharedByName:
        typeof raw.sharedByName === 'string'
          ? raw.sharedByName
          : typeof raw.hostName === 'string'
            ? raw.hostName
            : config.sharedByName || config.hostName,
      sharedByCode:
        typeof raw.sharedByCode === 'string'
          ? raw.sharedByCode
          : config.sharedByReferralCode || undefined,
      createdBy: existingCreatedBy || undefined,
      allowScreenCapture: Boolean(raw.allowScreenCapture),
      status: (raw.status as 'waiting' | 'active' | 'ended') || 'active',
      startedAtMs:
        extractMillis(raw.startedAt) ??
        (typeof raw.startedAtMs === 'number' ? raw.startedAtMs : Date.now()),
      activeMedia: (raw.activeMedia as InteractiveRoomMediaItem | null) || null,
      videoSyncState:
        (raw.videoSyncState as PersistedInteractiveRoomSnapshot['videoSyncState']) ||
        null,
    };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Throw clean error to caller so UI knows DB failed
      throw error;
    }
    throw error;
  }
}

export async function updateInteractiveRoomShareMetaInDb(params: {
  roomId: string;
  roomTitle?: string;
  sharedByName?: string;
  hostProvince?: string;
  sharedByCode?: string;
  isAuthorizedHost?: boolean;
}): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(params.roomId);
  try {
    const docRef = doc(db, 'meetingRooms', safeRoomId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return;
    const raw = snap.data() || {};
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (params.isAuthorizedHost && params.roomTitle?.trim()) {
      const cleanTitle = params.roomTitle.trim().slice(0, 120);
      updatePayload.roomTitle = cleanTitle;
      updatePayload.title = cleanTitle;
    }
    if (params.sharedByName?.trim() && (!raw.sharedByName || params.isAuthorizedHost)) {
      updatePayload.sharedByName = params.sharedByName.trim().slice(0, 120);
    }
    if (params.hostProvince?.trim() && (!raw.hostProvince || params.isAuthorizedHost)) {
      updatePayload.hostProvince = params.hostProvince.trim().slice(0, 80);
    }
    if (params.sharedByCode?.trim() && (!raw.sharedByCode || params.isAuthorizedHost)) {
      updatePayload.sharedByCode = params.sharedByCode.trim().toUpperCase().slice(0, 40);
    }
    await updateDoc(docRef, updatePayload);
  } catch {
    // Non-fatal share metadata sync
  }
}

export async function fetchInteractiveRoomFromDb(
  roomId: string
): Promise<PersistedInteractiveRoomSnapshot | null> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}`;
  try {
    const snap = await getDoc(doc(db, 'meetingRooms', safeRoomId));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      roomId: safeRoomId,
      moduleKey: String(raw.moduleKey || 'explore'),
      moduleLabel: String(raw.moduleLabel || 'MozFácil'),
      roomTitle: String(raw.roomTitle || raw.title || 'Sala Interativa'),
      accentTheme: raw.accentTheme === 'heartlink' ? 'heartlink' : 'mozfacil',
      hostName: typeof raw.hostName === 'string' ? raw.hostName : undefined,
      hostProvince: typeof raw.hostProvince === 'string' ? raw.hostProvince : undefined,
      hostAvatarUrl:
        typeof raw.hostAvatarUrl === 'string' ? raw.hostAvatarUrl : undefined,
      sharedByName:
        typeof raw.sharedByName === 'string'
          ? raw.sharedByName
          : typeof raw.hostName === 'string'
            ? raw.hostName
            : undefined,
      sharedByCode: typeof raw.sharedByCode === 'string' ? raw.sharedByCode : undefined,
      createdBy: typeof raw.createdBy === 'string' && raw.createdBy ? raw.createdBy : undefined,
      allowScreenCapture: Boolean(raw.allowScreenCapture),
      status: (raw.status as 'waiting' | 'active' | 'ended') || 'active',
      startedAtMs:
        extractMillis(raw.startedAt) ??
        (typeof raw.startedAtMs === 'number' ? raw.startedAtMs : Date.now()),
      activeMedia: (raw.activeMedia as InteractiveRoomMediaItem | null) || null,
      videoSyncState:
        (raw.videoSyncState as PersistedInteractiveRoomSnapshot['videoSyncState']) ||
        null,
    };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
    return null;
  }
}

export async function listSavedRoomsByModuleInDb(
  moduleKey: string
): Promise<PersistedInteractiveRoomSnapshot[]> {
  try {
    const q = query(
      collection(db, 'meetingRooms'),
      where('status', '==', 'active'),
      limit(30)
    );
    const snap = await getDocs(q);
    const items: PersistedInteractiveRoomSnapshot[] = [];
    snap.forEach((docSnap) => {
      const raw = docSnap.data();
      if (String(raw.moduleKey || '') !== moduleKey) return;
      items.push({
        roomId: sanitizeInteractiveRoomId(raw.roomId || docSnap.id),
        moduleKey: String(raw.moduleKey || moduleKey),
        moduleLabel: String(raw.moduleLabel || 'MozFácil'),
        roomTitle: String(raw.roomTitle || raw.title || 'Sala'),
        accentTheme: raw.accentTheme === 'heartlink' ? 'heartlink' : 'mozfacil',
        hostName: typeof raw.hostName === 'string' ? raw.hostName : undefined,
        hostProvince: typeof raw.hostProvince === 'string' ? raw.hostProvince : undefined,
        hostAvatarUrl:
          typeof raw.hostAvatarUrl === 'string' ? raw.hostAvatarUrl : undefined,
        sharedByName:
          typeof raw.sharedByName === 'string'
            ? raw.sharedByName
            : typeof raw.hostName === 'string'
              ? raw.hostName
              : undefined,
        sharedByCode: typeof raw.sharedByCode === 'string' ? raw.sharedByCode : undefined,
        createdBy:
          typeof raw.createdBy === 'string' && raw.createdBy ? raw.createdBy : undefined,
        allowScreenCapture: Boolean(raw.allowScreenCapture),
        status: (raw.status as 'waiting' | 'active' | 'ended') || 'active',
        startedAtMs:
          extractMillis(raw.updatedAt) ??
          extractMillis(raw.startedAt) ??
          (typeof raw.startedAtMs === 'number' ? raw.startedAtMs : Date.now()),
        activeMedia: (raw.activeMedia as InteractiveRoomMediaItem | null) || null,
      });
    });
    items.sort((a, b) => b.startedAtMs - a.startedAtMs);
    return items.slice(0, 12);
  } catch {
    return [];
  }
}

export function subscribeInteractiveRoomDocument(
  roomId: string,
  onUpdate: (room: PersistedInteractiveRoomSnapshot) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}`;
  return onSnapshot(
    doc(db, 'meetingRooms', safeRoomId),
    (snap) => {
      if (!snap.exists()) return;
      const raw = snap.data();
      onUpdate({
        roomId: safeRoomId,
        moduleKey: String(raw.moduleKey || 'explore'),
        moduleLabel: String(raw.moduleLabel || 'MozFácil'),
        roomTitle: String(raw.roomTitle || raw.title || 'Sala Interativa'),
        accentTheme: raw.accentTheme === 'heartlink' ? 'heartlink' : 'mozfacil',
        hostName: typeof raw.hostName === 'string' ? raw.hostName : undefined,
        hostProvince: typeof raw.hostProvince === 'string' ? raw.hostProvince : undefined,
        hostAvatarUrl:
          typeof raw.hostAvatarUrl === 'string' ? raw.hostAvatarUrl : undefined,
        sharedByName:
          typeof raw.sharedByName === 'string'
            ? raw.sharedByName
            : typeof raw.hostName === 'string'
              ? raw.hostName
              : undefined,
        sharedByCode: typeof raw.sharedByCode === 'string' ? raw.sharedByCode : undefined,
        createdBy:
          typeof raw.createdBy === 'string' && raw.createdBy ? raw.createdBy : undefined,
        allowScreenCapture: Boolean(raw.allowScreenCapture),
        status: (raw.status as 'waiting' | 'active' | 'ended') || 'active',
        startedAtMs:
          extractMillis(raw.startedAt) ??
          (typeof raw.startedAtMs === 'number' ? raw.startedAtMs : Date.now()),
        activeMedia: (raw.activeMedia as InteractiveRoomMediaItem | null) || null,
        videoSyncState:
          (raw.videoSyncState as PersistedInteractiveRoomSnapshot['videoSyncState']) ||
          null,
      });
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function setInteractiveRoomScreenCapturePermissionInDb(
  roomId: string,
  allowScreenCapture: boolean
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}`;
  try {
    await updateDoc(doc(db, 'meetingRooms', safeRoomId), {
      allowScreenCapture: Boolean(allowScreenCapture),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export function subscribeInteractiveRoomMessages(
  roomId: string,
  localPeerId: string,
  onUpdate: (data: {
    activeMessages: InteractiveRoomChatMessage[];
    recoverableDeleted: DeletedRoomChatRecord[];
  }) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}/messages`;
  const q = query(
    collection(db, 'meetingRooms', safeRoomId, 'messages'),
    where('roomId', '==', safeRoomId),
    orderBy('createdAtMs', 'asc'),
    limitToLast(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const rawRows: Array<{
        createdAtMs: number;
        deletedAtMs: number | null;
        msg: InteractiveRoomChatMessage;
      }> = [];

      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const msgId = String(d.id || docSnap.id);
        const senderId = String(d.senderId || '');
        const deletedAtMs =
          typeof d.deletedAtMs === 'number' && d.deletedAtMs > 0
            ? d.deletedAtMs
            : null;
        const createdAtMs =
          typeof d.createdAtMs === 'number' ? d.createdAtMs : nowMs;

        rawRows.push({
          createdAtMs,
          deletedAtMs,
          msg: {
            id: msgId,
            senderId,
            sender: senderId === localPeerId ? 'me' : 'other',
            senderName: String(d.senderName || 'Participante'),
            text: String(d.text || ''),
            time: String(d.time || ''),
            edited: Boolean(d.edited),
            forwarded: Boolean(d.forwarded),
            reaction: typeof d.reaction === 'string' ? d.reaction : undefined,
            replyTo:
              d.replyTo && typeof d.replyTo === 'object'
                ? (d.replyTo as InteractiveRoomChatMessage['replyTo'])
                : undefined,
            media:
              d.media && typeof d.media === 'object'
                ? (d.media as InteractiveRoomMediaItem)
                : undefined,
          },
        });
      });

      rawRows.sort((a, b) => a.createdAtMs - b.createdAtMs);

      const activeMessages: InteractiveRoomChatMessage[] = [];
      const recoverableDeleted: DeletedRoomChatRecord[] = [];

      rawRows.forEach((row) => {
        if (row.deletedAtMs) {
          if (nowMs - row.deletedAtMs <= ROOM_DELETED_RECOVERY_LIMIT_MS) {
            recoverableDeleted.push({
              message: row.msg,
              deletedAt: row.deletedAtMs,
            });
          }
        } else {
          activeMessages.push(row.msg);
        }
      });

      recoverableDeleted.sort((a, b) => b.deletedAt - a.deletedAt);
      onUpdate({ activeMessages, recoverableDeleted });
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function saveInteractiveRoomMessageInDb(
  roomId: string,
  msg: InteractiveRoomChatMessage
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const safeMsgId = sanitizeDocId(msg.id, 'msg');
  const path = `meetingRooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeMsgId,
      roomId: safeRoomId,
      senderId: msg.senderId.slice(0, 128),
      senderName: (msg.senderName || 'Participante').slice(0, 120),
      text: (msg.text || '').slice(0, 4000),
      time: (msg.time || '').slice(0, 40) || 'agora',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
      deletedAtMs: null,
    };
    if (msg.edited) payload.edited = true;
    if (msg.forwarded) payload.forwarded = true;
    if (msg.reaction) payload.reaction = msg.reaction.slice(0, 16);
    if (msg.replyTo) payload.replyTo = msg.replyTo;
    if (msg.media && sanitizeUrlForFirestore(msg.media.url)) {
      payload.media = {
        ...msg.media,
        url: sanitizeUrlForFirestore(msg.media.url),
        isLocalObjectUrl: false,
      };
    }

    await setDoc(doc(db, 'meetingRooms', safeRoomId, 'messages', safeMsgId), payload);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      throw error;
    }
  }
}

export async function editInteractiveRoomMessageInDb(
  roomId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const safeMsgId = sanitizeDocId(messageId, 'msg');
  const path = `meetingRooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'meetingRooms', safeRoomId, 'messages', safeMsgId), {
      text: newText.slice(0, 4000),
      edited: true,
      updatedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export async function reactInteractiveRoomMessageInDb(
  roomId: string,
  messageId: string,
  reaction: string | null
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const safeMsgId = sanitizeDocId(messageId, 'msg');
  const path = `meetingRooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'meetingRooms', safeRoomId, 'messages', safeMsgId), {
      reaction: reaction ? reaction.slice(0, 16) : null,
      updatedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export async function softDeleteInteractiveRoomMessagesInDb(
  roomId: string,
  messageIds: string[]
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const deletedAtMs = Date.now();
  const uniqueIds = Array.from(new Set(messageIds.map((rawId) => sanitizeDocId(rawId, 'msg')).filter(Boolean)));
  for (let i = 0; i < uniqueIds.length; i += 450) {
    const chunk = uniqueIds.slice(i, i + 450);
    const batch = writeBatch(db);
    chunk.forEach((safeMsgId) => {
      batch.update(doc(db, 'meetingRooms', safeRoomId, 'messages', safeMsgId), {
        deletedAtMs,
        updatedAtMs: deletedAtMs,
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `meetingRooms/${safeRoomId}/messages`);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  }
}

export async function recoverInteractiveRoomMessagesInDb(
  roomId: string,
  records: DeletedRoomChatRecord[]
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const nowMs = Date.now();
  const validIds = Array.from(
    new Set(
      records
        .filter((entry) => nowMs - entry.deletedAt <= ROOM_DELETED_RECOVERY_LIMIT_MS)
        .map((entry) => sanitizeDocId(entry.message.id, 'msg'))
        .filter(Boolean)
    )
  );
  for (let i = 0; i < validIds.length; i += 450) {
    const chunk = validIds.slice(i, i + 450);
    const batch = writeBatch(db);
    chunk.forEach((safeMsgId) => {
      batch.update(doc(db, 'meetingRooms', safeRoomId, 'messages', safeMsgId), {
        deletedAtMs: null,
        updatedAtMs: nowMs,
      });
    });
    try {
      await batch.commit();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `meetingRooms/${safeRoomId}/messages`);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  }
}

export function subscribeInteractiveRoomMedia(
  roomId: string,
  onUpdate: (items: InteractiveRoomMediaItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}/media`;
  const q = query(
    collection(db, 'meetingRooms', safeRoomId, 'media'),
    where('roomId', '==', safeRoomId),
    orderBy('createdAtMs', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const rows: Array<{ createdAtMs: number; item: InteractiveRoomMediaItem }> = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        if (!d.url) return;
        rows.push({
          createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : 0,
          item: {
            id: String(d.id || docSnap.id),
            type: d.type === 'video' ? 'video' : 'photo',
            title: String(d.title || 'Mídia'),
            subtitle: typeof d.subtitle === 'string' ? d.subtitle : undefined,
            priceLabel: typeof d.priceLabel === 'string' ? d.priceLabel : undefined,
            url: String(d.url),
            photos: Array.isArray(d.photos)
              ? d.photos.map((p) => String(p)).filter(Boolean)
              : undefined,
            isLocalObjectUrl: false,
          },
        });
      });
      rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(rows.map((r) => r.item));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged via handleFirestoreError
      }
    }
  );
}

export async function saveInteractiveRoomMediaInDb(params: {
  roomId: string;
  item: InteractiveRoomMediaItem;
  uploadedByPeerId: string;
  uploadedByName: string;
  setActive?: boolean;
}): Promise<InteractiveRoomMediaItem> {
  const safeRoomId = sanitizeInteractiveRoomId(params.roomId);
  const safeMediaId = sanitizeDocId(params.item.id, 'media');
  const safeUrl = sanitizeUrlForFirestore(params.item.url);
  if (!safeUrl) {
    throw new Error('O ficheiro excede o tamanho suportado para partilha na sala.');
  }

  const persistedItem: InteractiveRoomMediaItem = {
    ...params.item,
    id: safeMediaId,
    url: safeUrl,
    isLocalObjectUrl: false,
    photos: params.item.photos
      ?.map((p) => sanitizeUrlForFirestore(p))
      .filter(Boolean)
      .slice(0, 10),
  };

  const mediaPath = `meetingRooms/${safeRoomId}/media/${safeMediaId}`;
  try {
    await setDoc(doc(db, 'meetingRooms', safeRoomId, 'media', safeMediaId), {
      id: safeMediaId,
      roomId: safeRoomId,
      type: persistedItem.type,
      title: (persistedItem.title || 'Mídia').slice(0, 200),
      ...(persistedItem.subtitle ? { subtitle: persistedItem.subtitle.slice(0, 200) } : {}),
      ...(persistedItem.priceLabel ? { priceLabel: persistedItem.priceLabel.slice(0, 80) } : {}),
      url: persistedItem.url,
      ...(persistedItem.photos && persistedItem.photos.length > 0
        ? { photos: persistedItem.photos }
        : {}),
      uploadedByPeerId: params.uploadedByPeerId.slice(0, 128),
      uploadedByName: (params.uploadedByName || 'Participante').slice(0, 120),
      createdAtMs: Date.now(),
    });

    if (params.setActive !== false) {
      await updateDoc(doc(db, 'meetingRooms', safeRoomId), {
        activeMedia: persistedItem,
        updatedAt: serverTimestamp(),
      });
    }
    return persistedItem;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, mediaPath);
    } catch {
      throw error;
    }
    return persistedItem;
  }
}

export async function setActiveInteractiveRoomMediaInDb(
  roomId: string,
  item: InteractiveRoomMediaItem | null
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}`;
  try {
    await updateDoc(doc(db, 'meetingRooms', safeRoomId), {
      activeMedia:
        item && sanitizeUrlForFirestore(item.url)
          ? {
              ...item,
              url: sanitizeUrlForFirestore(item.url),
              isLocalObjectUrl: false,
            }
          : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // ignore if disconnected
    }
  }
}

export async function syncInteractiveVideoPlaybackInDb(
  roomId: string,
  peerId: string,
  action: 'play' | 'pause' | 'seek',
  currentTime: number
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  try {
    await updateDoc(doc(db, 'meetingRooms', safeRoomId), {
      videoSyncState: {
        action,
        currentTime: Number.isFinite(currentTime) ? currentTime : 0,
        byPeerId: peerId,
        updatedAtMs: Date.now(),
      },
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal playback sync
  }
}

export async function upsertInteractiveRoomParticipantInDb(
  roomId: string,
  participant: InteractiveRoomParticipant
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const safePeerId = sanitizeDocId(participant.peerId, 'peer');
  const path = `meetingRooms/${safeRoomId}/participants/${safePeerId}`;
  try {
    await setDoc(
      doc(db, 'meetingRooms', safeRoomId, 'participants', safePeerId),
      {
        roomId: safeRoomId,
        peerId: safePeerId,
        name: (participant.name || 'Convidado').slice(0, 120),
        roleLabel: (participant.roleLabel || 'Participante').slice(0, 60),
        isOnline: participant.isOnline !== false,
        isMuted: Boolean(participant.isMuted),
        isCamOn: Boolean(participant.isCamOn),
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // non-fatal if room closed
    }
  }
}

export async function removeInteractiveRoomParticipantFromDb(
  roomId: string,
  peerId: string
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const safePeerId = sanitizeDocId(peerId, 'peer');
  try {
    await deleteDoc(doc(db, 'meetingRooms', safeRoomId, 'participants', safePeerId));
  } catch {
    // ignore cleanup error
  }
}

export function subscribeInteractiveRoomParticipants(
  roomId: string,
  onUpdate: (participants: InteractiveRoomParticipant[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const path = `meetingRooms/${safeRoomId}/participants`;
  const q = query(
    collection(db, 'meetingRooms', safeRoomId, 'participants'),
    where('roomId', '==', safeRoomId),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const STALE_MS = 90_000;
      const list: InteractiveRoomParticipant[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        if (!d?.peerId || !d?.name) return;
        const updatedMs =
          typeof d.updatedAtMs === 'number'
            ? d.updatedAtMs
            : extractMillis(d.updatedAt) ?? nowMs;
        if (nowMs - updatedMs > STALE_MS) {
          deleteDoc(docSnap.ref).catch(() => {});
          return;
        }
        list.push({
          peerId: String(d.peerId),
          name: String(d.name),
          roleLabel:
            typeof d.roleLabel === 'string' ? d.roleLabel : 'Participante',
          isOnline: d.isOnline !== false,
          isMuted: Boolean(d.isMuted),
          isCamOn: Boolean(d.isCamOn),
          updatedAtMs: updatedMs,
        });
      });
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged
      }
    }
  );
}

export async function sendInteractiveRoomSignalToDb(
  roomId: string,
  signal: Omit<InteractiveRoomWebRtcSignal, 'id' | 'roomId' | 'createdAtMs'>
): Promise<void> {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const sigId = sanitizeDocId(
    `sig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    'sig'
  );
  const path = `meetingRooms/${safeRoomId}/signals/${sigId}`;
  try {
    await setDoc(doc(db, 'meetingRooms', safeRoomId, 'signals', sigId), {
      id: sigId,
      roomId: safeRoomId,
      type: signal.type,
      fromPeerId: sanitizeDocId(signal.fromPeerId, 'peer'),
      toPeerId: signal.toPeerId === '*' ? '*' : sanitizeDocId(signal.toPeerId, 'peer'),
      fromName: (signal.fromName || 'Participante').slice(0, 120),
      sdp: signal.sdp ? { type: signal.sdp.type, sdp: signal.sdp.sdp || '' } : null,
      candidate: signal.candidate
        ? {
            candidate: signal.candidate.candidate || '',
            sdpMid: signal.candidate.sdpMid ?? null,
            sdpMLineIndex: signal.candidate.sdpMLineIndex ?? null,
            usernameFragment: signal.candidate.usernameFragment ?? null,
          }
        : null,
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // Non-fatal
    }
  }
}

export function subscribeInteractiveRoomSignals(
  roomId: string,
  localPeerId: string,
  onSignal: (signal: InteractiveRoomWebRtcSignal) => void
): () => void {
  const safeRoomId = sanitizeInteractiveRoomId(roomId);
  const safeLocalId = sanitizeDocId(localPeerId, 'peer');
  const seen = new Set<string>();
  const mountCutoffMs = Date.now() - 4 * 60_000;
  let initialDone = false;

  const q = query(
    collection(db, 'meetingRooms', safeRoomId, 'signals'),
    where('roomId', '==', safeRoomId),
    limit(100)
  );

  return onSnapshot(
    q,
    (snap) => {
      const isLive = initialDone;
      initialDone = true;

      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const raw = change.doc.data() as Record<string, unknown>;
        const id = String(raw.id || change.doc.id);
        if (!id || seen.has(id)) return;
        const fromPeerId = String(raw.fromPeerId || '');
        if (!fromPeerId || fromPeerId === safeLocalId) return;

        const toPeerId = String(raw.toPeerId || '*');
        const createdAtMs =
          typeof raw.createdAtMs === 'number'
            ? raw.createdAtMs
            : extractMillis(raw.createdAt) ?? Date.now();

        if (toPeerId !== '*' && toPeerId !== safeLocalId) {
          if (!isLive && createdAtMs < Date.now() - 10 * 60_000) {
            deleteDoc(change.doc.ref).catch(() => {});
          }
          return;
        }

        if (!isLive && createdAtMs < mountCutoffMs) {
          if (toPeerId === safeLocalId) {
            deleteDoc(change.doc.ref).catch(() => {});
          }
          return;
        }

        seen.add(id);
        onSignal({
          id,
          roomId: safeRoomId,
          type: raw.type as InteractiveRoomWebRtcSignal['type'],
          fromPeerId,
          toPeerId,
          fromName: String(raw.fromName || 'Participante'),
          sdp: (raw.sdp as InteractiveRoomWebRtcSignal['sdp']) || null,
          candidate:
            (raw.candidate as InteractiveRoomWebRtcSignal['candidate']) || null,
          createdAtMs,
        });

        if (toPeerId === safeLocalId) {
          deleteDoc(change.doc.ref).catch(() => {});
        }
      });
    },
    () => {}
  );
}
