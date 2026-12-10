export type MozfacilModuleId =
  | 'professionals_services'
  | 'companies_institutions'
  | 'shopping_opportunities'
  | 'real_estate_accommodation'
  | 'transport_vehicles'
  | 'cargo_transport'
  | 'entertainment_relationships'
  | 'lost_and_found'
  | 'mourning_funeral'
  | 'faith_traditional_medicine'
  | 'tourism_travel'
  | 's2s_relationships'
  | 'turma_dos_vencedores'
  | 'imoveis_residencias'
  | 'viagens_mocambique'
  | 'cargo_transport';

export interface MozfacilModuleDefinition {
  id: MozfacilModuleId;
  number: number;
  title: string;
  titleLines: readonly string[];
  description: string;
  descriptionLines: readonly string[];
  routePath: string;
  imagePath: string;
  isAvailable: boolean;
}

/**
 * Single source of truth for all 12 original MozFácil platform modules.
 * Preserves exact numbering (1-12), Portuguese titles, descriptions, illustrations, and explicit route paths.
 */
export const MOZFACIL_MODULES: readonly MozfacilModuleDefinition[] = [
  {
    id: 'professionals_services',
    number: 1,
    title: 'Profissionais e Serviços',
    titleLines: ['Profissionais', 'e Serviços'],
    description: 'Profissionais independentes e vendedores ambulantes.',
    descriptionLines: ['Profissionais independentes', 'e vendedores ambulantes.'],
    routePath: '/profissionais',
    imagePath: '/assets/modules/mod_1.png',
    isAvailable: true,
  },
  {
    id: 'companies_institutions',
    number: 2,
    title: 'Empresas e Instituições',
    titleLines: ['Empresas', 'e Instituições'],
    description: 'Empresas privadas, instituições públicas e estatais, ONGs e agências.',
    descriptionLines: [
      'Empresas privadas, instituições',
      'públicas e estatais, ONGs e agências.',
    ],
    routePath: '/empresas',
    imagePath: '/assets/modules/mod_2.png',
    isAvailable: true,
  },
  {
    id: 'shopping_opportunities',
    number: 3,
    title: 'Compras e Oportunidades',
    titleLines: ['Compras e', 'Oportunidades'],
    description: 'Venda de produtos e Desconto do Dia.',
    descriptionLines: ['Venda de produtos e', 'Desconto do Dia.'],
    routePath: '/compras',
    imagePath: '/assets/modules/mod_3.png',
    isAvailable: false,
  },
  {
    id: 'real_estate_accommodation',
    number: 4,
    title: 'Imóveis e Alojamento',
    titleLines: ['Imóveis e', 'Alojamento'],
    description: 'Venda e aluguer de imóveis, hotéis, pensões e lodges.',
    descriptionLines: ['Venda e aluguer de imóveis,', 'hotéis, pensões e lodges.'],
    routePath: '/imoveis',
    imagePath: '/assets/modules/mod_4.png',
    isAvailable: false,
  },
  {
    id: 'transport_vehicles',
    number: 5,
    title: 'Transporte e Aluguer de Viaturas',
    titleLines: ['Transporte e', 'Aluguer de Viaturas'],
    description: 'Rent-a-car, transporte de mercadorias e transporte de passageiros.',
    descriptionLines: [
      'Rent-a-car, transporte de mercadorias',
      'e transporte de passageiros.',
    ],
    routePath: '/transporte',
    imagePath: '/assets/modules/mod_5.png',
    isAvailable: false,
  },
  {
    id: 'entertainment_relationships',
    number: 6,
    title: 'Entretenimento e Relacionamentos',
    titleLines: ['Entretenimento', 'e Relacionamentos'],
    description: 'Entretenimento e Smile to Smile S2S (atrações, namoros e casamentos).',
    descriptionLines: [
      'Entretenimento e Smile to Smile S2S',
      '(atrações, namoros e casamentos).',
    ],
    routePath: '/entretenimento',
    imagePath: '/assets/modules/mod_6.png',
    isAvailable: false,
  },
  {
    id: 'lost_and_found',
    number: 7,
    title: 'Perdidos e Achados',
    titleLines: ['Perdidos e', 'Achados'],
    description: 'Objectos ou bens perdidos e encontrados.',
    descriptionLines: ['Objectos ou bens perdidos', 'e encontrados.'],
    routePath: '/perdidos-achados',
    imagePath: '/assets/modules/mod_7.png',
    isAvailable: false,
  },
  {
    id: 'mourning_funeral',
    number: 8,
    title: 'Luto e Apoio Funerário',
    titleLines: ['Luto e Apoio', 'Funerário'],
    description: 'Serviços e apoio relacionados com o luto.',
    descriptionLines: ['Serviços e apoio relacionados', 'com o luto.'],
    routePath: '/luto-apoio',
    imagePath: '/assets/modules/mod_8.png',
    isAvailable: false,
  },
  {
    id: 'faith_traditional_medicine',
    number: 9,
    title: 'Fé e Medicina Tradicional',
    titleLines: ['Fé e Medicina', 'Tradicional'],
    description: 'Comunidades religiosas e praticantes de medicina tradicional.',
    descriptionLines: [
      'Comunidades religiosas e praticantes',
      'de medicina tradicional.',
    ],
    routePath: '/fe-medicina',
    imagePath: '/assets/modules/mod_9.png',
    isAvailable: false,
  },
  {
    id: 'tourism_travel',
    number: 10,
    title: 'Turismo e Viagens',
    titleLines: ['Turismo e Viagens'],
    description: 'Turismo, destinos, guias, praias e actividades afins.',
    descriptionLines: ['Turismo, destinos, guias, praias', 'e actividades afins.'],
    routePath: '/turismo',
    imagePath: '/assets/modules/mod_10.png',
    isAvailable: false,
  },
  {
    id: 's2s_relationships',
    number: 11,
    title: 'Smile to Smile S2S Relacionamentos',
    titleLines: ['Smile to Smile S2S', 'Relacionamentos'],
    description: 'Amizades, namoro e relacionamentos.',
    descriptionLines: ['Amizades, namoro e', 'relacionamentos.'],
    routePath: '/s2s-relacionamentos',
    imagePath: '/assets/modules/mod_11.png',
    isAvailable: false,
  },
  {
    id: 'turma_dos_vencedores',
    number: 12,
    title: 'Turma dos Vencedores',
    titleLines: ['Turma dos', 'Vencedores'],
    description: 'Preparação para exames universitários e carta de condução.',
    descriptionLines: [
      'Preparação para exames',
      'universitários e carta de',
      'condução.',
    ],
    routePath: '/turma-vencedores',
    imagePath: '/assets/modules/mod_12.png',
    isAvailable: false,
  },
] as const;

