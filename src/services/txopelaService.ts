import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { createOrGetReferralLink } from './mozfacilService';
import type {
  ReferralAttribution,
  ReferralLink,
  ReferralRewardRecord,
} from '../types/mozfacil';
import {
  buildDeterministicTxopelaPhoneGuardId,
  buildDeterministicTxopelaRecommendationId,
  canRecommendDriver,
  computePlatformReferralStats,
  normalizeMozPhoneDigits,
  normalizeMozPhoneE164OrEmpty,
  sanitizeTxopelaDocId,
  type PlatformReferralStatsSummary,
  type TxopelaDriverIdentity,
  type TxopelaRecommendationEntry,
  type TxopelaViewerIdentity,
} from '../utils/txopelaRecommendations';

export function subscribeAllTxopelaRecommendations(
  onUpdate: (entries: TxopelaRecommendationEntry[]) => void
): () => void {
  let active = true;
  const q = query(
    collection(db, 'txopela_recommendations'),
    where('status', '==', 'valid'),
    limit(40)
  );
  void getDocs(q)
    .then((snap) => {
      if (!active) return;
      const list: TxopelaRecommendationEntry[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        list.push({
          id: String(d.id || docSnap.id),
          providerId: String(d.providerId || ''),
          ownerId: String(d.ownerId || ''),
          recommenderUserId: String(d.recommenderUserId || ''),
          recommenderName: String(d.recommenderName || 'Cliente Verificado'),
          comment: String(d.comment || ''),
          status: d.status === 'removed' ? 'removed' : 'valid',
          createdAtIso: typeof d.createdAtIso === 'string' ? d.createdAtIso : undefined,
        });
      });
      onUpdate(list);
    })
    .catch(() => {
      if (active) onUpdate([]);
    });
  return () => {
    active = false;
  };
}

