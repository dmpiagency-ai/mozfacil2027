export interface DistrictLocationData {
  name: string;
  localities: string[];
  neighborhoods: string[];
}

export interface ProvinceLocationData {
  name: string;
  districts: DistrictLocationData[];
}

export type MozambiqueRegion = 'Sul' | 'Centro' | 'Norte';

export interface ProvinceMapMetadata {
  name: string;
  shortLabel: string;
  capital: string;
  region: MozambiqueRegion;
  center: { lat: number; lng: number };
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  /** Ordered [lat, lng] boundary vertices for accurate provincial map rendering */
  polygonGeo: Array<[number, number]>;
}

/**
 * Ordem geográfica nacional oficial: Sul (Capital primeiro) -> Centro -> Norte
 * Cada província apresenta primeiro a sua capital/cidade principal e depois os restantes
 * distritos em ordem alfabética (pt-MZ), com localidades e bairros reais.
 */
export const MOZAMBIQUE_LOCATIONS: ProvinceLocationData[] = [
  {
    name: 'Maputo Cidade',
    districts: [
      {
        name: 'KaMpfumo',
        localities: ['Maputo', 'Zona Urbana Central'],
        neighborhoods: [
          'Alto Maé A',
          'Alto Maé B',
          'Baixa',
          'Central A',
          'Central B',
          'Central C',
          'Coop',
          'Malhangalene A',
          'Malhangalene B',
          'Polana Cimento A',
          'Polana Cimento B',
          'Sommerschield',
        ],
      },
      {
        name: 'Nlhamankulu',
        localities: ['Maputo', 'Suburbana Próxima'],
        neighborhoods: [
          'Aeroporto A',
          'Aeroporto B',
          'Chamanculo A',
          'Chamanculo B',
          'Chamanculo C',
          'Chamanculo D',
          'Malanga',
          'Minkadjuine',
          'Munhuana',
          'Unidade 7',
          'Xipamanine',
        ],
      },
      {
        name: 'KaMaxakeni',
        localities: ['Maputo', 'Maxaquene'],
        neighborhoods: [
          'Mafalala',
          'Maxaquene A',
          'Maxaquene B',
          'Maxaquene C',
          'Maxaquene D',
          'Polana Caniço A',
          'Polana Caniço B',
          'Urbanização',
        ],
      },
      {
        name: 'KaMavota',
        localities: ['Maputo', 'Mavota'],
        neighborhoods: [
          '3 de Fevereiro',
          'Albazine',
          'Costa do Sol',
          'Ferroviário',
          'FPLM',
          'Hulene A',
          'Hulene B',
          'Laulane',
          'Mahotas',
          'Mavalane A',
          'Mavalane B',
        ],
      },
      {
        name: 'KaMubukwana',
        localities: ['Maputo', 'Mubukwana'],
        neighborhoods: [
          '25 de Junho A',
          '25 de Junho B',
          'Bagamoyo',
          'George Dimitrov (Benfica)',
          'Inhagóia A',
          'Inhagóia B',
          'Jardim',
          'Luís Cabral',
          'Magoanine A',
          'Magoanine B',
          'Magoanine C',
          'Zimpeto',
        ],
      },
      {
        name: 'KaTembe',
        localities: ['Catembe', 'Maputo'],
        neighborhoods: ['Chali', 'Chamissava', 'Guachene', 'Incassane', 'Inguide'],
      },
      {
        name: 'KaNyaka',
        localities: ['Ilha da Inhaca'],
        neighborhoods: ['Inhaca Sede', 'Nhaquene', 'Ribjene'],
      },
    ],
  },
  {
    name: 'Maputo Província',
    districts: [
      {
        name: 'Matola',
        localities: ['Matola Sede', 'Machava', 'Infulene'],
        neighborhoods: [
          'Acordos de Lusaka',
          'Bagamoyo',
          'Boquisso',
          'Bunhiça',
          'Fomento',
          'Infulene',
          'Intaka',
          'Khongolote',
          'Liberdade',
          'Machava Sede',
          'Malhampsene',
          'Matola Gare',
          'Matola Sede',
          'Muhalaze',
          'Mussumbuluco',
          'Ndlavela',
          'Nkobe',
          'Patrice Lumumba',
          'Singathela',
          'T3',
          'Tsalala',
          'Zona Verde',
        ],
      },
      {
        name: 'Boane',
        localities: ['Boane Sede', 'Matola-Rio'],
        neighborhoods: [
          'Belo Horizonte',
          'Campoane',
          'Chinonanquila',
          'Djuba',
          'Massaca',
          'Mulotana',
          'Vila de Boane',
        ],
      },
      {
        name: 'Magude',
        localities: ['Magude Sede', 'Mapulanguene', 'Motaze'],
        neighborhoods: ['Mapulanguene Centro', 'Motaze Sede', 'Vila de Magude'],
      },
      {
        name: 'Manhiça',
        localities: ['Manhiça Sede', 'Maluana', 'Xinavane'],
        neighborhoods: [
          'Maluana Centro',
          'Maragra',
          'Palmeira',
          'Vila da Manhiça',
          'Xinavane Sede',
        ],
      },
      {
        name: 'Marracuene',
        localities: ['Marracuene Sede', 'Macaneta', 'Machubo'],
        neighborhoods: [
          'Agostinho Neto',
          'Guava',
          'Kumbeza',
          'Macaneta',
          'Mateque',
          'Muntanhana',
          'Ricatla',
          'Vila de Marracuene',
          'Zintava',
        ],
      },
      {
        name: 'Matutuíne',
        localities: ['Bela Vista', 'Ponta do Ouro', 'Ponta Mamoli', 'Zitundo'],
        neighborhoods: [
          'Bela Vista Sede',
          'Machangulo',
          'Ponta do Ouro',
          'Ponta Malongane',
          'Ponta Mamoli',
          'Reserva Especial de Maputo',
          'Zitundo',
        ],
      },
      {
        name: 'Moamba',
        localities: ['Moamba Sede', 'Pessene', 'Ressano Garcia', 'Sábiè'],
        neighborhoods: [
          'Pessene Centro',
          'Ressano Garcia Fronteira',
          'Sábiè Sede',
          'Vila da Moamba',
        ],
      },
      {
        name: 'Namaacha',
        localities: ['Namaacha Sede', 'Changalane'],
        neighborhoods: ['Changalane', 'Goba', 'Impaputo', 'Vila da Namaacha'],
      },
    ],
  },
  {
    name: 'Gaza',
    districts: [
      {
        name: 'Xai-Xai',
        localities: ['Xai-Xai Sede', 'Praia de Xai-Xai'],
        neighborhoods: [
          'Cidade Alta',
          'Cidade Baixa',
          'Inhamissa',
          'Marien Ngouabi',
          'Patrice Lumumba',
          'Praia de Xai-Xai',
        ],
      },
      {
        name: 'Bilene',
        localities: ['Macia', 'Praia do Bilene'],
        neighborhoods: ['Praia do Bilene Sede', 'São Martinho', 'Vila da Macia'],
      },
      {
        name: 'Chibuto',
        localities: ['Chibuto Sede', 'Malehice'],
        neighborhoods: ['25 de Junho', 'Cimento', 'Samora Machel'],
      },
      {
        name: 'Chicualacuala',
        localities: ['Eduardo Mondlane (Chicualacuala)'],
        neighborhoods: ['Eduardo Mondlane Sede', 'Pafúri'],
      },
      {
        name: 'Chigubo',
        localities: ['Dindiza'],
        neighborhoods: ['Dindiza Sede'],
      },
      {
        name: 'Chókwè',
        localities: ['Chókwè Sede', 'Lionde'],
        neighborhoods: ['1º Bairro', '2º Bairro', '3º Bairro', '4º Bairro', 'Lionde Centro'],
      },
      {
        name: 'Chongoene',
        localities: ['Chongoene Sede', 'Nhacutse'],
        neighborhoods: ['Chongoene Sede', 'Praia de Chongoene'],
      },
      {
        name: 'Guijá',
        localities: ['Caniçado'],
        neighborhoods: ['Vila de Caniçado'],
      },
      {
        name: 'Limpopo',
        localities: ['Nwachicoluane', 'Chicumbane'],
        neighborhoods: ['Chicumbane', 'Nwachicoluane'],
      },
      {
        name: 'Mabalane',
        localities: ['Mabalane Sede'],
        neighborhoods: ['Vila de Mabalane'],
      },
      {
        name: 'Mandlakazi',
        localities: ['Vila de Mandlakazi', 'Chidenguele'],
        neighborhoods: ['Chidenguele Sede', 'Praia de Chidenguele', 'Vila de Mandlakazi'],
      },
      {
        name: 'Mapai',
        localities: ['Mapai Sede'],
        neighborhoods: ['Vila de Mapai'],
      },
      {
        name: 'Massangena',
        localities: ['Massangena Sede'],
        neighborhoods: ['Vila de Massangena'],
      },
      {
        name: 'Massingir',
        localities: ['Massingir Sede'],
        neighborhoods: ['Albufeira de Massingir', 'Vila de Massingir'],
      },
    ],
  },
  {
    name: 'Inhambane',
    districts: [
      {
        name: 'Inhambane',
        localities: ['Inhambane Sede', 'Praia do Tofo', 'Praia da Barra'],
        neighborhoods: [
          'Balane 1',
          'Balane 2',
          'Balane 3',
          'Chambone',
          'Liberdade',
          'Muelé',
          'Praia da Barra',
          'Praia do Tofo',
        ],
      },
      {
        name: 'Maxixe',
        localities: ['Maxixe Sede'],
        neighborhoods: ['Chambone A', 'Chambone B', 'Mabil', 'Rumbana', 'Tinga-Tinga'],
      },
      {
        name: 'Vilankulo',
        localities: ['Vilankulo Sede', 'Arquipélago de Bazaruto'],
        neighborhoods: [
          '7 de Setembro',
          'Alto Macassa',
          'Central',
          'Chibuene',
          'Desse',
          'Ilha de Bazaruto',
          'Ilha de Benguerra',
        ],
      },
      {
        name: 'Funhalouro',
        localities: ['Funhalouro Sede'],
        neighborhoods: ['Vila de Funhalouro'],
      },
      {
        name: 'Govuro',
        localities: ['Nova Mambone'],
        neighborhoods: ['Nova Mambone Sede', 'Save'],
      },
      {
        name: 'Homoíne',
        localities: ['Vila de Homoíne'],
        neighborhoods: ['Vila de Homoíne'],
      },
      {
        name: 'Inharrime',
        localities: ['Inharrime Sede', 'Závora'],
        neighborhoods: ['Praia de Závora', 'Vila de Inharrime'],
      },
      {
        name: 'Inhassoro',
        localities: ['Inhassoro Sede', 'Ilha de Santa Carolina'],
        neighborhoods: ['Bazaruto Norte', 'Praia de Inhassoro', 'Vila de Inhassoro'],
      },
      {
        name: 'Jangamo',
        localities: ['Jangamo Sede', 'Guinjata', 'Paindane'],
        neighborhoods: ['Praia de Guinjata', 'Praia de Paindane', 'Vila de Jangamo'],
      },
      {
        name: 'Mabote',
        localities: ['Mabote Sede'],
        neighborhoods: ['Vila de Mabote'],
      },
      {
        name: 'Massinga',
        localities: ['Massinga Sede', 'Pomene', 'Morrungulo'],
        neighborhoods: ['Pomene', 'Praia de Morrungulo', 'Vila da Massinga'],
      },
      {
        name: 'Morrumbene',
        localities: ['Morrumbene Sede'],
        neighborhoods: ['Lingamo', 'Vila de Morrumbene'],
      },
      {
        name: 'Panda',
        localities: ['Panda Sede'],
        neighborhoods: ['Vila de Panda'],
      },
      {
        name: 'Zavala',
        localities: ['Quissico'],
        neighborhoods: ['Lagoa Poelela', 'Praia de Quissico', 'Vila de Quissico'],
      },
    ],
  },
  {
    name: 'Sofala',
    districts: [
      {
        name: 'Beira',
        localities: ['Urbano Central', 'Chiveve', 'Manga', 'Munhava'],
        neighborhoods: [
          'Alto da Manga',
          'Chaimite',
          'Esturro',
          'Macuti',
          'Manga Mascarenhas',
          'Matacuane',
          'Munhava Central',
          'Palmeiras',
          'Pioneiros',
          'Ponta Gêa',
        ],
      },
      {
        name: 'Búzi',
        localities: ['Vila do Búzi'],
        neighborhoods: ['Estaquinha', 'Vila do Búzi'],
      },
      {
        name: 'Caia',
        localities: ['Caia Sede', 'Sena'],
        neighborhoods: ['Sena', 'Vila de Caia'],
      },
      {
        name: 'Chemba',
        localities: ['Chemba Sede'],
        neighborhoods: ['Vila de Chemba'],
      },
      {
        name: 'Cheringoma',
        localities: ['Inhaminga'],
        neighborhoods: ['Vila de Inhaminga'],
      },
      {
        name: 'Chibabava',
        localities: ['Chibabava Sede'],
        neighborhoods: ['Vila de Chibabava'],
      },
      {
        name: 'Dondo',
        localities: ['Dondo Sede', 'Mafambisse'],
        neighborhoods: ['Cimento', 'Consito', 'Macharote', 'Mafambisse Centro'],
      },
      {
        name: 'Gorongosa',
        localities: ['Vila de Gorongosa', 'Chitengo'],
        neighborhoods: ['Acampamento de Chitengo', 'Vila de Gorongosa'],
      },
      {
        name: 'Machanga',
        localities: ['Machanga Sede'],
        neighborhoods: ['Divinhe', 'Vila de Machanga'],
      },
      {
        name: 'Maringué',
        localities: ['Maringué Sede'],
        neighborhoods: ['Vila de Maringué'],
      },
      {
        name: 'Marromeu',
        localities: ['Marromeu Sede'],
        neighborhoods: ['Vila de Marromeu'],
      },
      {
        name: 'Muanza',
        localities: ['Muanza Sede'],
        neighborhoods: ['Vila de Muanza'],
      },
      {
        name: 'Nhamatanda',
        localities: ['Nhamatanda Sede', 'Tica'],
        neighborhoods: ['Vila de Nhamatanda', 'Vila de Tica'],
      },
    ],
  },
  {
    name: 'Manica',
    districts: [
      {
        name: 'Chimoio',
        localities: ['Chimoio Sede'],
        neighborhoods: [
          '7 de Abril',
          'Bairro 1 (Cimento)',
          'Bairro 2',
          'Bairro 3',
          'Bairro 4',
          'Josina Machel',
          'Trangapasso',
          'Vila Nova',
        ],
      },
      {
        name: 'Manica',
        localities: ['Manica Sede', 'Machipanda'],
        neighborhoods: ['Machipanda Fronteira', 'Vila de Manica', 'Vumba'],
      },
      {
        name: 'Bárue',
        localities: ['Catandica'],
        neighborhoods: ['Vila de Catandica'],
      },
      {
        name: 'Gondola',
        localities: ['Gondola Sede', 'Amatongas', 'Cafumpe'],
        neighborhoods: ['Amatongas', 'Vila de Gondola'],
      },
      {
        name: 'Guro',
        localities: ['Guro Sede'],
        neighborhoods: ['Vila de Guro'],
      },
      {
        name: 'Macate',
        localities: ['Macate Sede'],
        neighborhoods: ['Vila de Macate'],
      },
      {
        name: 'Machaze',
        localities: ['Chitobe'],
        neighborhoods: ['Chitobe Sede'],
      },
      {
        name: 'Macossa',
        localities: ['Macossa Sede'],
        neighborhoods: ['Vila de Macossa'],
      },
      {
        name: 'Mossurize',
        localities: ['Espungabera'],
        neighborhoods: ['Espungabera Sede'],
      },
      {
        name: 'Sussundenga',
        localities: ['Sussundenga Sede', 'Chimanimani'],
        neighborhoods: ['Rotanda', 'Vila de Sussundenga'],
      },
      {
        name: 'Tambara',
        localities: ['Nhacolo'],
        neighborhoods: ['Nhacolo Sede'],
      },
      {
        name: 'Vanduzi',
        localities: ['Vanduzi Sede'],
        neighborhoods: ['Vila de Vanduzi'],
      },
    ],
  },
  {
    name: 'Tete',
    districts: [
      {
        name: 'Tete',
        localities: ['Tete Sede'],
        neighborhoods: [
          'Chingodzi',
          'Filipe Samuel Magaia',
          'Francisco Manyanga',
          'Josina Machel',
          'Matundo',
          'Mpádué',
          'Samora Machel',
        ],
      },
      {
        name: 'Moatize',
        localities: ['Moatize Sede', 'Zóbuè'],
        neighborhoods: ['1º de Maio', 'Bairro 25 de Setembro', 'Bagamoyo', 'Liberdade'],
      },
      {
        name: 'Angónia',
        localities: ['Ulónguè'],
        neighborhoods: ['Vila de Ulónguè'],
      },
      {
        name: 'Cahora-Bassa',
        localities: ['Songo', 'Chitima'],
        neighborhoods: ['Chitima', 'Vila do Songo'],
      },
      {
        name: 'Changara',
        localities: ['Luenha'],
        neighborhoods: ['Luenha Sede'],
      },
      {
        name: 'Chifunde',
        localities: ['Chifunde Sede'],
        neighborhoods: ['Vila de Chifunde'],
      },
      {
        name: 'Chiúta',
        localities: ['Manje'],
        neighborhoods: ['Vila de Manje'],
      },
      {
        name: 'Dôa',
        localities: ['Dôa Sede'],
        neighborhoods: ['Vila de Dôa'],
      },
      {
        name: 'Macanga',
        localities: ['Furancungo'],
        neighborhoods: ['Vila de Furancungo'],
      },
      {
        name: 'Magoé',
        localities: ['Mpheende'],
        neighborhoods: ['Mpheende Sede'],
      },
      {
        name: 'Marara',
        localities: ['Marara Sede'],
        neighborhoods: ['Vila de Marara'],
      },
      {
        name: 'Marávia',
        localities: ['Fingoè'],
        neighborhoods: ['Fingoè Sede'],
      },
      {
        name: 'Mutarara',
        localities: ['Nhamayábuè'],
        neighborhoods: ['Dona Ana', 'Vila de Nhamayábuè'],
      },
      {
        name: 'Tsangano',
        localities: ['Tsangano Sede'],
        neighborhoods: ['Vila de Tsangano'],
      },
      {
        name: 'Zumbo',
        localities: ['Zumbo Sede'],
        neighborhoods: ['Vila do Zumbo'],
      },
    ],
  },
  {
    name: 'Zambézia',
    districts: [
      {
        name: 'Quelimane',
        localities: ['Quelimane Sede', 'Praia de Zalala'],
        neighborhoods: [
          'Chuabo Dembe',
          'Cimento',
          'Coalane',
          'Icídua',
          'Kansa',
          'Praia de Zalala',
          'Sangariveira',
        ],
      },
      {
        name: 'Alto Molócuè',
        localities: ['Alto Molócuè Sede'],
        neighborhoods: ['Vila de Alto Molócuè'],
      },
      {
        name: 'Chinde',
        localities: ['Chinde Sede'],
        neighborhoods: ['Vila do Chinde'],
      },
      {
        name: 'Derre',
        localities: ['Derre Sede'],
        neighborhoods: ['Vila de Derre'],
      },
      {
        name: 'Gilé',
        localities: ['Gilé Sede'],
        neighborhoods: ['Vila do Gilé'],
      },
      {
        name: 'Gurué',
        localities: ['Gurué Sede'],
        neighborhoods: ['Barragem', 'Moneia', 'Vila de Gurué'],
      },
      {
        name: 'Ile',
        localities: ['Errego'],
        neighborhoods: ['Vila de Errego'],
      },
      {
        name: 'Inhassunge',
        localities: ['Mucupia'],
        neighborhoods: ['Mucupia Sede'],
      },
      {
        name: 'Luabo',
        localities: ['Luabo Sede'],
        neighborhoods: ['Vila de Luabo'],
      },
      {
        name: 'Lugela',
        localities: ['Lugela Sede'],
        neighborhoods: ['Vila de Lugela'],
      },
      {
        name: 'Maganja da Costa',
        localities: ['Maganja da Costa Sede'],
        neighborhoods: ['Praia de Pebane-Maganja', 'Vila de Maganja da Costa'],
      },
      {
        name: 'Milange',
        localities: ['Milange Sede'],
        neighborhoods: ['Vila de Milange'],
      },
      {
        name: 'Mocuba',
        localities: ['Mocuba Sede'],
        neighborhoods: ['25 de Setembro', 'Carreira de Tiro', 'Cimento', 'Marmanelo'],
      },
      {
        name: 'Mocubela',
        localities: ['Mocubela Sede'],
        neighborhoods: ['Vila de Mocubela'],
      },
      {
        name: 'Molumbo',
        localities: ['Molumbo Sede'],
        neighborhoods: ['Vila de Molumbo'],
      },
      {
        name: 'Mopeia',
        localities: ['Mopeia Sede'],
        neighborhoods: ['Vila de Mopeia'],
      },
      {
        name: 'Morrumbala',
        localities: ['Morrumbala Sede'],
        neighborhoods: ['Vila de Morrumbala'],
      },
      {
        name: 'Mulevala',
        localities: ['Mulevala Sede'],
        neighborhoods: ['Vila de Mulevala'],
      },
      {
        name: 'Namacurra',
        localities: ['Namacurra Sede'],
        neighborhoods: ['Macuse', 'Vila de Namacurra'],
      },
      {
        name: 'Namarroi',
        localities: ['Namarroi Sede'],
        neighborhoods: ['Vila de Namarroi'],
      },
      {
        name: 'Nicoadala',
        localities: ['Nicoadala Sede'],
        neighborhoods: ['Vila de Nicoadala'],
      },
      {
        name: 'Pebane',
        localities: ['Pebane Sede'],
        neighborhoods: ['Praia de Pebane', 'Vila de Pebane'],
      },
    ],
  },
  {
    name: 'Nampula',
    districts: [
      {
        name: 'Nampula',
        localities: ['Nampula Central', 'Muhala', 'Natikiri'],
        neighborhoods: [
          'Carrupeia',
          'Marrere',
          'Muahivire',
          'Muhala Expansão',
          'Mutauanha',
          'Namicopo',
          'Napipine',
          'Urbano Central',
        ],
      },
      {
        name: 'Nacala-Porto',
        localities: ['Maiaia', 'Mutiva'],
        neighborhoods: [
          'Cidade Alta',
          'Cidade Baixa',
          'Maiaia',
          'Mathapue',
          'Mocone',
          'Mutiva',
          'Naherenque',
          'Triângulo',
        ],
      },
      {
        name: 'Angoche',
        localities: ['Angoche Sede'],
        neighborhoods: ['Cerema', 'Cimento', 'Inguri'],
      },
      {
        name: 'Eráti',
        localities: ['Namapa'],
        neighborhoods: ['Vila de Namapa'],
      },
      {
        name: 'Ilha de Moçambique',
        localities: ['Ilha de Moçambique', 'Lumbo'],
        neighborhoods: ['Cidade de Macuti', 'Cidade de Pedra e Cal', 'Lumbo'],
      },
      {
        name: 'Lalaua',
        localities: ['Lalaua Sede'],
        neighborhoods: ['Vila de Lalaua'],
      },
      {
        name: 'Larde',
        localities: ['Larde Sede'],
        neighborhoods: ['Vila de Larde'],
      },
      {
        name: 'Liúpo',
        localities: ['Liúpo Sede'],
        neighborhoods: ['Vila de Liúpo'],
      },
      {
        name: 'Malema',
        localities: ['Malema Sede'],
        neighborhoods: ['Vila de Malema'],
      },
      {
        name: 'Meconta',
        localities: ['Meconta Sede', 'Namialo'],
        neighborhoods: ['Namialo', 'Vila de Meconta'],
      },
      {
        name: 'Mecubúri',
        localities: ['Mecubúri Sede'],
        neighborhoods: ['Vila de Mecubúri'],
      },
      {
        name: 'Memba',
        localities: ['Memba Sede'],
        neighborhoods: ['Baía de Memba', 'Vila de Memba'],
      },
      {
        name: 'Mogincual',
        localities: ['Namige'],
        neighborhoods: ['Namige Sede'],
      },
      {
        name: 'Mogovolas',
        localities: ['Nametil'],
        neighborhoods: ['Vila de Nametil'],
      },
      {
        name: 'Moma',
        localities: ['Macone'],
        neighborhoods: ['Vila de Moma'],
      },
      {
        name: 'Monapo',
        localities: ['Monapo Sede'],
        neighborhoods: ['Vila de Monapo'],
      },
      {
        name: 'Mossuril',
        localities: ['Mossuril Sede', 'Chocas Mar'],
        neighborhoods: ['Cabaceira Grande', 'Chocas Mar', 'Vila de Mossuril'],
      },
      {
        name: 'Muecate',
        localities: ['Muecate Sede'],
        neighborhoods: ['Vila de Muecate'],
      },
      {
        name: 'Murrupula',
        localities: ['Murrupula Sede'],
        neighborhoods: ['Vila de Murrupula'],
      },
      {
        name: 'Nacala-a-Velha',
        localities: ['Nacala-a-Velha Sede'],
        neighborhoods: ['Vila de Nacala-a-Velha'],
      },
      {
        name: 'Nacarôa',
        localities: ['Nacarôa Sede'],
        neighborhoods: ['Vila de Nacarôa'],
      },
      {
        name: 'Rapale',
        localities: ['Rapale Sede'],
        neighborhoods: ['Vila de Rapale'],
      },
      {
        name: 'Ribáuè',
        localities: ['Ribáuè Sede', 'Iapala'],
        neighborhoods: ['Iapala', 'Vila de Ribáuè'],
      },
    ],
  },
  {
    name: 'Cabo Delgado',
    districts: [
      {
        name: 'Pemba',
        localities: ['Pemba Sede', 'Praia do Wimbe'],
        neighborhoods: [
          'Alto Gingone',
          'Cariacó',
          'Chuiba',
          'Cimento',
          'Eduardo Mondlane',
          'Ingonane',
          'Natite',
          'Paquitequete',
          'Praia do Wimbe',
        ],
      },
      {
        name: 'Ancuabe',
        localities: ['Ancuabe Sede'],
        neighborhoods: ['Vila de Ancuabe'],
      },
      {
        name: 'Balama',
        localities: ['Balama Sede'],
        neighborhoods: ['Vila de Balama'],
      },
      {
        name: 'Chiúre',
        localities: ['Chiúre Sede'],
        neighborhoods: ['Vila de Chiúre'],
      },
      {
        name: 'Ibo',
        localities: ['Vila do Ibo', 'Arquipélago das Quirimbas'],
        neighborhoods: ['Ilha do Ibo', 'Matemo', 'Quirimba'],
      },
      {
        name: 'Macomia',
        localities: ['Macomia Sede', 'Pangane'],
        neighborhoods: ['Pangane', 'Vila de Macomia'],
      },
      {
        name: 'Mecúfi',
        localities: ['Mecúfi Sede'],
        neighborhoods: ['Praia de Mecúfi', 'Vila de Mecúfi'],
      },
      {
        name: 'Meluco',
        localities: ['Meluco Sede'],
        neighborhoods: ['Vila de Meluco'],
      },
      {
        name: 'Metuge',
        localities: ['Metuge Sede'],
        neighborhoods: ['Vila de Metuge'],
      },
      {
        name: 'Mocímboa da Praia',
        localities: ['Mocímboa da Praia Sede'],
        neighborhoods: ['Vila de Mocímboa da Praia'],
      },
      {
        name: 'Montepuez',
        localities: ['Montepuez Sede'],
        neighborhoods: ['Cimento', 'Matunda', 'Mirige', 'Napulacale'],
      },
      {
        name: 'Mueda',
        localities: ['Mueda Sede'],
        neighborhoods: ['Vila de Mueda'],
      },
      {
        name: 'Muidumbe',
        localities: ['Namacande'],
        neighborhoods: ['Namacande Sede'],
      },
      {
        name: 'Namuno',
        localities: ['Namuno Sede'],
        neighborhoods: ['Vila de Namuno'],
      },
      {
        name: 'Nangade',
        localities: ['Nangade Sede'],
        neighborhoods: ['Vila de Nangade'],
      },
      {
        name: 'Palma',
        localities: ['Palma Sede', 'Afungi'],
        neighborhoods: ['Afungi', 'Vila de Palma'],
      },
      {
        name: 'Quissanga',
        localities: ['Quissanga Sede'],
        neighborhoods: ['Vila de Quissanga'],
      },
    ],
  },
  {
    name: 'Niassa',
    districts: [
      {
        name: 'Lichinga',
        localities: ['Lichinga Sede'],
        neighborhoods: ['Cerâmica', 'Chiuaula', 'Namacula', 'Nomba', 'Popular', 'Sanjala'],
      },
      {
        name: 'Cuamba',
        localities: ['Cuamba Sede'],
        neighborhoods: ['Adine 1', 'Adine 2', 'Aeroporto', 'Cimento'],
      },
      {
        name: 'Chimbunila',
        localities: ['Chimbunila Sede'],
        neighborhoods: ['Vila de Chimbunila'],
      },
      {
        name: 'Lago',
        localities: ['Metangula', 'Cóbuè'],
        neighborhoods: ['Cóbuè', 'Meponda', 'Praia de Chuanga', 'Vila de Metangula'],
      },
      {
        name: 'Majune',
        localities: ['Malanga (Majune)'],
        neighborhoods: ['Majune Sede'],
      },
      {
        name: 'Mandimba',
        localities: ['Mandimba Sede'],
        neighborhoods: ['Vila de Mandimba'],
      },
      {
        name: 'Marrupa',
        localities: ['Marrupa Sede'],
        neighborhoods: ['Vila de Marrupa'],
      },
      {
        name: 'Maúa',
        localities: ['Maúa Sede'],
        neighborhoods: ['Vila de Maúa'],
      },
      {
        name: 'Mavago',
        localities: ['Mavago Sede'],
        neighborhoods: ['Vila de Mavago'],
      },
      {
        name: 'Mecanhelas',
        localities: ['Insaca'],
        neighborhoods: ['Entre-Lagos', 'Vila de Mecanhelas'],
      },
      {
        name: 'Mecula',
        localities: ['Mecula Sede'],
        neighborhoods: ['Reserva do Niassa', 'Vila de Mecula'],
      },
      {
        name: 'Metarica',
        localities: ['Metarica Sede'],
        neighborhoods: ['Vila de Metarica'],
      },
      {
        name: 'Muembe',
        localities: ['Muembe Sede'],
        neighborhoods: ['Vila de Muembe'],
      },
      {
        name: 'Ngauma',
        localities: ['Massangulo'],
        neighborhoods: ['Massangulo Sede'],
      },
      {
        name: 'Nipepe',
        localities: ['Nipepe Sede'],
        neighborhoods: ['Vila de Nipepe'],
      },
      {
        name: 'Sanga',
        localities: ['Unango'],
        neighborhoods: ['Macaloge', 'Unango Sede'],
      },
    ],
  },
];