const IMOVEIS_RESIDENCIAS_DEFINITION: MozfacilModuleDefinition = {
  id: 'imoveis_residencias',
  number: 8,
  title: 'Residências e Terrenos',
  titleLines: ['Residências e', 'Terrenos'],
  description: 'Aluguer, compra e venda de casas e terrenos, tudo na palma da mão.',
  descriptionLines: ['Aluguer, compra e venda de casas', 'e terrenos, tudo na palma da mão.'],
  routePath: '/residencias-terrenos',
  imagePath: '/assets/aistudio/explore_mod8_imoveis.jpg',
  isAvailable: true,
};

const VIAGENS_MOCAMBIQUE_DEFINITION: MozfacilModuleDefinition = {
  id: 'viagens_mocambique',
  number: 9,
  title: 'Viagens Moçambique',
  titleLines: ['Viagens', 'Moçambique'],
  description:
    'Reserve o seu lugar em transportes interprovinciais, com segurança, rapidez e comodidade.',
  descriptionLines: [
    'Reserve o seu lugar em transportes interprovinciais,',
    'com segurança, rapidez e comodidade.',
  ],
  routePath: '/viagens-mocambique',
  imagePath: '/assets/aistudio/explore_mod9_viagens.jpg',
  isAvailable: true,
};

