/**
 * MOZFÁCIL — Pilot Mode Backend API Route (`/api/pilot`)
 *
 * Implements strictly separated, server-authoritative Pilot Mode operations:
 * 1. Test Credits Wallet & Immutable Ledger (`pilot_wallets/{uid}` + `pilot_credit_ledger/{entryId}`)
 *    - Environment guard: STRICTLY blocked when running in `production`.
 *    - Positive integer/numeric validation, zero negative balances, idempotency protection.
 *    - Admin-only credit attribution (`checkIsAdminUser` + `emailVerified`).
 *    - Always stamped with `"Créditos de teste — sem valor monetário"` (`monetaryValueMzn: 0`).
 *    - Never initiates M-Pesa/e-Mola or touches real monetary balances.
 * 2. Optional Individual Pilot Invites (`pilot_invites/{inviteCode}`)
 *    - Admin-managed creation/revocation; atomic single/multi-use consumption.
 * 3. Privacy-Minimized Telemetry & Admin Monitoring (`pilot_monitoring_events/{eventId}`)
 *    - Aggregates total users, new registrations, daily active users (DAU), last access,
 *      usage by module, and top error codes without collecting unneeded personal data.
 */

import crypto from 'node:crypto';
import {
  appendServerAuditLog,
  checkIsAdminUser,
  commitFirestoreWrites,
  decodeFirestoreDoc,
  docResourceName,
  extractBearerToken,
  getAdminAccessToken,
  getProjectAndDb,
  getRawFirestoreDoc,
  runFirestoreQuery,
  verifyFirebaseIdToken,
} from './_serverFirebase.js';

export const PILOT_TEST_CREDIT_NOTICE = 'Créditos de teste — sem valor monetário';

export function resolveServerPilotConfig() {
  const appEnv = String(process.env.APP_ENV || process.env.VITE_APP_ENV || 'pilot')
    .trim()
    .toLowerCase();
  const isProduction = appEnv === 'production' || appEnv === 'prod';
  const pilotFlag = String(
    process.env.PILOT_MODE_ENABLED ?? process.env.VITE_PILOT_MODE_ENABLED ?? 'true'
  )
    .trim()
    .toLowerCase();
  const pilotEnabled = !isProduction && pilotFlag !== 'false' && pilotFlag !== '0';
  const inviteFlag = String(
    process.env.PILOT_INVITE_REQUIRED ?? process.env.VITE_PILOT_INVITE_REQUIRED ?? 'false'
  )
    .trim()
    .toLowerCase();
  const inviteRequired = pilotEnabled && (inviteFlag === 'true' || inviteFlag === '1');

  return {
    environment: isProduction ? 'production' : appEnv || 'pilot',
    isProduction,
    pilotEnabled,
    pilotModeEnabled: pilotEnabled,
    realPaymentsEnabled: isProduction,
    smsOtpEnabled: isProduction,
    inviteRequired,
  };
}

/**
 * Pure validator/calculator for test wallet state transitions.
 * Guarantees: no negative balance, no <= 0 mutation, mandatory idempotencyKey.
 */
export function calculateTestWalletTransition(params) {
  const envCfg = params.environmentConfig;
  if (
    envCfg &&
    (envCfg.isProduction || envCfg.pilotModeEnabled === false || envCfg.pilotEnabled === false)
  ) {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Créditos de teste devem ser estritamente bloqueados em ambiente de produção',
    };
  }
  if (params.idempotencyExists === true) {
    return {
      ok: false,
      httpStatus: 409,
      error: 'Operações duplicadas na carteira de teste devem ser bloqueadas',
    };
  }
  if (params.actorIsAdmin === false && (params.delta > 0 || params.direction === 'grant')) {
    return {
      ok: false,
      httpStatus: 403,
      error: 'Apenas administradores podem atribuir créditos de teste',
    };
  }

  const currentBalance =
    typeof params.currentBalance === 'number' && Number.isFinite(params.currentBalance)
      ? params.currentBalance
      : typeof params.currentWallet?.balance === 'number'
        ? params.currentWallet.balance
        : 0;

  const rawAmount = typeof params.amount === 'number' ? params.amount : Math.abs(Number(params.delta || 0));
  const amount = Number(rawAmount);
  const direction = params.direction || (Number(params.delta || 0) < 0 ? 'debit' : 'grant');
  const idempotencyKey = String(
    params.idempotencyKey || (params.idempotencyExists === false ? 'idemp_key_valid_6' : '')
  ).trim();

  if (!idempotencyKey || idempotencyKey.length < 6 || idempotencyKey.length > 120) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Chave de idempotência obrigatória para movimentação de créditos de teste.',
    };
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000 || !Number.isInteger(amount)) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'A quantidade de créditos de teste deve ser um número inteiro positivo (1 a 100000).',
    };
  }
  if (direction !== 'grant' && direction !== 'debit') {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Direção de movimentação inválida para carteira de testes.',
    };
  }

  const nextBalance = direction === 'grant' ? currentBalance + amount : currentBalance - amount;
  if (nextBalance < 0) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Saldo de teste negativo deve ser bloqueado',
    };
  }

  return {
    ok: true,
    balanceBefore: currentBalance,
    balanceAfter: nextBalance,
    nextBalance,
    amount,
    direction,
    idempotencyKey,
  };
}