export async function submitTxopelaRecommendationInDb(params: {
  driver: TxopelaDriverIdentity;
  viewer: TxopelaViewerIdentity;
  comment: string;
  existingRecommendations: TxopelaRecommendationEntry[];
}): Promise<TxopelaRecommendationEntry> {
  const eligibility = canRecommendDriver({
    driver: params.driver,
    viewer: params.viewer,
    existingRecommendations: params.existingRecommendations,
  });

  if (!eligibility.allowed) {
    throw new Error(eligibility.error || 'Não foi possível concluir a recomendação.');
  }

  const recommenderUserId = sanitizeTxopelaDocId(params.viewer.userId || '');
  const providerId = sanitizeTxopelaDocId(params.driver.id);
  const recId = buildDeterministicTxopelaRecommendationId(recommenderUserId, providerId);
  const recommenderPhoneE164 = normalizeMozPhoneE164OrEmpty(
    params.viewer.phone || params.viewer.whatsapp
  );
  const driverPhoneE164 = normalizeMozPhoneE164OrEmpty(
    params.driver.ownerPhoneE164 || params.driver.phone || params.driver.whatsapp
  );
  const cleanComment = String(params.comment || '').trim().slice(0, 400);
  const safeName = String(params.viewer.displayName || 'Cliente MozFácil')
    .trim()
    .slice(0, 120);
  const resolvedOwnerId = sanitizeTxopelaDocId(params.driver.ownerId || 'verified_roster');

  if (resolvedOwnerId === recommenderUserId) {
    throw new Error('Não pode recomendar o seu próprio perfil.');
  }

  const recDigits = normalizeMozPhoneDigits(recommenderPhoneE164);
  const drvDigits = normalizeMozPhoneDigits(driverPhoneE164);
  if (recDigits && drvDigits && recDigits === drvDigits) {
    throw new Error('Não pode recomendar o seu próprio perfil.');
  }

  const nowIso = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const recRef = doc(db, 'txopela_recommendations', recId);
    const providerRef = doc(db, 'txopela_providers', providerId);

    const guardId = recDigits
      ? buildDeterministicTxopelaPhoneGuardId(providerId, recDigits)
      : null;
    const guardRef = guardId
      ? doc(db, 'txopela_recommendation_phone_guards', guardId)
      : null;

    const [recSnap, providerSnap, guardSnap] = await Promise.all([
      tx.get(recRef),
      tx.get(providerRef),
      guardRef ? tx.get(guardRef) : Promise.resolve(null),
    ]);

    if (recSnap.exists()) {
      throw new Error('Já registou a sua recomendação para este profissional.');
    }

    if (guardSnap && guardSnap.exists()) {
      throw new Error('Este número de telefone já recomendou este profissional.');
    }

    let dbOwnerId = resolvedOwnerId;
    let dbDriverPhoneE164 = driverPhoneE164;

    if (providerSnap.exists()) {
      const pData = providerSnap.data() as Record<string, unknown>;
      if (typeof pData.ownerId === 'string' && pData.ownerId.trim()) {
        dbOwnerId = sanitizeTxopelaDocId(pData.ownerId);
      }
      const pPhone = normalizeMozPhoneE164OrEmpty(
        typeof pData.ownerPhoneE164 === 'string'
          ? pData.ownerPhoneE164
          : typeof pData.phone === 'string'
            ? pData.phone
            : ''
      );
      if (pPhone) dbDriverPhoneE164 = pPhone;

      if (dbOwnerId === recommenderUserId) {
        throw new Error('Não pode recomendar o seu próprio perfil.');
      }
      if (
        recDigits &&
        normalizeMozPhoneDigits(dbDriverPhoneE164) === recDigits
      ) {
        throw new Error('Não pode recomendar o seu próprio perfil.');
      }
    }

    const payload = {
      id: recId,
      providerId,
      ownerId: dbOwnerId,
      recommenderUserId,
      recommenderName: safeName,
      comment: cleanComment,
      status: 'valid' as const,
      createdAtIso: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    tx.set(recRef, payload);

    if (guardRef && guardId && recDigits) {
      tx.set(guardRef, {
        id: guardId,
        providerId,
        recommenderUserId,
        createdAt: serverTimestamp(),
      });
    }

    return {
      id: recId,
      providerId,
      ownerId: dbOwnerId,
      recommenderUserId,
      recommenderName: safeName,
      comment: cleanComment,
      status: 'valid',
      createdAtIso: nowIso,
    };
  });
}

export async function ensureDriverPlatformReferralLink(params: {
  userId: string;
  displayName: string;
  phone?: string;
}): Promise<ReferralLink> {
  return createOrGetReferralLink({
    referrerUserId: params.userId,
    referrerDisplayName: params.displayName || 'Motorista MozFácil',
    referrerPhone: params.phone || '',
  });
}

export function subscribeDriverPlatformReferralMetrics(
  userId: string,
  onUpdate: (stats: PlatformReferralStatsSummary) => void
): () => void {
  const uid = sanitizeTxopelaDocId(userId);
  if (!uid || uid === 'txp_item') {
    onUpdate({
      pessoasIndicadas: 0,
      registosConfirmados: 0,
      bonusPendentes: 0,
      bonusAtribuidos: 0,
      totalBonusRecebido: 0,
    });
    return () => {};
  }

  let active = true;

  const attrQ = query(
    collection(db, 'referral_attributions'),
    where('referrerUserId', '==', uid),
    limit(30)
  );
  const rewardQ = query(
    collection(db, 'referral_rewards'),
    where('referrerUserId', '==', uid),
    limit(30)
  );

  void Promise.all([
    getDocs(attrQ).catch(() => null),
    getDocs(rewardQ).catch(() => null),
  ]).then(([attrSnap, rewardSnap]) => {
    if (!active) return;
    const latestAttrs = attrSnap ? attrSnap.docs.map((d) => d.data() as ReferralAttribution) : [];
    const latestRewards = rewardSnap ? rewardSnap.docs.map((d) => d.data() as ReferralRewardRecord) : [];
    onUpdate(
      computePlatformReferralStats({
        attributions: latestAttrs,
        rewards: latestRewards,
      })
    );
  });

  return () => {
    active = false;
  };
}