const CARGO_TRANSPORT_DEFINITION: MozfacilModuleDefinition = {
  id: 'cargo_transport',
  number: 13,
  title: 'Transporte de Mercadorias',
  titleLines: ['Transporte de', 'Mercadorias'],
  description:
    'Solicite, compare propostas e contrate o transporte da sua mercadoria, com segurança e confiança.',
  descriptionLines: [
    'Solicite, compare propostas e',
    'contrate o transporte da sua',
    'mercadoria, com segurança.',
  ],
  routePath: '/transporte-mercadorias',
  imagePath: 'https://res.cloudinary.com/dy88lqolq/image/upload/v1796892124/Gemini_Generated_Image_fz1u66fz1u66fz1u_y7suxh.jpg',
  isAvailable: false,
};

export function getModuleById(
  id: MozfacilModuleId | string | null | undefined
): MozfacilModuleDefinition | undefined {
  if (!id) return undefined;
  if (id === 'imoveis_residencias') return IMOVEIS_RESIDENCIAS_DEFINITION;
  if (id === 'viagens_mocambique') return VIAGENS_MOCAMBIQUE_DEFINITION;
  if (id === 'cargo_transport') return CARGO_TRANSPORT_DEFINITION;
  return MOZFACIL_MODULES.find((m) => m.id === id);
}

export function getModuleByRoutePath(pathname: string): MozfacilModuleDefinition | undefined {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/residencias-terrenos') return IMOVEIS_RESIDENCIAS_DEFINITION;
  if (clean === '/viagens-mocambique' || clean === '/viagens') {
    return VIAGENS_MOCAMBIQUE_DEFINITION;
  }
  if (clean === '/transporte-mercadorias') {
    return CARGO_TRANSPORT_DEFINITION;
  }
  return MOZFACIL_MODULES.find((m) => m.routePath === clean);
}

/**
 * Os 7 módulos ativos visíveis no aplicativo (Prontos para Produção):
 * 1. Profissionais e Serviços (professionals_services)
 * 2. Empresas e Instituições (companies_institutions)
 * 3. MOZ MODA (shopping_opportunities)
 * 4. Onde Dormir (real_estate_accommodation)
 * 5. Heart Link (s2s_relationships)
 * 6. Txopela & Moto Táxi (tourism_travel)
 * 7. Rent-a-Car (transport_vehicles)
 */
export const ACTIVE_PRODUCTION_MODULE_IDS: readonly MozfacilModuleId[] = [
  'professionals_services',
  'companies_institutions',
  'shopping_opportunities',
  'real_estate_accommodation',
  's2s_relationships',
  'tourism_travel',
  'transport_vehicles',
  'imoveis_residencias',
  'viagens_mocambique',
  'cargo_transport',
] as const;

export function isProductionModuleActive(
  id: MozfacilModuleId | string | null | undefined
): boolean {
  if (!id) return false;
  return (ACTIVE_PRODUCTION_MODULE_IDS as readonly string[]).includes(id);
}

/**
 * Ordem oficial do carrossel Explore (Os 9 Módulos Ativos),
 * iniciando sempre no Módulo 1 (Profissionais e Serviços).
 */
export const EXPLORE_CAROUSEL_MODULE_IDS: readonly MozfacilModuleId[] = [
  'professionals_services',     // Módulo 1 — Profissionais e Serviços
  'companies_institutions',     // Módulo 2 — Empresas e Instituições
  'shopping_opportunities',     // Módulo 3 — MOZ MODA
  'real_estate_accommodation',  // Módulo 4 — Onde Dormir
  's2s_relationships',          // Módulo 5 — Heart Link (Relacionamentos)
  'tourism_travel',             // Módulo 6 — Txopela & Moto Táxi
  'transport_vehicles',         // Módulo 7 — Rent-a-Car
  'imoveis_residencias',        // Módulo 8 — Residências e Terrenos (Imóveis)
  'viagens_mocambique',         // Módulo 9 — Viagens Moçambique
  'cargo_transport',            // Módulo 10 — Transporte de Mercadorias
] as const;