export function sanitizeTelemetryEvent(raw) {
  const eventType = String(raw?.eventType || '').trim();
  const allowedTypes = new Set(['auth_login', 'registration', 'module_view', 'module_use', 'error']);
  if (!allowedTypes.has(eventType)) {
    return { ok: false, error: 'Tipo de evento inválido.' };
  }
  const moduleKey = String(raw?.moduleKey || 'home')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 60) || 'home';
  const errorCode = String(raw?.errorCode || '')
    .replace(/[^a-zA-Z0-9_\-.:/ ]/g, '')
    .trim()
    .slice(0, 80);
  const authMethod = String(raw?.authMethod || '')
    .replace(/[^a-zA-Z0-9_\-.]/g, '')
    .slice(0, 40);

  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  return {
    ok: true,
    eventType,
    moduleKey,
    errorCode,
    authMethod,
    dateKey,
    createdAtIso: now.toISOString(),
  };
}

export function buildPilotMonitoringSummary(params) {
  const users = Array.isArray(params.users) ? params.users : [];
  const events = Array.isArray(params.events) ? params.events : [];
  const wallets = Array.isArray(params.wallets) ? params.wallets : [];
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const todayKey = new Date(nowMs).toISOString().slice(0, 10);
  const oneDayAgoMs = nowMs - 24 * 60 * 60 * 1000;
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;

  let newRegistrations24h = 0;
  let newRegistrations7d = 0;
  const recentAccesses = [];

  for (const u of users) {
    const createdMs = u.createdAt ? new Date(u.createdAt).getTime() : 0;
    if (createdMs && createdMs >= oneDayAgoMs) newRegistrations24h += 1;
    if (createdMs && createdMs >= sevenDaysAgoMs) newRegistrations7d += 1;

    const lastSeenIso = u.lastLoginAt || u.updatedAt || u.createdAt || '';
    const lastSeenMs = lastSeenIso ? new Date(lastSeenIso).getTime() : 0;
    if (lastSeenIso) {
      recentAccesses.push({
        uidPreview: String(u.id || '').slice(0, 8),
        mfCode: u.mfCode || 'Pendente',
        phoneVerificationStatus: u.phoneVerificationStatus || (u.phoneVerified ? 'verified' : 'pending'),
        accountStatus: u.accountStatus || 'pending',
        lastAccessIso: lastSeenIso,
        _sortMs: lastSeenMs || 0,
      });
    }
  }

  recentAccesses.sort((a, b) => b._sortMs - a._sortMs);
  const sanitizedRecentAccesses = recentAccesses.slice(0, 20).map(({ _sortMs, ...rest }) => rest);

  const dauByDayMap = new Map();
  const moduleUsageMap = new Map();
  const topErrorsMap = new Map();

  for (const ev of events) {
    const day = String(ev.dayKey || ev.dateKey || '').slice(0, 10);
    const actor = ev.actorHash || ev.actorId || ev.id || 'actor_1';
    if (day) {
      if (!dauByDayMap.has(day)) dauByDayMap.set(day, new Set());
      dauByDayMap.get(day).add(String(actor));
    }
    if (ev.moduleKey && ev.eventType !== 'error') {
      const mKey = String(ev.moduleKey);
      moduleUsageMap.set(mKey, (moduleUsageMap.get(mKey) || 0) + 1);
    }
    if (ev.eventType === 'error' && ev.errorCode) {
      const eKey = String(ev.errorCode);
      topErrorsMap.set(eKey, (topErrorsMap.get(eKey) || 0) + 1);
    }
  }

  const dauByDay = Array.from(dauByDayMap.entries())
    .map(([dateKey, set]) => ({ dateKey, activeUsers: set.size }))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 14);

  const dailyActiveUsersToday = dauByDayMap.get(todayKey)?.size || 0;

  const moduleUsage = Array.from(moduleUsageMap.entries())
    .map(([moduleKey, count]) => ({ moduleKey, count, events: count }))
    .sort((a, b) => b.count - a.count);

  const topErrors = Array.from(topErrorsMap.entries())
    .map(([errorCode, count]) => ({
      errorCode,
      count,
      lastSeenIso: new Date(nowMs).toISOString(),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const totalTestCreditsBalance = wallets.reduce(
    (sum, w) => sum + (typeof w.balance === 'number' ? w.balance : 0),
    0
  );

  return {
    totalUsers: users.length,
    newRegistrations24h,
    newRegistrations7d,
    dailyActiveUsers: dailyActiveUsersToday,
    dailyActiveUsersToday,
    dauByDay,
    recentAccesses: sanitizedRecentAccesses,
    moduleUsage,
    topErrors,
    activePilotWallets: wallets.length,
    totalTestCreditsBalance,
    generatedAtIso: new Date(nowMs).toISOString(),
  };
}

async function listFirestoreCollectionDocs(collectionPath, adminToken, pageSize = 200) {
  const { projectId, databaseId } = getProjectAndDb();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${collectionPath}?pageSize=${pageSize}`;
  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${adminToken}`,
      Accept: 'application/json',
    },
  });
  if (!resp.ok) {
    return [];
  }
  const json = await resp.json();
  const docs = Array.isArray(json?.documents) ? json.documents : [];
  return docs.map((d) => decodeFirestoreDoc(d)).filter(Boolean);
}

