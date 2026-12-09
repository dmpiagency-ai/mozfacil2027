import React, { useEffect, useState } from 'react';
import { resolveProfileShareLink, confirmProfileShareAccess } from '../services/mfProfileShareService';
import { lookupPublicMfCode } from '../services/mfIdentityService';

export default function ProfileShareViewer({ token, viewerUid, onClose }: { token: string; viewerUid: string; onClose: () => void }) {
  const [state, setState] = useState<'loading' | 'confirm' | 'view' | 'expired' | 'error'>('loading');
  const [ownerMfCode, setOwnerMfCode] = useState('');
  const [profile, setProfile] = useState<{ displayName: string; maskedPhone?: string; accountStatus: string } | null>(null);

  useEffect(() => {
    (async () => {
      const r = await resolveProfileShareLink(token);
      if (!r.valid) { setState('expired'); return; }
      setOwnerMfCode(r.ownerMfCode);
      const p = await lookupPublicMfCode(r.ownerMfCode);
      setProfile({ displayName: p.displayName, maskedPhone: p.maskedPhone, accountStatus: p.accountStatus });
      setState('confirm');
    })();
  }, [token]);

  const accept = async () => {
    const ok = await confirmProfileShareAccess(token, viewerUid);
    if (!ok) { setState('expired'); return; }
    setState('view');
  };

  if (state === 'loading') return <div className="p-4">A carregar...</div>;
  if (state === 'expired') return <div className="p-4">Link expirado ou já utilizado. <button onClick={onClose}>Fechar</button></div>;
  if (state === 'confirm') return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl p-5 max-w-sm w-full text-center">
        <h3 className="font-bold mb-2">Confirmar acesso ao perfil</h3>
        <p className="text-sm mb-4">Deseja visualizar o perfil de {profile?.displayName || ownerMfCode}? Este acesso será registado.</p>
        <div className="flex gap-2 justify-center">
          <button onClick={accept} className="px-4 py-2 bg-green-600 text-white rounded">Confirmar</button>
          <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded">Cancelar</button>
        </div>
      </div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl p-5 max-w-sm w-full">
        <h3 className="font-bold mb-2">{profile?.displayName || ownerMfCode}</h3>
        <p className="text-sm">Código MF: {ownerMfCode}</p>
        {profile?.maskedPhone && <p className="text-sm">Telefone: {profile.maskedPhone}</p>}
        <p className="text-xs text-gray-400 mt-2">Estado: {profile?.accountStatus}</p>
        <button onClick={onClose} className="mt-3 px-4 py-2 bg-[#0A2F5A] text-white rounded">Fechar</button>
      </div>
    </div>
  );
}