export function getExploreCarouselModules(): MozfacilModuleDefinition[] {
  return EXPLORE_CAROUSEL_MODULE_IDS.map((id, idx) => {
    if (id === 'imoveis_residencias') {
      return {
        ...IMOVEIS_RESIDENCIAS_DEFINITION,
        number: idx + 1,
        isAvailable: true,
      };
    }
    if (id === 'viagens_mocambique') {
      return {
        ...VIAGENS_MOCAMBIQUE_DEFINITION,
        number: idx + 1,
        isAvailable: true,
      };
    }
    if (id === 'cargo_transport') {
      return {
        ...CARGO_TRANSPORT_DEFINITION,
        number: idx + 1,
        isAvailable: true,
      };
    }
    const base = MOZFACIL_MODULES.find((m) => m.id === id) || MOZFACIL_MODULES[0];
    if (base.id === 'shopping_opportunities') {
      return {
        ...base,
        number: idx + 1,
        title: 'MOZ MODA',
        titleLines: ['MOZ MODA'],
        description:
          'Roupas, calçados, estilistas, modistas, alfaiates e clientes, todos na palma da mão.',
        imagePath: '/assets/aistudio/explore_mod7_moz_moda.jpg',
        isAvailable: true,
      };
    }
    if (base.id === 'real_estate_accommodation') {
      return {
        ...base,
        number: idx + 1,
        title: 'Onde Dormir',
        titleLines: ['Onde Dormir'],
        description: 'Hotéis, pensões, guest houses e clientes, todos na palma da mão.',
        descriptionLines: ['Hotéis, pensões, guest houses e', 'clientes, todos na palma da mão.'],
        isAvailable: true,
      };
    }
    if (base.id === 's2s_relationships') {
      return {
        ...base,
        number: idx + 1,
        title: 'Heart Link',
        titleLines: ['Heart Link'],
        isAvailable: true,
      };
    }
    if (base.id === 'tourism_travel') {
      return {
        ...base,
        number: idx + 1,
        title: 'Txopela & Moto Táxi',
        titleLines: ['Txopela & Moto Táxi'],
        description:
          'Txopela, moto táxi e clientes, todos na palma da mão.',
        imagePath: '/assets/aistudio/explore_mod6_txopela.jpg',
        isAvailable: true,
      };
    }
    if (base.id === 'transport_vehicles') {
      return {
        ...base,
        number: idx + 1,
        title: 'Rent-a-Car',
        titleLines: ['Rent-a-Car'],
        isAvailable: true,
      };
    }
    return {
      ...base,
      number: idx + 1,
      isAvailable: true,
    };
  });
}

/**
 * Mapa central no código para os links URL externos dos módulos desenvolvidos noutros projetos.
 * Sempre que novos URLs forem fornecidos para os módulos 3 a 12, ficam registados aqui e
 * também podem ser configurados ou atualizados diretamente no Painel Administrativo.
 */
export const DEFAULT_MODULE_EXTERNAL_URLS: Partial<Record<MozfacilModuleId, string>> = {
  shopping_opportunities: '',
  entertainment_relationships: '',
  lost_and_found: '',
  mourning_funeral: '',
  faith_traditional_medicine: '',
  tourism_travel: '',
  turma_dos_vencedores: '',
};

export function normalizeExternalModuleUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveModuleExternalUrl(
  moduleId: MozfacilModuleId,
  customUrls?: Partial<Record<MozfacilModuleId, string>> | null
): string | null {
  const fromCustom = normalizeExternalModuleUrl(customUrls?.[moduleId]);
  if (fromCustom) return fromCustom;
  return normalizeExternalModuleUrl(DEFAULT_MODULE_EXTERNAL_URLS[moduleId]);
}

