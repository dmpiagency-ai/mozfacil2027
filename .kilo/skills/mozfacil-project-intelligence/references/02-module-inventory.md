# 02 — Module Inventory

Active production modules (EXPLORE_CAROUSEL order):
1. Profissionais e Serviços — `/profissionais` (professionals_services)
2. Empresas e Instituições — `/empresas` (companies_institutions)
3. MOZ MODA — `/compras` (shopping_opportunities)
4. Onde Dormir — `/imoveis` (real_estate_accommodation)
5. Heart Link — `/s2s-relacionamentos` (s2s_relationships)
6. Txopela & Moto Táxi — `/turismo` (tourism_travel)
7. Rent-a-Car — `/transporte` (transport_vehicles)
8. Residências e Terrenos — `/residencias-terrenos` (imoveis_residencias)
9. Viagens Moçambique — `/viagens-mocambique` (viagens_mocambique)

Legacy/inactive (defined but isAvailable false): Compras e Oportunidades (repurposed to MOZ MODA), Perdidos e Achados, Luto e Apoio Funerário, Fé e Medicina Tradicional, Turismo e Viagens (repurposed to Txopela), Smile to Smile S2S (repurposed to Heart Link), Turma dos Vencedores, Entretenimento e Relacionamentos.

Also: MozFácil Meeting (videoconferencing) via `/meeting`; public places/institutions registration; interactive rooms.

Cross-check: src/components contains *Module components for HeartLink, OndeDormir, RentACar, MozModa, TxopelaMotoTaxi, Imoveis, ViagensMocambique; services exist for each.
