export type AppEnvironmentKind = 'pilot' | 'preview' | 'production';

export interface EnvironmentRuntimeProfile {
  environment: AppEnvironmentKind;
  isPilotMode: boolean;
  isPilotInviteRequired: boolean;
  isProduction: boolean;
  otpRequiredForRegistration: boolean;
  realPaymentsEnabled: boolean;
  testCreditsLabel: string;
  pilotModeEnabled: boolean;
  pilotInviteRequired: boolean;
  smsOtpEnabled: boolean;
}

function getViteEnv(): Record<string, string | undefined> {
  if (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string | undefined> }).env) {
    return (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  }
  return {};
}

function getProcessEnv(): Record<string, string | undefined> {
  if (typeof process !== 'undefined' && process.env) {
    return process.env as Record<string, string | undefined>;
  }
  return {};
}

export function resolveEnvironmentProfile(overrides?: {
  appEnv?: string;
  pilotModeEnabled?: string;
  pilotInviteRequired?: string;
  otpEnabled?: string;
  hostname?: string;
}): EnvironmentRuntimeProfile {
  const viteEnv = getViteEnv();
  const procEnv = getProcessEnv();

  const rawEnv = (
    overrides?.appEnv ??
    viteEnv.VITE_APP_ENV ??
    procEnv.APP_ENV ??
    ''
  )
    .trim()
    .toLowerCase();

  const hostname =
    overrides?.hostname ??
    (typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '');

  const isPreviewOrDevHost =
    hostname.includes('localhost') ||
    hostname.includes('127.0.0.1') ||
    hostname.includes('ais-dev-') ||
    hostname.includes('ais-pre-');

  let environment: AppEnvironmentKind = 'pilot';
  if (rawEnv === 'production' || rawEnv === 'prod') {
    environment = 'production';
  } else if (rawEnv === 'preview' || rawEnv === 'staging') {
    environment = 'preview';
  } else if (rawEnv === 'pilot' || rawEnv === 'piloto') {
    environment = 'pilot';
  } else if (!rawEnv && !isPreviewOrDevHost && hostname.includes('mozfacil')) {
    environment = 'preview';
  }

  const rawPilotFlag = (
    overrides?.pilotModeEnabled ??
    viteEnv.VITE_PILOT_MODE_ENABLED ??
    procEnv.PILOT_MODE_ENABLED ??
    ''
  )
    .trim()
    .toLowerCase();

  // Production NEVER silently enables pilot test credits unless explicitly set to pilot env
  const isPilotMode =
    environment === 'production'
      ? false
      : rawPilotFlag === 'false' || rawPilotFlag === '0'
        ? false
        : true;

  const rawInviteFlag = (
    overrides?.pilotInviteRequired ??
    viteEnv.VITE_PILOT_INVITE_REQUIRED ??
    procEnv.PILOT_INVITE_REQUIRED ??
    'false'
  )
    .trim()
    .toLowerCase();

  const isPilotInviteRequired = isPilotMode && (rawInviteFlag === 'true' || rawInviteFlag === '1');

  const rawOtpFlag = (
    overrides?.otpEnabled ??
    viteEnv.VITE_OTP_ENABLED ??
    procEnv.OTP_ENABLED ??
    'false'
  )
    .trim()
    .toLowerCase();

  const otpEnabled = rawOtpFlag === 'true' || rawOtpFlag === '1';

  return {
    environment,
    isPilotMode,
    isPilotInviteRequired,
    isProduction: environment === 'production',
    otpRequiredForRegistration: environment === 'production' || (otpEnabled && !isPilotMode),
    realPaymentsEnabled: environment === 'production',
    testCreditsLabel: 'Créditos de teste — sem valor monetário',
    pilotModeEnabled: isPilotMode,
    pilotInviteRequired: isPilotInviteRequired,
    smsOtpEnabled: !isPilotMode || otpEnabled,
  };
}

export const RUNTIME_ENVIRONMENT = resolveEnvironmentProfile();
export const APP_ENVIRONMENT = RUNTIME_ENVIRONMENT.environment;
export const IS_PILOT_MODE = RUNTIME_ENVIRONMENT.isPilotMode;
export const IS_PILOT_INVITE_REQUIRED = RUNTIME_ENVIRONMENT.isPilotInviteRequired;
export const IS_PRODUCTION_ENV = RUNTIME_ENVIRONMENT.isProduction;
export const PILOT_TEST_CREDITS_LABEL = RUNTIME_ENVIRONMENT.testCreditsLabel;
