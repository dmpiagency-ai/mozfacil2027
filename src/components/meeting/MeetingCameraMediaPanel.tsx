import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Image as ImageIcon,
  Video,
  SwitchCamera,
  Check,
  RotateCcw,
  Trash2,
  Upload,
  Lock,
  ShieldCheck,
  Download,
  FileText,
  X,
  AlertCircle,
  Sparkles,
  FolderOpen,
  Square,
  CircleDot,
} from 'lucide-react';

export interface FamilyGalleryPhoto {
  id: string;
  title: string;
  category: 'Família' | 'Perfil' | 'Eventos' | 'Documentos';
  dataUrl: string;
  createdAt: string;
  isPrivate: boolean;
}

interface MeetingCameraMediaPanelProps {
  activeSection: 'camara' | 'galeria';
  onChangeSection: (section: 'camara' | 'galeria' | 'documentos') => void;
  onClose: () => void;
  currentParticipantName: string;
  currentAvatarUrl: string;
  onSaveProfilePhoto: (photoDataUrl: string) => void;
  onNotify: (message: string) => void;
  userId?: string;
}

const STORAGE_GALLERY_KEY = 'mozfacil_meeting_family_gallery_v1';
const STORAGE_GALLERY_AUTH_KEY = 'mozfacil_meeting_gallery_permission_v1';

