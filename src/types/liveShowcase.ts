import type React from 'react';

export type ShowcaseDomain = 'roupa' | 'servicos';

export type ShowcaseMediaKind =
  | 'piece'
  | 'gallery_photo'
  | 'gallery_video'
  | 'service_equipment'
  | 'service_video';

export interface ShowcaseMediaItem {
  id: string;
  domain: ShowcaseDomain;
  kind: ShowcaseMediaKind;
  title: string;
  url: string;
  photos?: string[];
  isLocalObjectUrl?: boolean;
  productId?: string;
  storeId?: string;
  priceLabel?: string;
  variants?: string[];
  categoryLabel?: string;
  description?: string;
}

export type LiveShowcaseSyncMessage =
  | {
      type: 'showcase_media_share';
      domain: ShowcaseDomain;
      item: ShowcaseMediaItem;
      photoIndex?: number;
      selectedVariant?: string;
    }
  | {
      type: 'showcase_photo_index';
      itemId: string;
      photoIndex: number;
    }
  | {
      type: 'showcase_variant_select';
      itemId: string;
      variant: string;
    }
  | {
      type: 'showcase_video_sync';
      itemId: string;
      action: 'play' | 'pause' | 'seek';
      currentTime: number;
    }
  | {
      type: 'showcase_media_close';
      domain: ShowcaseDomain;
    };

/**
 * Tipagem estrutural reservada para futuras expansões na área de Serviços
 * (exibição demonstrativa de máquinas/vídeos, gestão de contratos e quadro interno).
 */
export type ServiceContractCategory = 'trabalho' | 'projeto' | 'declaracao';

export interface ServiceDemonstrationAsset {
  id: string;
  title: string;
  mediaType: 'machine' | 'video' | 'photo';
  url: string;
  equipmentCode?: string;
  specsSummary?: string;
}

export interface DigitalSignatureStamp {
  signerName: string;
  signerId?: string;
  signedAtIso: string;
  signatureDataUrl?: string;
  verificationHash?: string;
}

export interface ServiceContractDraft {
  contractId: string;
  category: ServiceContractCategory;
  title: string;
  providerName: string;
  clientName: string;
  clauses: string[];
  signatures: DigitalSignatureStamp[];
  status: 'rascunho' | 'assinado' | 'emitido_pdf';
}

export interface ContractPdfGeneratorSpec {
  buildPdfPayload: (draft: ServiceContractDraft) => Blob | Promise<Blob>;
}

export interface InternalBoardWorkspaceSlot {
  slotId: string;
  mode: 'quadro' | 'reservado';
  isVisible: boolean;
  onActivate?: () => void;
}

export interface ServiceExpansionSlots {
  demonstrationAssets?: ServiceDemonstrationAsset[];
  contractPdfSpec?: ContractPdfGeneratorSpec;
  internalBoardSlot?: InternalBoardWorkspaceSlot;
  renderDemoStageSlot?: () => React.ReactNode;
  renderContractManagerSlot?: () => React.ReactNode;
  renderInternalBoardSlot?: () => React.ReactNode;
}
