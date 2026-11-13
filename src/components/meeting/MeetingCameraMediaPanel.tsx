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
  AlertCircle,
  FolderOpen,
  Square,
  CircleDot,
} from 'lucide-react';
import { HorizontalSlideDeck } from './HorizontalSlideDeck';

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
  onPrevTab?: () => void;
  onNextTab?: () => void;
  onReturnToFirstTab?: () => void;
  prevTabLabel?: string;
  nextTabLabel?: string;
}

const STORAGE_GALLERY_KEY = 'mozfacil_meeting_family_gallery_v1';
const STORAGE_GALLERY_AUTH_KEY = 'mozfacil_meeting_gallery_permission_v1';

export const MeetingCameraMediaPanel: React.FC<MeetingCameraMediaPanelProps> = ({
  activeSection,
  onChangeSection,
  onClose: _onClose,
  currentParticipantName,
  currentAvatarUrl,
  onSaveProfilePhoto,
  onNotify,
  userId,
  onPrevTab,
  onNextTab,
  onReturnToFirstTab,
  prevTabLabel,
  nextTabLabel,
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
          setCameraError('Permita o acesso à câmara.');
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setPermissionState('missing_hardware');
          setCameraError('Não foi encontrada uma câmara disponível.');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setPermissionState('in_use');
          setCameraError('A câmara está a ser utilizada por outra aplicação.');
        } else {
          setCameraError('Não foi encontrada uma câmara disponível.');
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
        setUploadError('Não foi possível guardar a fotografia neste dispositivo. Escolha uma imagem mais pequena.');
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
    <div className="w-full overflow-hidden text-white">
      {activeSection === 'camara' ? (
        <HorizontalSlideDeck
          deckKey="camara"
          onPrevTab={onPrevTab}
          onNextTab={onNextTab}
          onReturnToFirstTab={onReturnToFirstTab}
          prevTabLabel={prevTabLabel}
          nextTabLabel={nextTabLabel}
        >
          {/* CARTÃO ÚNICO DE CÂMARA: Visor 4:3 + Modo (Foto de Perfil ou Gravação Rápida) */}
          <div className="snap-start shrink-0 w-full h-[178px] rounded-xl bg-[#111927] border border-white/10 p-2.5 flex items-center gap-3 overflow-hidden">
            {/* Visor 4:3 Proporcional */}
            <div className="relative h-full aspect-[4/3] shrink-0 rounded-lg overflow-hidden bg-[#06090f] border border-white/15 flex items-center justify-center">
              {cameraMode === 'photo' && capturedPhotoUrl ? (
                <img
                  src={capturedPhotoUrl}
                  alt="Pré-visualização da fotografia"
                  className="w-full h-full object-cover"
                />
              ) : cameraMode === 'video' && recordedVideoUrl ? (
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
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${
                      facingMode === 'user' ? 'scale-x-[-1]' : ''
                    } ${isStreamActive ? 'block' : 'hidden'}`}
                  />
                  {!isStreamActive && (
                    <div className="text-center p-2 flex flex-col items-center gap-1.5">
                      {currentAvatarUrl ? (
                        <img
                          src={currentAvatarUrl}
                          alt={currentParticipantName}
                          className="w-10 h-10 rounded-full object-cover border border-[#EA580C]"
                        />
                      ) : (
                        <Camera className="w-6 h-6 text-[#ea580c] opacity-85" />
                      )}
                      <span className="text-[10px] font-semibold text-slate-300">
                        {facingMode === 'user' ? 'Frontal' : 'Traseira'}
                      </span>
                    </div>
                  )}
                </>
              )}

              {isStreamActive && !capturedPhotoUrl && !recordedVideoUrl && !isRecordingClip && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-white border border-white/15 cursor-pointer"
                  title="Alternar câmara frontal/traseira"
                >
                  <SwitchCamera className="w-3.5 h-3.5 text-[#ea580c]" />
                </button>
              )}

              {isRecordingClip && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-red-600/85 text-white text-[9px] font-bold flex items-center gap-1 animate-pulse">
                  <CircleDot className="w-2.5 h-2.5" />
                  <span>{formatClipDuration(recordingSeconds)}</span>
                </span>
              )}
            </div>

            {/* Controlos à Direita (Sem Repetições) */}
            <div className="flex-1 h-full flex flex-col justify-between min-w-0 py-0.5">
              {/* Alternador limpo: Fotografia de Perfil | Gravação Rápida */}
              <div className="grid grid-cols-2 gap-1 bg-[#0B1220] p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setCameraMode('photo');
                  }}
                  className={`py-1.5 px-1.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    cameraMode === 'photo'
                      ? 'bg-[#ea580c] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Camera className="w-3 h-3 shrink-0" />
                  <span className="truncate">Fotografia de Perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setCameraMode('video');
                  }}
                  className={`py-1.5 px-1.5 rounded-md text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    cameraMode === 'video'
                      ? 'bg-[#1e3a8a] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Video className="w-3 h-3 shrink-0" />
                  <span className="truncate">Gravação Rápida</span>
                </button>
              </div>

              {cameraError ? (
                <div className="px-2 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center gap-1.5 text-[10px] text-red-200">
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span className="line-clamp-2">{cameraError}</span>
                </div>
              ) : (
                <p className="text-[10px] text-slate-400 line-clamp-2">
                  {cameraMode === 'photo'
                    ? 'Capte a sua fotografia de perfil diretamente no visor 4:3.'
                    : 'Registe um clipe de vídeo rápido sem sair da sala.'}
                </p>
              )}

              {cameraMode === 'photo' ? (
                capturedPhotoUrl ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={isSavingPhoto}
                      onClick={handleConfirmAndSaveProfilePhoto}
                      className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Guardar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCapturedPhotoUrl(null);
                        startDedicatedCamera(facingMode, false);
                      }}
                      className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Repetir</span>
                    </button>
                  </div>
                ) : isStreamActive ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="py-1.5 px-2 rounded-lg bg-[#ea580c] hover:bg-[#d9460f] text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Captar</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-300 text-[10px] font-bold cursor-pointer"
                    >
                      Desligar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startDedicatedCamera(facingMode, false)}
                    className="w-full py-2 px-2.5 rounded-lg bg-[#ea580c] hover:bg-[#d9460f] text-white text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Ligar Visor</span>
                  </button>
                )
              ) : recordedVideoUrl ? (
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={handleSaveRecordedVideo}
                    className="col-span-1 py-1.5 px-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Guardar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(recordedVideoUrl);
                      setRecordedVideoUrl(null);
                      startDedicatedCamera(facingMode, true);
                    }}
                    className="py-1.5 px-1.5 rounded-lg bg-white/10 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Novo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(recordedVideoUrl);
                      setRecordedVideoUrl(null);
                    }}
                    className="py-1.5 px-1.5 rounded-lg bg-red-600/20 text-red-200 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Apagar</span>
                  </button>
                </div>
              ) : isStreamActive ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {!isRecordingClip ? (
                    <button
                      type="button"
                      onClick={handleStartQuickRecording}
                      className="py-1.5 px-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CircleDot className="w-3.5 h-3.5" />
                      <span>Iniciar</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopQuickRecording}
                      className="py-1.5 px-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Parar ({formatClipDuration(recordingSeconds)})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="py-1.5 px-2 rounded-lg bg-white/10 text-slate-300 text-[10px] font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startDedicatedCamera(facingMode, true)}
                  className="w-full py-2 px-2.5 rounded-lg bg-[#1e3a8a] hover:bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Ligar Visor</span>
                </button>
              )}
            </div>
          </div>
        </HorizontalSlideDeck>
      ) : (
        /* GALERIA SECTION: Horizontal Slide Carousel (Galeria de Fotos da Família) */
        <HorizontalSlideDeck
          deckKey="galeria"
          onPrevTab={onPrevTab}
          onNextTab={onNextTab}
          onReturnToFirstTab={onReturnToFirstTab}
          prevTabLabel={prevTabLabel}
          nextTabLabel={nextTabLabel}
        >
          {!hasGalleryAuthorization ? (
            <div className="snap-start shrink-0 w-[86vw] sm:w-[340px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">Galeria de Fotos da Família e Perfil</h4>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    As suas fotografias privadas permanecem protegidas e acessíveis apenas com a sua permissão explícita.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleGrantGalleryPermission}
                className="w-full py-2 px-3 rounded-xl bg-[#ea580c] hover:bg-[#d9460f] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Autorizar Acesso à Galeria</span>
              </button>
            </div>
          ) : (
            <>
              {/* SLIDE 1: Controlo de Álbuns & Carregar Foto */}
              <div className="snap-start shrink-0 w-[80vw] sm:w-[275px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">Galeria de Fotos da Família</p>
                      <p className="text-[10px] text-slate-400 truncate tabular-nums">
                        {filteredPhotos.length} foto(s) · {userId ? 'Conta autenticada' : 'Sessão atual'}
                      </p>
                    </div>
                  </div>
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
                    className="px-2.5 py-1.5 rounded-lg bg-[#ea580c] hover:bg-[#d9460f] text-white text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Carregar Foto</span>
                  </button>
                </div>

                {/* Album Filter Controls */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Filtrar Álbum</span>
                    <select
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as any)}
                      className="bg-[#0B1220] border border-white/15 rounded px-1.5 py-0.5 text-[10px] text-white focus:outline-none"
                    >
                      <option value="Família">Destino: Família</option>
                      <option value="Perfil">Destino: Perfil</option>
                      <option value="Eventos">Destino: Eventos</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-4 gap-1 bg-[#0B1220] p-1 rounded-lg">
                    {(['Todas', 'Família', 'Perfil', 'Eventos'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedGalleryCategory(cat)}
                        className={`py-1 px-1.5 rounded-md text-[10px] font-bold truncate transition-colors cursor-pointer ${
                          selectedGalleryCategory === cat
                            ? 'bg-[#1e3a8a] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {uploadError ? (
                  <p className="text-[10px] text-red-300 truncate">{uploadError}</p>
                ) : (
                  <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[10px] text-slate-400">
                    <span className="tabular-nums">{galleryPhotos.length} total</span>
                    <span>Privado na conta</span>
                  </div>
                )}
              </div>

              {/* SLIDES 2..N: Each Photo Card in the Horizontal Carousel */}
              {filteredPhotos.length === 0 ? (
                <div className="snap-start shrink-0 w-[78vw] sm:w-[250px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-3 flex flex-col items-center justify-center text-center gap-1.5">
                  <FolderOpen className="w-6 h-6 text-slate-500" />
                  <p className="text-xs font-bold text-slate-300">
                    Nenhuma fotografia neste álbum
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Toque em «Carregar Foto» ou use a aba «Câmara».
                  </p>
                </div>
              ) : (
                filteredPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="snap-start shrink-0 w-[74vw] sm:w-[225px] h-[178px] rounded-xl bg-[#111927] border border-white/10 p-2 flex flex-col justify-between overflow-hidden"
                  >
                    <div className="relative h-[106px] w-full rounded-lg overflow-hidden bg-black">
                      <img
                        src={photo.dataUrl}
                        alt={photo.title}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteGalleryPhoto(photo.id)}
                        className="absolute top-1.5 right-1.5 p-1 rounded bg-black/70 hover:bg-red-600/80 text-red-200 transition-colors cursor-pointer"
                        title="Eliminar fotografia"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-1">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-white truncate">{photo.title}</p>
                        <p className="text-[9px] text-slate-400 truncate">
                          {photo.category} · {photo.createdAt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveProfilePhoto(photo.dataUrl);
                          onNotify('Fotografia aplicada ao perfil da reunião.');
                        }}
                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Usar no Perfil</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}
        </HorizontalSlideDeck>
      )}
    </div>
  );
};