/**
 * Metadados geográficos reais e polígonos provinciais de Moçambique [lat, lng]
 * usados na visualização interativa do mapa nacional e das 11 províncias.
 */
export const MOZAMBIQUE_PROVINCE_MAP_META: ProvinceMapMetadata[] = [
  {
    name: 'Niassa',
    shortLabel: 'Niassa',
    capital: 'Lichinga',
    region: 'Norte',
    center: { lat: -13.25, lng: 36.2 },
    bounds: { minLat: -15.3, maxLat: -11.2, minLng: 34.4, maxLng: 38.6 },
    polygonGeo: [
      [-11.55, 34.95],
      [-11.3, 36.4],
      [-11.5, 37.75],
      [-12.25, 38.45],
      [-13.8, 37.9],
      [-14.3, 37.1],
      [-15.1, 36.1],
      [-15.0, 35.85],
      [-14.4, 35.85],
      [-13.45, 34.8],
      [-12.15, 34.68],
    ],
  },
  {
    name: 'Cabo Delgado',
    shortLabel: 'Cabo Delgado',
    capital: 'Pemba',
    region: 'Norte',
    center: { lat: -12.35, lng: 39.45 },
    bounds: { minLat: -14.2, maxLat: -10.3, minLng: 37.7, maxLng: 40.9 },
    polygonGeo: [
      [-11.5, 37.75],
      [-10.9, 39.3],
      [-10.48, 40.58],
      [-11.4, 40.55],
      [-12.5, 40.58],
      [-13.0, 40.55],
      [-13.55, 40.5],
      [-14.0, 40.05],
      [-13.8, 37.9],
      [-12.25, 38.45],
    ],
  },
  {
    name: 'Nampula',
    shortLabel: 'Nampula',
    capital: 'Nampula',
    region: 'Norte',
    center: { lat: -15.05, lng: 39.1 },
    bounds: { minLat: -16.9, maxLat: -13.5, minLng: 36.5, maxLng: 40.95 },
    polygonGeo: [
      [-13.8, 37.9],
      [-14.0, 40.05],
      [-13.55, 40.5],
      [-14.5, 40.76],
      [-15.05, 40.78],
      [-16.25, 39.95],
      [-16.75, 39.2],
      [-16.2, 38.1],
      [-15.2, 36.85],
      [-14.3, 37.1],
    ],
  },
  {
    name: 'Tete',
    shortLabel: 'Tete',
    capital: 'Tete',
    region: 'Centro',
    center: { lat: -15.65, lng: 32.9 },
    bounds: { minLat: -17.7, maxLat: -13.9, minLng: 30.1, maxLng: 35.6 },
    polygonGeo: [
      [-15.6, 30.25],
      [-14.9, 30.35],
      [-14.05, 32.95],
      [-14.45, 34.45],
      [-15.3, 34.7],
      [-16.5, 35.25],
      [-17.45, 35.2],
      [-17.1, 34.25],
      [-16.45, 33.4],
      [-16.55, 32.7],
      [-15.85, 31.4],
    ],
  },
  {
    name: 'Zambézia',
    shortLabel: 'Zambézia',
    capital: 'Quelimane',
    region: 'Centro',
    center: { lat: -16.85, lng: 36.9 },
    bounds: { minLat: -19.0, maxLat: -14.9, minLng: 35.0, maxLng: 39.4 },
    polygonGeo: [
      [-15.1, 36.1],
      [-14.3, 37.1],
      [-15.2, 36.85],
      [-16.2, 38.1],
      [-16.75, 39.2],
      [-17.3, 38.15],
      [-17.88, 37.05],
      [-18.6, 36.5],
      [-18.2, 35.4],
      [-17.45, 35.2],
      [-16.5, 35.25],
      [-15.3, 34.7],
    ],
  },
  {
    name: 'Manica',
    shortLabel: 'Manica',
    capital: 'Chimoio',
    region: 'Centro',
    center: { lat: -19.05, lng: 33.25 },
    bounds: { minLat: -21.5, maxLat: -16.3, minLng: 32.3, maxLng: 34.6 },
    polygonGeo: [
      [-16.55, 32.7],
      [-16.45, 33.4],
      [-17.1, 34.25],
      [-18.1, 34.0],
      [-19.2, 33.85],
      [-20.4, 33.75],
      [-21.25, 33.2],
      [-21.2, 32.48],
      [-19.9, 32.85],
      [-18.6, 32.8],
      [-17.5, 32.95],
    ],
  },
  {
    name: 'Sofala',
    shortLabel: 'Sofala',
    capital: 'Beira',
    region: 'Centro',
    center: { lat: -19.35, lng: 34.65 },
    bounds: { minLat: -21.5, maxLat: -17.0, minLng: 33.6, maxLng: 36.2 },
    polygonGeo: [
      [-17.1, 34.25],
      [-17.45, 35.2],
      [-18.2, 35.4],
      [-18.85, 36.05],
      [-19.85, 34.88],
      [-20.6, 34.82],
      [-21.15, 35.08],
      [-21.25, 33.2],
      [-20.4, 33.75],
      [-19.2, 33.85],
      [-18.1, 34.0],
    ],
  },
  {
    name: 'Inhambane',
    shortLabel: 'Inhambane',
    capital: 'Inhambane',
    region: 'Sul',
    center: { lat: -22.95, lng: 34.6 },
    bounds: { minLat: -25.1, maxLat: -20.9, minLng: 33.3, maxLng: 35.75 },
    polygonGeo: [
      [-21.15, 35.08],
      [-21.9, 35.38],
      [-22.8, 35.48],
      [-23.86, 35.56],
      [-24.65, 34.9],
      [-24.82, 34.5],
      [-24.1, 34.0],
      [-23.2, 33.85],
      [-22.2, 33.65],
      [-21.25, 33.2],
    ],
  },
  {
    name: 'Gaza',
    shortLabel: 'Gaza',
    capital: 'Xai-Xai',
    region: 'Sul',
    center: { lat: -23.45, lng: 32.85 },
    bounds: { minLat: -25.4, maxLat: -21.1, minLng: 31.2, maxLng: 34.6 },
    polygonGeo: [
      [-21.2, 32.48],
      [-21.25, 33.2],
      [-22.2, 33.65],
      [-23.2, 33.85],
      [-24.1, 34.0],
      [-24.82, 34.5],
      [-25.12, 33.68],
      [-25.32, 33.25],
      [-24.75, 32.6],
      [-24.3, 32.0],
      [-23.4, 31.6],
      [-22.42, 31.32],
    ],
  },
  {
    name: 'Maputo Província',
    shortLabel: 'Maputo Prov.',
    capital: 'Matola',
    region: 'Sul',
    center: { lat: -25.75, lng: 32.42 },
    bounds: { minLat: -26.95, maxLat: -24.7, minLng: 31.8, maxLng: 33.4 },
    polygonGeo: [
      [-24.75, 32.6],
      [-25.32, 33.25],
      [-25.82, 32.72],
      [-26.05, 32.92],
      [-26.86, 32.89],
      [-26.84, 32.14],
      [-26.0, 32.0],
      [-25.43, 31.98],
      [-24.9, 32.05],
    ],
  },
  {
    name: 'Maputo Cidade',
    shortLabel: 'Maputo Cidade',
    capital: 'Maputo',
    region: 'Sul',
    center: { lat: -25.965, lng: 32.58 },
    bounds: { minLat: -26.15, maxLat: -25.8, minLng: 32.45, maxLng: 33.0 },
    polygonGeo: [
      [-25.84, 32.52],
      [-25.84, 32.68],
      [-26.02, 32.68],
      [-26.05, 32.52],
    ],
  },
];

export function getProvinces(): string[] {
  return MOZAMBIQUE_LOCATIONS.map((p) => p.name);
}

export function getDistrictsByProvince(provinceName: string): string[] {
  const prov = MOZAMBIQUE_LOCATIONS.find((p) => p.name === provinceName);
  return prov ? prov.districts.map((d) => d.name) : [];
}

export function getLocalitiesByDistrict(
  provinceName: string,
  districtName: string
): string[] {
  const prov = MOZAMBIQUE_LOCATIONS.find((p) => p.name === provinceName);
  const dist = prov?.districts.find((d) => d.name === districtName);
  return dist ? dist.localities : [];
}

export function getNeighborhoodsByDistrict(
  provinceName: string,
  districtName: string
): string[] {
  const prov = MOZAMBIQUE_LOCATIONS.find((p) => p.name === provinceName);
  const dist = prov?.districts.find((d) => d.name === districtName);
  return dist ? dist.neighborhoods : [];
}