export const MeetingCameraMediaPanel: React.FC<MeetingCameraMediaPanelProps> = ({
  activeSection,
  onChangeSection,
  onClose,
  currentParticipantName,
  currentAvatarUrl,
  onSaveProfilePhoto,
  onNotify,
  userId,
}) => {
  // Mode inside Camera tab: 'photo' (Fotografia de Perfil) or 'video' (Gravação de Conteúdo)
  const [cameraMode, setCameraMode] = useState<'photo' | 'video'>('photo');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isStreamActive, setIsStreamActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<
    'idle' | 'granted' | 'denied' | 'missing_hardware' | 'in_use' | 'unsupported'
  >('idle');

  // Captured photo preview state
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  // Quick video recording state
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);

  // Family gallery state
  const [hasGalleryAuthorization, setHasGalleryAuthorization] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_GALLERY_AUTH_KEY) === 'granted';
    } catch {
      return false;
    }
  });
  const [selectedGalleryCategory, setSelectedGalleryCategory] = useState<
    'Todas' | 'Família' | 'Perfil' | 'Eventos' | 'Documentos'
  >('Todas');
  const [galleryPhotos, setGalleryPhotos] = useState<FamilyGalleryPhoto[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_GALLERY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage read error
    }
    return [];
  });
  const [previewGalleryPhoto, setPreviewGalleryPhoto] = useState<FamilyGalleryPhoto | null>(null);
  const [uploadCategory, setUploadCategory] = useState<'Família' | 'Perfil' | 'Eventos'>('Família');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop error
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
    setIsStreamActive(false);
    setIsRecordingClip(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (recordedVideoUrl) {
        URL.revokeObjectURL(recordedVideoUrl);
      }
    };
  }, [stopCameraStream, recordedVideoUrl]);

  const startDedicatedCamera = useCallback(
    async (targetFacingMode: 'user' | 'environment' = facingMode, includeAudio = cameraMode === 'video') => {
      setCameraError(null);
      stopCameraStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setPermissionState('unsupported');
        setCameraError('O seu navegador não suporta acesso direto à câmara neste dispositivo.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: includeAudio,
        });
        mediaStreamRef.current = stream;
        setIsStreamActive(true);
        setPermissionState('granted');
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
          await videoPreviewRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        const errName = err?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setPermissionState('denied');
          setCameraError(
            'Permissão de câmara recusada. Autorize o acesso à câmara nas definições do navegador para continuar.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setPermissionState('missing_hardware');
          setCameraError('Nenhuma câmara foi encontrada neste dispositivo.');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setPermissionState('in_use');
          setCameraError(
            'A câmara já está a ser utilizada por outra aplicação. Feche a outra aplicação e tente novamente.'
          );
        } else {
          setCameraError('Não foi possível iniciar a câmara. Verifique as permissões do dispositivo.');
        }
      }
    },
    [facingMode, cameraMode, stopCameraStream]
  );

  const handleSwitchCamera = async () => {
    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (isStreamActive) {
      await startDedicatedCamera(nextFacing, cameraMode === 'video');
    }
  };

  const handleCapturePhoto = () => {
    if (!videoPreviewRef.current || !isStreamActive) return;
    const videoEl = videoPreviewRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth || 640;
    canvas.height = videoEl.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    setCapturedPhotoUrl(dataUrl);
    stopCameraStream();
  };

  const handleConfirmAndSaveProfilePhoto = () => {
    if (!capturedPhotoUrl) return;
    setIsSavingPhoto(true);
    try {
      onSaveProfilePhoto(capturedPhotoUrl);
      // Also store in authorized gallery under 'Perfil'
      const newPhoto: FamilyGalleryPhoto = {
        id: `photo_${Date.now()}`,
        title: `Foto de Perfil — ${currentParticipantName || 'Utilizador'}`,
        category: 'Perfil',
        dataUrl: capturedPhotoUrl,
        createdAt: new Date().toLocaleDateString('pt-MZ', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        isPrivate: true,
      };
      const updated = [newPhoto, ...galleryPhotos].slice(0, 24);
      setGalleryPhotos(updated);
      try {
        localStorage.setItem(STORAGE_GALLERY_KEY, JSON.stringify(updated));
      } catch {
        // ignore quota errors
      }
      onNotify('Fotografia de perfil guardada com sucesso.');
      setCapturedPhotoUrl(null);
    } finally {
      setIsSavingPhoto(false);
    }
  };

  const handleStartQuickRecording = async () => {
    setCameraError(null);
    if (recordedVideoUrl) {
      URL.revokeObjectURL(recordedVideoUrl);
      setRecordedVideoUrl(null);
    }

    if (!isStreamActive || !mediaStreamRef.current) {
      await startDedicatedCamera(facingMode, true);
    }
    const stream = mediaStreamRef.current;
    if (!stream) return;

    if (typeof MediaRecorder === 'undefined') {
      setCameraError('A gravação de vídeo não é suportada neste navegador.');
      return;
    }

    try {
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        setCameraError('A gravação foi interrompida inesperadamente.');
        setIsRecordingClip(false);
      };

      recorder.onstop = () => {
        if (timerIntervalRef.current) {
          window.clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        setIsRecordingClip(false);
        if (recordedChunksRef.current.length > 0) {
          const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          setRecordedVideoUrl(url);
        }
        stopCameraStream();
      };

      recorder.start(250);
      setIsRecordingClip(true);
      setRecordingSeconds(0);
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setCameraError('Não foi possível iniciar a gravação de vídeo neste dispositivo.');
    }
  };

  const handleStopQuickRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleSaveRecordedVideo = () => {
    if (!recordedVideoUrl) return;
    const a = document.createElement('a');
    a.href = recordedVideoUrl;
    a.download = `Video_MozFacil_${new Date().toISOString().slice(0, 10)}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify('Vídeo guardado no dispositivo.');
  };

  const handleGrantGalleryPermission = () => {
    setHasGalleryAuthorization(true);
    try {
      localStorage.setItem(STORAGE_GALLERY_AUTH_KEY, 'granted');
    } catch {
      // ignore
    }
    onNotify('Acesso autorizado à Galeria de Fotos.');
  };

  const handleGalleryFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Selecione apenas ficheiros de imagem válidos (JPG, PNG ou WEBP).');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('A fotografia excede o tamanho máximo permitido de 5 MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setUploadError('Falha ao carregar a fotografia. Tente novamente.');
    };
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setUploadError('Não foi possível processar a imagem selecionada.');
        return;
      }
      const newPhoto: FamilyGalleryPhoto = {
        id: `gal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: file.name.replace(/\.[^/.]+$/, '') || 'Fotografia da Galeria',
        category: uploadCategory,
        dataUrl: result,
        createdAt: new Date().toLocaleDateString('pt-MZ', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        isPrivate: true,
      };
      const updated = [newPhoto, ...galleryPhotos].slice(0, 24);
      setGalleryPhotos(updated);
      try {
        localStorage.setItem(STORAGE_GALLERY_KEY, JSON.stringify(updated));
      } catch {
        setUploadError('A fotografia foi carregada na sessão, mas o armazenamento local está cheio.');
      }
      onNotify('Fotografia adicionada à galeria.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDeleteGalleryPhoto = (photoId: string) => {
    const updated = galleryPhotos.filter((p) => p.id !== photoId);
    setGalleryPhotos(updated);
    if (previewGalleryPhoto?.id === photoId) {
      setPreviewGalleryPhoto(null);
    }
    try {
      localStorage.setItem(STORAGE_GALLERY_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    onNotify('Fotografia removida da galeria.');
  };

  const filteredPhotos =
    selectedGalleryCategory === 'Todas'
      ? galleryPhotos
      : galleryPhotos.filter((p) => p.category === selectedGalleryCategory);

  const formatClipDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="bg-[#111926] border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh] w-full max-w-lg mx-auto text-white">
      {/* Top Header with 3 Quick Section Pills: Câmara | Galeria | Documentos */}
      <div className="px-4 py-3 bg-[#182234] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-[#0b111a] p-1 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => onChangeSection('camara')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeSection === 'camara'
                ? 'bg-[#ea580c] text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Câmara</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onChangeSection('galeria');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              activeSection === 'galeria'
                ? 'bg-[#ea580c] text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Galeria</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onChangeSection('documentos');
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Documentos</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            stopCameraStream();
            onClose();
          }}
          className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
          title="Fechar painel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body Content */}
      <div className="p-4 overflow-y-auto space-y-4 flex-1">
        {activeSection === 'camara' ? (
          <>
            {/* Mode Selector: Fotografia de Perfil vs Gravação de Conteúdo */}
            <div className="grid grid-cols-2 gap-2 bg-[#0b111a] p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraMode('photo');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  cameraMode === 'photo'
                    ? 'bg-[#1e3a8a] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Fotografia de Perfil</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraMode('video');
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  cameraMode === 'video'
                    ? 'bg-[#1e3a8a] text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Gravação Rápida</span>
              </button>
            </div>

            {cameraError && (
              <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">{cameraError}</p>
                  {permissionState === 'denied' && (
                    <p className="text-[11px] text-red-300/90 mt-1">
                      Verifique o ícone de cadeado na barra de endereço do navegador para permitir o uso da câmara.
                    </p>
                  )}
                </div>
              </div>
            )}

            {cameraMode === 'photo' ? (
              <div className="space-y-3">
                {/* Current profile photo summary */}
                <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-xl p-3">
                  <div className="flex items-center gap-3">
                    {currentAvatarUrl ? (
                      <img
                        src={currentAvatarUrl}
                        alt={currentParticipantName}
                        className="w-11 h-11 rounded-full object-cover border-2 border-[#ea580c]"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#1e3a8a] border-2 border-[#ea580c] flex items-center justify-center font-bold text-sm">
                        {(currentParticipantName || 'U').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-bold text-white">Fotografia de Perfil</p>
                      <p className="text-[11px] text-slate-400">
                        Capture uma nova fotografia com a câmara frontal ou traseira
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-1 rounded-md bg-white/10 text-slate-300">
                    {facingMode === 'user' ? 'Frontal' : 'Traseira'}
                  </span>
                </div>

                {/* Live camera or captured photo preview */}
                <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#090d14] border border-white/15 flex items-center justify-center">
                  {capturedPhotoUrl ? (
                    <img
                      src={capturedPhotoUrl}
                      alt="Pré-visualização da fotografia"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <video
                        ref={videoPreviewRef}
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${
                          facingMode === 'user' ? 'scale-x-[-1]' : ''
                        } ${isStreamActive ? 'block' : 'hidden'}`}
                      />
                      {!isStreamActive && (
                        <div className="text-center p-6 space-y-3">
                          <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto text-[#ea580c]">
                            <Camera className="w-7 h-7" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-white">Câmara pronta para captura</p>
                            <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                              A câmara só é ativada quando tocar no botão abaixo.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => startDedicatedCamera(facingMode, false)}
                            className="px-4 py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#d9460f] text-white text-xs font-bold shadow-lg transition-colors inline-flex items-center gap-2"
                          >
                            <Camera className="w-4 h-4" />
                            <span>Ativar Câmara</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {isStreamActive && !capturedPhotoUrl && (
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-black/65 hover:bg-black/80 text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 backdrop-blur-md"
                      title="Alternar câmara frontal/traseira"
                    >
                      <SwitchCamera className="w-4 h-4 text-[#ea580c]" />
                      <span>Alternar Câmara</span>
                    </button>
                  )}
                </div>

                {/* Action buttons for photo capture / preview */}
                {capturedPhotoUrl ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCapturedPhotoUrl(null);
                        startDedicatedCamera(facingMode, false);
                      }}
                      className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Repetir Fotografia</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingPhoto}
                      onClick={handleConfirmAndSaveProfilePhoto}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>Guardar no Perfil</span>
                    </button>
                  </div>
                ) : (
                  isStreamActive && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleCapturePhoto}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-[#ea580c] hover:bg-[#d9460f] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-colors"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Capturar Fotografia</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold transition-colors"
                      >
                        Desligar
                      </button>
                    </div>
                  )
                )}
              </div>
            ) : (
              /* Quick Content Recording Mode */
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-white/5 border border-white/10 rounded-xl p-3">
                  <div>
                    <p className="text-xs font-bold text-white">Gravação Rápida de Conteúdo</p>
                    <p className="text-[11px] text-slate-400">
                      Grave um vídeo curto de apresentação ou registo pessoal
                    </p>
                  </div>
                  {isRecordingClip && (
                    <span className="px-2.5 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1.5 animate-pulse">
                      <CircleDot className="w-3.5 h-3.5 text-red-400" />
                      <span>{formatClipDuration(recordingSeconds)}</span>
                    </span>
                  )}
                </div>

                <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#090d14] border border-white/15 flex items-center justify-center">
                  {recordedVideoUrl ? (
                    <video
                      src={recordedVideoUrl}
                      controls
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <>
                      <video
                        ref={videoPreviewRef}
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${
                          facingMode === 'user' ? 'scale-x-[-1]' : ''
                        } ${isStreamActive ? 'block' : 'hidden'}`}
                      />
                      {!isStreamActive && (
                        <div className="text-center p-6 space-y-3">
                          <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto text-[#ea580c]">
                            <Video className="w-7 h-7" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-white">Gravação de Vídeo Curto</p>
                            <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                              Pré-visualize a câmara antes de iniciar a gravação.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => startDedicatedCamera(facingMode, true)}
                            className="px-4 py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#d9460f] text-white text-xs font-bold shadow-lg transition-colors inline-flex items-center gap-2"
                          >
                            <Video className="w-4 h-4" />
                            <span>Preparar Câmara</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {isStreamActive && !isRecordingClip && !recordedVideoUrl && (
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-black/65 hover:bg-black/80 text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 backdrop-blur-md"
                    >
                      <SwitchCamera className="w-4 h-4 text-[#ea580c]" />
                      <span>Alternar Câmara</span>
                    </button>
                  )}
                </div>

                {recordedVideoUrl ? (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(recordedVideoUrl);
                        setRecordedVideoUrl(null);
                        startDedicatedCamera(facingMode, true);
                      }}
                      className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Gravar Novo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(recordedVideoUrl);
                        setRecordedVideoUrl(null);
                      }}
                      className="py-2.5 px-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-200 border border-red-500/30 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Descartar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRecordedVideo}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Guardar</span>
                    </button>
                  </div>
                ) : (
                  isStreamActive && (
                    <div className="flex items-center gap-2.5">
                      {!isRecordingClip ? (
                        <button
                          type="button"
                          onClick={handleStartQuickRecording}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-colors"
                        >
                          <CircleDot className="w-4 h-4" />
                          <span>Iniciar Gravação</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStopQuickRecording}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition-colors"
                        >
                          <Square className="w-4 h-4" />
                          <span>Concluir Gravação ({formatClipDuration(recordingSeconds)})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={stopCameraStream}
                        className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold"
                      >
                        Cancelar
                      </button>
                    </div>
                  )
                )}
              </div>
            )}
          </>
        ) : (
          /* GALERIA SECTION (Family Photo Gallery & Authorized Media) */
          <div className="space-y-4">
            {!hasGalleryAuthorization ? (
              <div className="p-5 rounded-2xl bg-[#0b111a] border border-white/10 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
                  <Lock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Galeria de Fotos da Família e Perfil</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    As suas fotografias privadas permanecem protegidas e acessíveis apenas com a sua permissão explícita.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGrantGalleryPermission}
                  className="px-4 py-2.5 rounded-xl bg-[#ea580c] hover:bg-[#d9460f] text-white text-xs font-bold shadow-lg inline-flex items-center gap-2 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Autorizar Acesso à Galeria</span>
                </button>
              </div>
            ) : (
              <>
                {/* Upload & Privacy Bar */}
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-white">Galeria Privada Autorizada</p>
                      <p className="text-[10px] text-slate-400">
                        Visível apenas para a sua conta {userId ? 'autenticada' : 'atual'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as any)}
                      className="bg-[#0b111a] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#ea580c]"
                    >
                      <option value="Família">Álbum: Família</option>
                      <option value="Perfil">Álbum: Perfil</option>
                      <option value="Eventos">Álbum: Eventos</option>
                    </select>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleGalleryFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-[#ea580c] hover:bg-[#d9460f] text-white text-xs font-bold flex items-center gap-1.5 shadow transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Carregar Foto</span>
                    </button>
                  </div>
                </div>

                {uploadError && (
                  <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {/* Album Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(['Todas', 'Família', 'Perfil', 'Eventos'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedGalleryCategory(cat)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                        selectedGalleryCategory === cat
                          ? 'bg-[#1e3a8a] text-white border border-blue-400/30'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Selected Photo Preview Modal/Card */}
                {previewGalleryPhoto && (
                  <div className="p-3 rounded-xl bg-[#0b111a] border border-white/15 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-white">{previewGalleryPhoto.title}</p>
                        <p className="text-[10px] text-slate-400">
                          Álbum: {previewGalleryPhoto.category} • {previewGalleryPhoto.createdAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewGalleryPhoto(null)}
                        className="p-1 rounded-lg bg-white/10 text-slate-300 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <img
                      src={previewGalleryPhoto.dataUrl}
                      alt={previewGalleryPhoto.title}
                      className="w-full max-h-56 object-contain rounded-lg bg-black"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveProfilePhoto(previewGalleryPhoto.dataUrl);
                          onNotify('Fotografia aplicada ao perfil da reunião.');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Usar no Perfil</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGalleryPhoto(previewGalleryPhoto.id)}
                        className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-200 border border-red-500/30 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Gallery Grid */}
                {filteredPhotos.length === 0 ? (
                  <div className="py-8 px-4 rounded-xl bg-[#0b111a] border border-white/10 text-center space-y-2">
                    <FolderOpen className="w-8 h-8 text-slate-500 mx-auto" />
                    <p className="text-xs font-bold text-slate-300">
                      Nenhuma fotografia guardada neste álbum
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Utilize o botão «Carregar Foto» ou capture uma fotografia na secção «Câmara».
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2.5">
                    {filteredPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        onClick={() => setPreviewGalleryPhoto(photo)}
                        className="group relative aspect-square rounded-xl overflow-hidden bg-[#0b111a] border border-white/10 hover:border-[#ea580c] cursor-pointer transition-all"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-1.5">
                          <p className="text-[10px] font-bold text-white truncate">{photo.title}</p>
                          <p className="text-[9px] text-slate-300">{photo.category}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
