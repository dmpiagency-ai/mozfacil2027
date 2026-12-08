import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  LocateFixed,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  saveCustomBairroInDb,
  subscribeCustomBairros,
} from '../services/customBairroService';
import {
  type CustomBairroEntry,
  getCascadingSearchGeoOptions,
  normalizeMfQueryCode,
  type StandardizedSearchFilterState,
} from '../utils/standardizedSearchLogic';

interface StandardModuleSearchBarProps {
  value: StandardizedSearchFilterState;
  onChange: (next: StandardizedSearchFilterState) => void;
  onOpenByMfCode: (mfCode: string) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string };
  onToggleNearMe: () => void;
  nearMeActive: boolean;
  isLocatingNearMe?: boolean;
  nearMeResultCount?: number;
  currentUserId?: string | null;
  extraKnownBairros?: string[];
  variant?: 'light' | 'dark';
  onResetAll?: () => void;
}

export const StandardModuleSearchBar: React.FC<StandardModuleSearchBarProps> = ({
  value,
  onChange,
  onOpenByMfCode,
  onToggleNearMe,
  nearMeActive,
  isLocatingNearMe = false,
  nearMeResultCount,
  currentUserId,
  extraKnownBairros = [],
  variant = 'light',
  onResetAll,
}) => {
  const [customBairros, setCustomBairros] = useState<CustomBairroEntry[]>([]);
  const [manualBairroMode, setManualBairroMode] = useState(false);
  const [manualBairroInput, setManualBairroInput] = useState('');
  const [isSavingBairro, setIsSavingBairro] = useState(false);
  const [bairroFeedback, setBairroFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isJumpingMf, setIsJumpingMf] = useState(false);
  const [mfFeedback, setMfFeedback] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeCustomBairros(setCustomBairros);
    return () => unsub();
  }, []);

  const geoOptions = useMemo(
    () =>
      getCascadingSearchGeoOptions({
        province: value.province,
        district: value.district,
        customBairros,
        extraKnownBairros,
      }),
    [value.province, value.district, customBairros, extraKnownBairros]
  );

  const handleMfSubmit = async () => {
    const normalized = normalizeMfQueryCode(value.mfCode);
    setMfFeedback(null);
    if (!normalized) {
      setMfFeedback('Introduza um código MF (ex.: MF-12) para abrir directamente.');
      return;
    }
    setIsJumpingMf(true);
    try {
      const res = await onOpenByMfCode(normalized);
      if (!res.ok) {
        setMfFeedback(
          res.message || `Nenhum perfil publicado encontrado para ${normalized}.`
        );
      }
    } finally {
      setIsJumpingMf(false);
    }
  };

  const handleSaveManualBairro = async () => {
    const clean = manualBairroInput.trim();
    setBairroFeedback(null);
    if (!clean || clean.length < 2) {
      setBairroFeedback({
        type: 'error',
        text: 'Escreva o nome do bairro (mínimo 2 caracteres).',
      });
      return;
    }
    setIsSavingBairro(true);
    try {
      const res = await saveCustomBairroInDb({
        province: value.province,
        district: value.district,
        name: clean,
        createdByUid: currentUserId,
      });
      if (res.ok && res.bairro) {
        setCustomBairros((prev) => {
          const exists = prev.some((b) => b.id === res.bairro!.id);
          return exists ? prev : [...prev, res.bairro!];
        });
        onChange({ ...value, neighborhood: res.bairro.name });
        setManualBairroMode(false);
        setManualBairroInput('');
        setBairroFeedback({
          type: 'success',
          text: `Bairro "${res.bairro.name}" guardado.`,
        });
      } else {
        // Apply immediately for search even if persistence requires login
        onChange({ ...value, neighborhood: clean });
        setBairroFeedback({
          type: 'error',
          text: res.errorMessage || 'Filtro aplicado. Inicie sessão para guardar na lista.',
        });
      }
    } finally {
      setIsSavingBairro(false);
    }
  };

  const isDark = variant === 'dark';
  const labelCls = isDark
    ? 'text-[10px] font-extrabold uppercase tracking-wider text-blue-100 block mb-1'
    : 'text-[10px] font-extrabold uppercase tracking-wider text-[#0A2F5A] block mb-1';
  const inputCls = isDark
    ? 'w-full h-9 px-2.5 rounded-xl bg-white text-slate-900 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#FF6B00] disabled:opacity-55'
    : 'w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-slate-900 text-xs font-semibold focus:outline-none focus:border-[#FF6B00] disabled:opacity-55';

  const hasAnyFilter = Boolean(
    value.mfCode ||
      nearMeActive ||
      value.province ||
      value.district ||
      value.neighborhood ||
      value.streetOrAvenue
  );

  return (
    <div
      className={
        isDark
          ? 'rounded-2xl bg-white/10 border border-white/15 p-2.5 sm:p-3 space-y-2'
          : 'rounded-2xl bg-white border border-slate-200 p-3 sm:p-3.5 shadow-xs space-y-2.5'
      }
    >
      {/* Ordem padronizada exacta: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 items-end">
        {/* 1. MF (Acesso rápido directo por código MF) */}
        <div>
          <label className={labelCls}>1. MF</label>
          <div className="flex gap-1">
            <input
              type="text"
              value={value.mfCode}
              onChange={(e) => {
                setMfFeedback(null);
                onChange({ ...value, mfCode: e.target.value.toUpperCase() });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleMfSubmit();
                }
              }}
              placeholder="Ex.: MF-12"
              aria-label="Pesquisar por código MF"
              className={`${inputCls} font-mono uppercase`}
            />
            <button
              type="button"
              onClick={() => void handleMfSubmit()}
              disabled={isJumpingMf}
              title="Abrir perfil correspondente directamente pelo código MF"
              className="h-9 px-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-[11px] font-black shrink-0 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{isJumpingMf ? '...' : 'Abrir'}</span>
            </button>
          </div>
        </div>

        {/* 2. Perto de mim (GPS) */}
        <div>
          <label className={labelCls}>2. Perto de mim</label>
          <button
            type="button"
            onClick={onToggleNearMe}
            disabled={isLocatingNearMe}
            className={`w-full h-9 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
              nearMeActive
                ? 'bg-[#FF6B00] border-[#FF6B00] text-white shadow-xs'
                : isDark
                  ? 'bg-white text-[#0A2F5A] border-white hover:bg-blue-50'
                  : 'bg-slate-50 border-slate-300 text-[#0A2F5A] hover:bg-slate-100'
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isLocatingNearMe
                ? 'A localizar GPS...'
                : nearMeActive
                  ? typeof nearMeResultCount === 'number'
                    ? `Perto de mim (${nearMeResultCount})`
                    : 'Perto de mim ✓'
                  : 'Perto de mim'}
            </span>
          </button>
        </div>

        {/* 3. Província */}
        <div>
          <label className={labelCls}>3. Província</label>
          <select
            value={value.province}
            onChange={(e) => {
              setBairroFeedback(null);
              setManualBairroMode(false);
              onChange({
                ...value,
                province: e.target.value,
                district: '',
                neighborhood: '',
                streetOrAvenue: '',
              });
            }}
            aria-label="Seleccionar Província"
            className={inputCls}
          >
            <option value="">Todas as províncias</option>
            {geoOptions.provinces.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        {/* 4. Distrito/Município */}
        <div>
          <label className={labelCls}>4. Distrito / Município</label>
          <select
            value={value.district}
            disabled={!value.province}
            onChange={(e) => {
              setBairroFeedback(null);
              setManualBairroMode(false);
              onChange({
                ...value,
                district: e.target.value,
                neighborhood: '',
              });
            }}
            aria-label="Seleccionar Distrito ou Município"
            className={inputCls}
          >
            <option value="">
              {value.province
                ? 'Todos os distritos'
                : 'Escolha a Província'}
            </option>
            {geoOptions.districts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Bairro (Seleccionar ou escrever manualmente e guardar) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              className={
                isDark
                  ? 'text-[10px] font-extrabold uppercase tracking-wider text-blue-100'
                  : 'text-[10px] font-extrabold uppercase tracking-wider text-[#0A2F5A]'
              }
            >
              5. Bairro
            </label>
            {value.province && value.district && (
              <button
                type="button"
                onClick={() => {
                  setBairroFeedback(null);
                  setManualBairroMode((prev) => !prev);
                }}
                className={`text-[10px] font-extrabold underline cursor-pointer ${
                  isDark ? 'text-amber-300' : 'text-[#FF6B00]'
                }`}
              >
                {manualBairroMode ? 'Escolher lista' : '+ Outro bairro'}
              </button>
            )}
          </div>

          {!manualBairroMode ? (
            <select
              value={value.neighborhood}
              disabled={!value.district}
              onChange={(e) => {
                setBairroFeedback(null);
                onChange({
                  ...value,
                  neighborhood: e.target.value,
                });
              }}
              aria-label="Seleccionar Bairro"
              className={inputCls}
            >
              <option value="">
                {value.district
                  ? `Todos os bairros (${geoOptions.bairros.length})`
                  : 'Escolha o Distrito'}
              </option>
              {geoOptions.bairros.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              {value.neighborhood &&
                !geoOptions.bairros.includes(value.neighborhood) && (
                  <option value={value.neighborhood}>{value.neighborhood}</option>
                )}
            </select>
          ) : (
            <div className="flex gap-1">
              <input
                type="text"
                value={manualBairroInput}
                onChange={(e) => setManualBairroInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveManualBairro();
                  }
                }}
                placeholder="Escrever bairro..."
                aria-label="Escrever nome do bairro manualmente"
                className={inputCls}
              />
              <button
                type="button"
                disabled={isSavingBairro}
                onClick={() => void handleSaveManualBairro()}
                className="h-9 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black shrink-0 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isSavingBairro ? '...' : 'Guardar'}</span>
              </button>
            </div>
          )}
        </div>

        {/* 6. Rua/Avenida */}
        <div>
          <label className={labelCls}>6. Rua / Avenida</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={value.streetOrAvenue}
              onChange={(e) =>
                onChange({ ...value, streetOrAvenue: e.target.value })
              }
              placeholder="Nome da rua ou avenida..."
              aria-label="Filtrar por Rua ou Avenida"
              className={`${inputCls} pl-8`}
            />
          </div>
        </div>
      </div>

      {/* Feedback de acção directa / GPS / Bairro guardado */}
      {(mfFeedback || bairroFeedback || nearMeActive || hasAnyFilter) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {nearMeActive && (
              <span
                className={`inline-flex items-center gap-1 font-extrabold ${
                  isDark ? 'text-amber-300' : 'text-[#0A2F5A]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                <span>
                  Vista Perto de mim activa — ordenado por proximidade GPS
                </span>
              </span>
            )}
            {mfFeedback && (
              <span
                className={`inline-flex items-center gap-1 font-bold ${
                  isDark ? 'text-amber-200' : 'text-red-700'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{mfFeedback}</span>
              </span>
            )}
            {bairroFeedback && (
              <span
                className={`inline-flex items-center gap-1 font-bold ${
                  bairroFeedback.type === 'success'
                    ? isDark
                      ? 'text-emerald-300'
                      : 'text-emerald-700'
                    : isDark
                      ? 'text-amber-200'
                      : 'text-amber-700'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{bairroFeedback.text}</span>
              </span>
            )}
          </div>

          {hasAnyFilter && onResetAll && (
            <button
              type="button"
              onClick={() => {
                setMfFeedback(null);
                setBairroFeedback(null);
                setManualBairroMode(false);
                onResetAll();
              }}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                isDark
                  ? 'bg-white/15 hover:bg-white/25 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-[#0A2F5A]'
              }`}
            >
              <RefreshCw className="w-3 h-3" />
              <span>Limpar pesquisa</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
