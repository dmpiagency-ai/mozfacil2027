import {
  auth,
  createUserWithEmailAndPassword,
  formatFirebaseEmailAuthError,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from '../firebase';
import {
  APP_ENVIRONMENT,
  PILOT_TEST_CREDITS_LABEL,
  RUNTIME_ENVIRONMENT,
} from '../config/environment';
import type {
  PilotCreditLedgerEntry,
  PilotInviteRecord,
  PilotMonitoringSummary,
  PilotTestWallet,
} from '../types/mozfacil';

export interface PilotStatusResponse {
  ok: boolean;
  environment: string;
  pilotModeEnabled: boolean;
  inviteRequired: boolean;
  realPaymentsEnabled: boolean;
  smsOtpEnabled: boolean;
  testCreditsNotice: string;
}

async function getBearerHeader(): Promise<Record<string, string>> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function signInPilotWithEmailPassword(params: {
  email: string;
  password: string;
}): Promise<void> {
  const cleanEmail = params.email.trim();
  if (!cleanEmail || !params.password) {
    throw new Error('Preencha o endereço de e-mail e a palavra-passe.');
  }
  try {
    await signInWithEmailAndPassword(auth, cleanEmail, params.password);
  } catch (err) {
    throw new Error(formatFirebaseEmailAuthError(err));
  }
}

export async function registerPilotWithEmailPassword(params: {
  email: string;
  password: string;
  displayName?: string;
  inviteCode?: string;
}): Promise<void> {
  const cleanEmail = params.email.trim();
  const cleanInvite = (params.inviteCode || '').trim().toUpperCase();
  if (!cleanEmail || !params.password) {
    throw new Error('Indique um endereço de e-mail válido e uma palavra-passe.');
  }
  if (RUNTIME_ENVIRONMENT.pilotInviteRequired && !cleanInvite) {
    throw new Error('O Modo Piloto atual exige um código de convite individual.');
  }

  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
    const cleanName = (params.displayName || '').trim();
    if (cleanName && cred.user) {
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
    }
    if (cleanInvite) {
      const claimRes = await claimPilotInvite(cleanInvite);
      if (!claimRes.ok) {
        throw new Error(claimRes.message || 'Código de convite piloto inválido.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('convite')) {
      throw err;
    }
    throw new Error(formatFirebaseEmailAuthError(err));
  }
}

export async function sendPilotPasswordReset(email: string): Promise<string> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error('Introduza o endereço de e-mail da sua conta para recuperar a palavra-passe.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return 'Enviámos as instruções de reposição de palavra-passe para o seu e-mail.';
  } catch (err) {
    throw new Error(formatFirebaseEmailAuthError(err));
  }
}

export async function fetchPilotStatus(): Promise<PilotStatusResponse> {
  const fallback: PilotStatusResponse = {
    ok: true,
    environment: APP_ENVIRONMENT,
    pilotModeEnabled: RUNTIME_ENVIRONMENT.pilotModeEnabled,
    inviteRequired: RUNTIME_ENVIRONMENT.pilotInviteRequired,
    realPaymentsEnabled: RUNTIME_ENVIRONMENT.realPaymentsEnabled,
    smsOtpEnabled: RUNTIME_ENVIRONMENT.smsOtpEnabled,
    testCreditsNotice: PILOT_TEST_CREDITS_LABEL,
  };
  try {
    const resp = await fetch('/api/pilot?action=status', { method: 'GET' });
    if (!resp.ok) return fallback;
    const data = (await resp.json().catch(() => null)) as Partial<PilotStatusResponse> | null;
    if (!data || typeof data.environment !== 'string') return fallback;
    return {
      ok: Boolean(data.ok),
      environment: data.environment,
      pilotModeEnabled: Boolean(data.pilotModeEnabled),
      inviteRequired: Boolean(data.inviteRequired),
      realPaymentsEnabled: Boolean(data.realPaymentsEnabled),
      smsOtpEnabled: Boolean(data.smsOtpEnabled),
      testCreditsNotice: data.testCreditsNotice || PILOT_TEST_CREDITS_LABEL,
    };
  } catch {
    return fallback;
  }
}

export async function fetchMyPilotWallet(): Promise<{
  ok: boolean;
  wallet: PilotTestWallet | null;
  ledger: PilotCreditLedgerEntry[];
  notice: string;
  message?: string;
}> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return {
      ok: false,
      wallet: null,
      ledger: [],
      notice: PILOT_TEST_CREDITS_LABEL,
      message: 'Inicie sessão para consultar os créditos de teste.',
    };
  }
  const resp = await fetch('/api/pilot?action=wallet', {
    method: 'GET',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    wallet?: PilotTestWallet | null;
    ledger?: PilotCreditLedgerEntry[];
    notice?: string;
    message?: string;
  };
  return {
    ok: Boolean(resp.ok && data.ok),
    wallet: data.wallet || null,
    ledger: Array.isArray(data.ledger) ? data.ledger : [],
    notice: data.notice || PILOT_TEST_CREDITS_LABEL,
    message: data.message,
  };
}