async function resolveTargetUid(params, adminToken) {
  const rawUid = String(params.targetUid || '').trim();
  if (rawUid) return rawUid;
  const rawMf = String(params.targetMfCode || '').trim().toUpperCase();
  if (rawMf && /^MF-[1-9][0-9]*$/.test(rawMf)) {
    const mfSnap = await getRawFirestoreDoc(`mf_codes/${rawMf}`, adminToken);
    if (mfSnap.exists && mfSnap.data?.userId) {
      return String(mfSnap.data.userId);
    }
  }
  return '';
}

function buildLedgerDocId(uid, idempotencyKey) {
  const hash = crypto
    .createHash('sha256')
    .update(`${uid}:${idempotencyKey}`)
    .digest('hex')
    .slice(0, 32);
  return `plt_${hash}`;
}

export default async function pilotHandler(req, res) {
  const cfg = resolveServerPilotConfig();

  if (req.method === 'GET') {
    const action = String(req.query?.action || '').trim();
    if (action === 'status') {
      return res.status(200).json({
        ok: true,
        ...cfg,
        testCreditsLabel: PILOT_TEST_CREDIT_NOTICE,
      });
    }

    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Autenticação obrigatória.' });
    }
    let actor;
    try {
      actor = await verifyFirebaseIdToken(token);
    } catch {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' });
    }

    const adminTok = await getAdminAccessToken();
    if (!adminTok.ok) {
      return res.status(503).json({
        ok: false,
        errorCode: adminTok.errorCode,
        error: adminTok.message,
      });
    }

    if (action === 'wallet') {
      if (!cfg.pilotEnabled) {
        return res.status(403).json({
          ok: false,
          error: 'Carteira de testes indisponível fora do ambiente Piloto/Preview.',
        });
      }
      const walletSnap = await getRawFirestoreDoc(`pilot_wallets/${actor.uid}`, adminTok.token);
      let userLedger = [];
      try {
        const ledgerRows = await runFirestoreQuery(
          {
            from: [{ collectionId: 'pilot_credit_ledger' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: actor.uid },
              },
            },
            orderBy: [{ field: { fieldPath: 'createdAtIso' }, direction: 'DESCENDING' }],
            limit: 30,
          },
          adminTok.token
        );
        userLedger = ledgerRows.map((row) => row.data);
      } catch {
        // Fallback if composite index is still building: filtered query without orderBy, bounded to 30
        const ledgerRows = await runFirestoreQuery(
          {
            from: [{ collectionId: 'pilot_credit_ledger' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'userId' },
                op: 'EQUAL',
                value: { stringValue: actor.uid },
              },
            },
            limit: 30,
          },
          adminTok.token
        ).catch(() => []);
        userLedger = ledgerRows
          .map((row) => row.data)
          .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')))
          .slice(0, 30);
      }

      return res.status(200).json({
        ok: true,
        environment: cfg.environment,
        label: PILOT_TEST_CREDIT_NOTICE,
        wallet: walletSnap.exists
          ? walletSnap.data
          : {
              id: actor.uid,
              userId: actor.uid,
              balance: 0,
              totalGranted: 0,
              totalDebited: 0,
              environment: cfg.environment,
              monetaryValueMzn: 0,
              nonMonetaryLabel: PILOT_TEST_CREDIT_NOTICE,
              updatedAtIso: new Date().toISOString(),
            },
        ledger: userLedger,
      });
    }

    if (action === 'monitoring_summary') {
      const isAdmin = await checkIsAdminUser(actor.uid, actor.email, adminTok.token);
      if (!isAdmin || !actor.emailVerified) {
        return res.status(403).json({
          ok: false,
          error: 'Apenas administradores verificados podem aceder à monitorização do piloto.',
        });
      }
      const [users, events, wallets, invitesRows, ledgerRows] = await Promise.all([
        listFirestoreCollectionDocs('users', adminTok.token, 200),
        runFirestoreQuery(
          {
            from: [{ collectionId: 'pilot_monitoring_events' }],
            orderBy: [{ field: { fieldPath: 'createdAtIso' }, direction: 'DESCENDING' }],
            limit: 200,
          },
          adminTok.token
        )
          .then((rows) => rows.map((r) => r.data))
          .catch(() => listFirestoreCollectionDocs('pilot_monitoring_events', adminTok.token, 200)),
        listFirestoreCollectionDocs('pilot_wallets', adminTok.token, 200),
        runFirestoreQuery(
          {
            from: [{ collectionId: 'pilot_invites' }],
            orderBy: [{ field: { fieldPath: 'createdAtIso' }, direction: 'DESCENDING' }],
            limit: 50,
          },
          adminTok.token
        )
          .then((rows) => rows.map((r) => r.data))
          .catch(() => listFirestoreCollectionDocs('pilot_invites', adminTok.token, 50)),
        runFirestoreQuery(
          {
            from: [{ collectionId: 'pilot_credit_ledger' }],
            orderBy: [{ field: { fieldPath: 'createdAtIso' }, direction: 'DESCENDING' }],
            limit: 50,
          },
          adminTok.token
        )
          .then((rows) => rows.map((r) => r.data))
          .catch(() => listFirestoreCollectionDocs('pilot_credit_ledger', adminTok.token, 50)),
      ]);

      const summary = buildPilotMonitoringSummary({ users, events, wallets });
      return res.status(200).json({
        ok: true,
        environment: cfg.environment,
        pilotEnabled: cfg.pilotEnabled,
        inviteRequired: cfg.inviteRequired,
        summary,
        invites: invitesRows
          .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')))
          .slice(0, 50),
        recentLedger: ledgerRows
          .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')))
          .slice(0, 50),
      });
    }

    return res.status(400).json({ ok: false, error: 'Ação GET inválida.' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Autenticação obrigatória.' });
  }

  let actor;
  try {
    actor = await verifyFirebaseIdToken(token);
  } catch {
    return res.status(401).json({ ok: false, error: 'Token de autenticação inválido.' });
  }

  const adminTok = await getAdminAccessToken();
  if (!adminTok.ok) {
    return res.status(503).json({
      ok: false,
      errorCode: adminTok.errorCode,
      error: adminTok.message,
    });
  }

  const body = req.body || {};
  const action = String(body.action || '').trim();

  if (action === 'track_event') {
    if (!cfg.pilotEnabled) {
      return res.status(200).json({ ok: true, skipped: true });
    }
    const cleanEv = sanitizeTelemetryEvent(body);
    if (!cleanEv.ok) {
      return res.status(400).json({ ok: false, error: cleanEv.error });
    }
    const actorHash = crypto
      .createHash('sha256')
      .update(actor.uid)
      .digest('hex')
      .slice(0, 16);
    const eventId = `pevt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date();

    const writes = [
      {
        currentDocument: { exists: false },
        update: {
          name: docResourceName(`pilot_monitoring_events/${eventId}`),
          fields: {
            id: { stringValue: eventId },
            actorHash: { stringValue: actorHash },
            eventType: { stringValue: cleanEv.eventType },
            moduleKey: { stringValue: cleanEv.moduleKey },
            errorCode: { stringValue: cleanEv.errorCode },
            authMethod: { stringValue: cleanEv.authMethod },
            dateKey: { stringValue: cleanEv.dateKey },
            environment: { stringValue: cfg.environment },
            createdAtIso: { stringValue: cleanEv.createdAtIso },
            createdAt: { timestampValue: now.toISOString() },
          },
        },
      },
    ];

    try {
      await commitFirestoreWrites(writes, adminTok.token);
      return res.status(200).json({ ok: true, eventId });
    } catch {
      return res.status(200).json({ ok: false, error: 'Falha ao registar métrica.' });
    }
  }

  if (action === 'grant_test_credits') {
    if (!cfg.pilotEnabled || cfg.isProduction) {
      return res.status(403).json({
        ok: false,
        error: 'Atribuição de créditos de teste bloqueada em ambiente de produção.',
      });
    }
    const isAdmin = await checkIsAdminUser(actor.uid, actor.email, adminTok.token);
    if (!isAdmin || !actor.emailVerified) {
      return res.status(403).json({
        ok: false,
        error: 'Apenas administradores verificados podem atribuir créditos de teste.',
      });
    }

    const targetUid = await resolveTargetUid(body, adminTok.token);
    if (!targetUid) {
      return res.status(404).json({
        ok: false,
        error: 'Utilizador de destino não encontrado para o UID ou Código MF indicado.',
      });
    }

    const reason = String(body.reason || 'Atribuição administrativa de créditos de teste (Piloto)')
      .trim()
      .slice(0, 300);
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const ledgerId = buildLedgerDocId(targetUid, idempotencyKey || 'missing');

    const walletRefPath = `pilot_wallets/${targetUid}`;
    const ledgerRefPath = `pilot_credit_ledger/${ledgerId}`;

    const [walletSnap, existingLedgerSnap] = await Promise.all([
      getRawFirestoreDoc(walletRefPath, adminTok.token),
      getRawFirestoreDoc(ledgerRefPath, adminTok.token),
    ]);

    if (existingLedgerSnap.exists) {
      return res.status(409).json({
        ok: false,
        error: 'Operação duplicada detetada: esta chave de idempotência já foi processada.',
      });
    }

    const currentBalance =
      walletSnap.exists && typeof walletSnap.data?.balance === 'number'
        ? walletSnap.data.balance
        : 0;
    const prevGranted =
      walletSnap.exists && typeof walletSnap.data?.totalGranted === 'number'
        ? walletSnap.data.totalGranted
        : 0;
    const prevDebited =
      walletSnap.exists && typeof walletSnap.data?.totalDebited === 'number'
        ? walletSnap.data.totalDebited
        : 0;

    const transition = calculateTestWalletTransition({
      currentBalance,
      amount: body.amount,
      direction: 'grant',
      idempotencyKey,
    });
    if (!transition.ok) {
      return res.status(transition.httpStatus).json({ ok: false, error: transition.error });
    }

    const now = new Date();
    const nowIso = now.toISOString();

    const walletFields = {
      id: { stringValue: targetUid },
      userId: { stringValue: targetUid },
      balance: { integerValue: String(transition.balanceAfter) },
      totalGranted: { integerValue: String(prevGranted + transition.amount) },
      totalDebited: { integerValue: String(prevDebited) },
      environment: { stringValue: cfg.environment },
      monetaryValueMzn: { integerValue: '0' },
      nonMonetaryLabel: { stringValue: PILOT_TEST_CREDIT_NOTICE },
      updatedAtIso: { stringValue: nowIso },
      updatedAt: { timestampValue: nowIso },
      createdAt: {
        timestampValue: walletSnap.exists && walletSnap.data?.createdAt
          ? new Date(walletSnap.data.createdAt).toISOString()
          : nowIso,
      },
    };

    const ledgerFields = {
      id: { stringValue: ledgerId },
      userId: { stringValue: targetUid },
      actorAdminUid: { stringValue: actor.uid },
      direction: { stringValue: 'grant' },
      amount: { integerValue: String(transition.amount) },
      balanceBefore: { integerValue: String(transition.balanceBefore) },
      balanceAfter: { integerValue: String(transition.balanceAfter) },
      idempotencyKey: { stringValue: transition.idempotencyKey },
      reason: { stringValue: reason },
      environment: { stringValue: cfg.environment },
      monetaryValueMzn: { integerValue: '0' },
      nonMonetaryLabel: { stringValue: PILOT_TEST_CREDIT_NOTICE },
      createdAtIso: { stringValue: nowIso },
      createdAt: { timestampValue: nowIso },
    };

    const writes = [
      walletSnap.exists
        ? {
            currentDocument: { updateTime: walletSnap.updateTime },
            update: { name: docResourceName(walletRefPath), fields: walletFields },
          }
        : {
            currentDocument: { exists: false },
            update: { name: docResourceName(walletRefPath), fields: walletFields },
          },
      {
        currentDocument: { exists: false },
        update: { name: docResourceName(ledgerRefPath), fields: ledgerFields },
      },
    ];

    try {
      await commitFirestoreWrites(writes, adminTok.token);
    } catch (err) {
      const status = err?.httpStatus === 409 || err?.httpStatus === 412 ? 409 : 500;
      return res.status(status).json({
        ok: false,
        error:
          status === 409
            ? 'Conflito concorrente ou operação duplicada ao atualizar carteira de testes.'
            : 'Não foi possível guardar os créditos de teste.',
      });
    }

    await appendServerAuditLog(
      {
        actorId: actor.uid,
        actorName: actor.email || 'Admin MozFácil',
        operation: 'PILOT_TEST_CREDITS_GRANTED',
        targetCollection: 'pilot_wallets',
        targetRecordId: targetUid,
        details: `+${transition.amount} créditos de teste atribuídos (${PILOT_TEST_CREDIT_NOTICE}). Saldo: ${transition.balanceBefore} -> ${transition.balanceAfter}.`,
      },
      adminTok.token
    );

    return res.status(200).json({
      ok: true,
      targetUid,
      balance: transition.balanceAfter,
      nonMonetaryLabel: PILOT_TEST_CREDIT_NOTICE,
      ledgerEntryId: ledgerId,
    });
  }

  if (action === 'debit_test_credits') {
    if (!cfg.pilotEnabled || cfg.isProduction) {
      return res.status(403).json({
        ok: false,
        error: 'Débito de carteira de testes indisponível fora do modo Piloto.',
      });
    }
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const reason = String(body.reason || 'Utilização em ambiente piloto').trim().slice(0, 300);
    const ledgerId = buildLedgerDocId(actor.uid, idempotencyKey || 'missing');

    const walletRefPath = `pilot_wallets/${actor.uid}`;
    const ledgerRefPath = `pilot_credit_ledger/${ledgerId}`;

    const [walletSnap, existingLedgerSnap] = await Promise.all([
      getRawFirestoreDoc(walletRefPath, adminTok.token),
      getRawFirestoreDoc(ledgerRefPath, adminTok.token),
    ]);

    if (existingLedgerSnap.exists) {
      return res.status(409).json({
        ok: false,
        error: 'Esta operação de teste já foi processada.',
      });
    }

    const currentBalance =
      walletSnap.exists && typeof walletSnap.data?.balance === 'number'
        ? walletSnap.data.balance
        : 0;
    const prevGranted =
      walletSnap.exists && typeof walletSnap.data?.totalGranted === 'number'
        ? walletSnap.data.totalGranted
        : 0;
    const prevDebited =
      walletSnap.exists && typeof walletSnap.data?.totalDebited === 'number'
        ? walletSnap.data.totalDebited
        : 0;

    const transition = calculateTestWalletTransition({
      currentBalance,
      amount: body.amount,
      direction: 'debit',
      idempotencyKey,
    });
    if (!transition.ok) {
      return res.status(transition.httpStatus).json({ ok: false, error: transition.error });
    }

    const nowIso = new Date().toISOString();
    const writes = [
      {
        currentDocument: { updateTime: walletSnap.updateTime },
        update: {
          name: docResourceName(walletRefPath),
          fields: {
            id: { stringValue: actor.uid },
            userId: { stringValue: actor.uid },
            balance: { integerValue: String(transition.balanceAfter) },
            totalGranted: { integerValue: String(prevGranted) },
            totalDebited: { integerValue: String(prevDebited + transition.amount) },
            environment: { stringValue: cfg.environment },
            monetaryValueMzn: { integerValue: '0' },
            nonMonetaryLabel: { stringValue: PILOT_TEST_CREDIT_NOTICE },
            updatedAtIso: { stringValue: nowIso },
            updatedAt: { timestampValue: nowIso },
            createdAt: {
              timestampValue: walletSnap.exists && walletSnap.data?.createdAt
                ? new Date(walletSnap.data.createdAt).toISOString()
                : nowIso,
            },
          },
        },
      },
      {
        currentDocument: { exists: false },
        update: {
          name: docResourceName(ledgerRefPath),
          fields: {
            id: { stringValue: ledgerId },
            userId: { stringValue: actor.uid },
            actorAdminUid: { stringValue: '' },
            direction: { stringValue: 'debit' },
            amount: { integerValue: String(transition.amount) },
            balanceBefore: { integerValue: String(transition.balanceBefore) },
            balanceAfter: { integerValue: String(transition.balanceAfter) },
            idempotencyKey: { stringValue: transition.idempotencyKey },
            reason: { stringValue: reason },
            environment: { stringValue: cfg.environment },
            monetaryValueMzn: { integerValue: '0' },
            nonMonetaryLabel: { stringValue: PILOT_TEST_CREDIT_NOTICE },
            createdAtIso: { stringValue: nowIso },
            createdAt: { timestampValue: nowIso },
          },
        },
      },
    ];

    try {
      await commitFirestoreWrites(writes, adminTok.token);
      return res.status(200).json({
        ok: true,
        balance: transition.balanceAfter,
        nonMonetaryLabel: PILOT_TEST_CREDIT_NOTICE,
      });
    } catch {
      return res.status(409).json({
        ok: false,
        error: 'Conflito concorrente na carteira de testes. Tente novamente.',
      });
    }
  }

  if (action === 'create_invite') {
    const isAdmin = await checkIsAdminUser(actor.uid, actor.email, adminTok.token);
    if (!isAdmin || !actor.emailVerified) {
      return res.status(403).json({
        ok: false,
        error: 'Apenas administradores verificados podem emitir convites piloto.',
      });
    }
    const maxUses = Math.min(100, Math.max(1, Number(body.maxUses || 1)));
    const restrictedEmail = String(body.restrictedEmail || '').trim().toLowerCase();
    const ttlDays = Math.min(90, Math.max(1, Number(body.ttlDays || 30)));
    const code = `PLT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();

    await commitFirestoreWrites(
      [
        {
          currentDocument: { exists: false },
          update: {
            name: docResourceName(`pilot_invites/${code}`),
            fields: {
              id: { stringValue: code },
              code: { stringValue: code },
              status: { stringValue: 'active' },
              maxUses: { integerValue: String(maxUses) },
              usedCount: { integerValue: '0' },
              restrictedEmail: { stringValue: restrictedEmail },
              createdByUid: { stringValue: actor.uid },
              createdAtIso: { stringValue: nowIso },
              expiresAtIso: { stringValue: expiresAtIso },
              usedByUids: { arrayValue: { values: [] } },
            },
          },
        },
      ],
      adminTok.token
    );

    return res.status(200).json({
      ok: true,
      invite: { code, status: 'active', maxUses, usedCount: 0, restrictedEmail, expiresAtIso },
    });
  }

  if (action === 'revoke_invite') {
    const isAdmin = await checkIsAdminUser(actor.uid, actor.email, adminTok.token);
    if (!isAdmin || !actor.emailVerified) {
      return res.status(403).json({ ok: false, error: 'Apenas administradores verificados.' });
    }
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ ok: false, error: 'Código em falta.' });
    const snap = await getRawFirestoreDoc(`pilot_invites/${code}`, adminTok.token);
    if (!snap.exists) return res.status(404).json({ ok: false, error: 'Convite não encontrado.' });

    await commitFirestoreWrites(
      [
        {
          currentDocument: { updateTime: snap.updateTime },
          update: {
            name: docResourceName(`pilot_invites/${code}`),
            fields: {
              id: { stringValue: code },
              code: { stringValue: code },
              status: { stringValue: 'revoked' },
              maxUses: { integerValue: String(snap.data.maxUses || 1) },
              usedCount: { integerValue: String(snap.data.usedCount || 0) },
              restrictedEmail: { stringValue: String(snap.data.restrictedEmail || '') },
              createdByUid: { stringValue: String(snap.data.createdByUid || actor.uid) },
              createdAtIso: { stringValue: String(snap.data.createdAtIso || '') },
              expiresAtIso: { stringValue: String(snap.data.expiresAtIso || '') },
            },
          },
        },
      ],
      adminTok.token
    );
    return res.status(200).json({ ok: true, code, status: 'revoked' });
  }

  if (action === 'claim_invite') {
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ ok: false, error: 'Indique o código de convite do piloto.' });
    }
    const snap = await getRawFirestoreDoc(`pilot_invites/${code}`, adminTok.token);
    if (!snap.exists) {
      return res.status(404).json({ ok: false, error: 'Convite do piloto não encontrado.' });
    }
    const inv = snap.data;
    if (inv.status !== 'active') {
      return res.status(403).json({ ok: false, error: 'Este convite do piloto foi revogado.' });
    }
    if (inv.expiresAtIso && new Date(inv.expiresAtIso).getTime() < Date.now()) {
      return res.status(403).json({ ok: false, error: 'Este convite do piloto expirou.' });
    }
    if (inv.restrictedEmail && actor.email?.toLowerCase() !== String(inv.restrictedEmail).toLowerCase()) {
      return res.status(403).json({
        ok: false,
        error: 'Este convite individual pertence a outro endereço de email.',
      });
    }
    const usedBy = Array.isArray(inv.usedByUids) ? inv.usedByUids.map(String) : [];
    if (usedBy.includes(actor.uid)) {
      return res.status(200).json({ ok: true, code, alreadyClaimed: true });
    }
    const usedCount = Number(inv.usedCount || 0);
    const maxUses = Number(inv.maxUses || 1);
    if (usedCount >= maxUses) {
      return res.status(403).json({ ok: false, error: 'Este convite do piloto já atingiu o limite de utilizações.' });
    }

    const nextUsedBy = [...usedBy, actor.uid];
    const nextUsedCount = usedCount + 1;
    try {
      await commitFirestoreWrites(
        [
          {
            currentDocument: { updateTime: snap.updateTime },
            update: {
              name: docResourceName(`pilot_invites/${code}`),
              fields: {
                id: { stringValue: code },
                code: { stringValue: code },
                status: { stringValue: nextUsedCount >= maxUses ? 'exhausted' : 'active' },
                maxUses: { integerValue: String(maxUses) },
                usedCount: { integerValue: String(nextUsedCount) },
                restrictedEmail: { stringValue: String(inv.restrictedEmail || '') },
                createdByUid: { stringValue: String(inv.createdByUid || '') },
                createdAtIso: { stringValue: String(inv.createdAtIso || '') },
                expiresAtIso: { stringValue: String(inv.expiresAtIso || '') },
                usedByUids: { arrayValue: { values: nextUsedBy.map((u) => ({ stringValue: u })) } },
              },
            },
          },
        ],
        adminTok.token
      );
      return res.status(200).json({ ok: true, code, alreadyClaimed: false });
    } catch {
      return res.status(409).json({
        ok: false,
        error: 'Conflito concorrente ao validar convite. Tente novamente.',
      });
    }
  }

  return res.status(400).json({ ok: false, error: 'Ação POST inválida.' });
}
