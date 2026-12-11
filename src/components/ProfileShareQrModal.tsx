import React, { useEffect, useState, useRef } from 'react';
import QRCode from 'qrcode';
import { createProfileShareLink } from '../services/mfProfileShareService';

interface Props {
  ownerUid: string;
  ownerMfCode: string;
  onClose: () => void;
}

export default function ProfileShareQrModal({ ownerUid, ownerMfCode, onClose }: Props) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [url, setUrl] = useState<string>('');
  const [token, setToken] = useState<string>('');
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await createProfileShareLink({ ownerUid, ownerMfCode, ttlHours: 24 });
      if (cancelled) return;
      setToken(res.token);
      setUrl(res.url);
      const du = await QRCode.toDataURL(res.url, { width: 240, margin: 2 });
      if (!cancelled) setDataUrl(du);
    })();
    return () => { cancelled = true; };
  }, [ownerUid, ownerMfCode]);

  // Trap focus and handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    // Focus the modal for screen readers
    modalRef.current?.focus();
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="qr-modal-title">
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bg-white rounded-2xl p-5 max-w-sm w-full text-center"
      >
        <h3 id="qr-modal-title" className="font-bold text-lg mb-3">Partilhar meu perfil MF</h3>
        {dataUrl && <img src={dataUrl} alt="QR Code para partilhar perfil" className="mx-auto mb-3" />}
        <p className="text-xs text-gray-500 break-all mb-3">{url}</p>
        <p className="text-xs text-gray-400 mb-3">Expira em 24h ou após primeiro acesso.</p>
        <button onClick={onClose} className="min-h-[44px] px-4 py-2 bg-[#0A2F5A] text-white rounded font-bold">Fechar</button>
      </div>
    </div>
  );
}