export async function adminGrantPilotTestCredits(params: {
  targetUserId: string;
  amount: number;
  reason: string;
  idempotencyKey?: string;
}): Promise<{
  ok: boolean;
  balance?: number;
  entry?: PilotCreditLedgerEntry;
  message: string;
}> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return { ok: false, message: 'Sessão de administrador obrigatória.' };
  }
  const resp = await fetch('/api/pilot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      action: 'grant_test_credits',
      targetUserId: params.targetUserId.trim(),
      amount: params.amount,
      reason: params.reason.trim(),
      idempotencyKey:
        params.idempotencyKey ||
        `grant_${params.targetUserId.trim()}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    wallet?: PilotTestWallet;
    entry?: PilotCreditLedgerEntry;
    message?: string;
  };
  return {
    ok: Boolean(resp.ok && data.ok),
    balance: data.wallet?.balance,
    entry: data.entry,
    message: data.message || (resp.ok ? 'Créditos de teste atribuídos.' : 'Erro ao atribuir créditos de teste.'),
  };
}

export async function debitMyPilotTestCredits(params: {
  amount: number;
  moduleKey: string;
  reason: string;
  idempotencyKey: string;
}): Promise<{ ok: boolean; balance?: number; message: string }> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return { ok: false, message: 'Autenticação obrigatória.' };
  }
  const resp = await fetch('/api/pilot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      action: 'debit_test_credits',
      ...params,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    wallet?: PilotTestWallet;
    message?: string;
  };
  return {
    ok: Boolean(resp.ok && data.ok),
    balance: data.wallet?.balance,
    message: data.message || (resp.ok ? 'Débito de teste registado.' : 'Saldo de teste insuficiente.'),
  };
}

export async function claimPilotInvite(inviteCode: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return { ok: false, message: 'Autenticação obrigatória para validar o convite.' };
  }
  const resp = await fetch('/api/pilot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      action: 'claim_invite',
      inviteCode: inviteCode.trim().toUpperCase(),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string };
  return {
    ok: Boolean(resp.ok && data.ok),
    message: data.message || (resp.ok ? 'Convite piloto validado.' : 'Convite inválido.'),
  };
}

export async function adminCreatePilotInvite(params?: {
  inviteCode?: string;
  targetEmail?: string;
}): Promise<{ ok: boolean; invite?: PilotInviteRecord; message: string }> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return { ok: false, message: 'Sessão de administrador obrigatória.' };
  }
  const resp = await fetch('/api/pilot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      action: 'create_invite',
      inviteCode: params?.inviteCode?.trim().toUpperCase(),
      targetEmail: params?.targetEmail?.trim(),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    invite?: PilotInviteRecord;
    message?: string;
  };
  return {
    ok: Boolean(resp.ok && data.ok),
    invite: data.invite,
    message: data.message || (resp.ok ? 'Convite criado.' : 'Falha ao criar convite.'),
  };
}

export async function adminRevokePilotInvite(inviteCode: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return { ok: false, message: 'Sessão de administrador obrigatória.' };
  }
  const resp = await fetch('/api/pilot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({
      action: 'revoke_invite',
      inviteCode: inviteCode.trim().toUpperCase(),
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string };
  return {
    ok: Boolean(resp.ok && data.ok),
    message: data.message || (resp.ok ? 'Convite revogado.' : 'Falha ao revogar convite.'),
  };
}

export async function fetchAdminPilotMonitoring(): Promise<{
  ok: boolean;
  summary?: PilotMonitoringSummary;
  invites?: PilotInviteRecord[];
  recentLedger?: PilotCreditLedgerEntry[];
  message?: string;
}> {
  const headers = await getBearerHeader();
  if (!headers.Authorization) {
    return { ok: false, message: 'Sessão de administrador obrigatória.' };
  }
  const resp = await fetch('/api/pilot?action=monitoring_summary', {
    method: 'GET',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    summary?: PilotMonitoringSummary;
    invites?: PilotInviteRecord[];
    recentLedger?: PilotCreditLedgerEntry[];
    message?: string;
  };
  return {
    ok: Boolean(resp.ok && data.ok),
    summary: data.summary,
    invites: Array.isArray(data.invites) ? data.invites : [],
    recentLedger: Array.isArray(data.recentLedger) ? data.recentLedger : [],
    message: data.message,
  };
}

export async function trackPilotMonitoringEvent(params: {
  eventType: 'registration' | 'login' | 'module_use' | 'error';
  moduleKey?: string;
  errorCode?: string;
}): Promise<void> {
  try {
    const headers = await getBearerHeader();
    if (!headers.Authorization) return;
    await fetch('/api/pilot', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({
        action: 'track_event',
        eventType: params.eventType,
        moduleKey: (params.moduleKey || '').slice(0, 64),
        errorCode: (params.errorCode || '').slice(0, 64),
      }),
    });
  } catch {
    // Non-blocking telemetry
  }
}
