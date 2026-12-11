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
10. **Transporte de Mercadorias** — `/transporte-mercadorias` (cargo_transport) **[CONFIRMED]**

**Cross-cutting features (not in carousel):**
- MF Profile QR Share — `/mf-share/:shareId` (mfProfileShareService, ProfileShareViewer) **[CONFIRMED]**
- MozFácil Meeting (videoconferencing) — `/meeting`, `/meetingRoom` **[CONFIRMED]**
- Public places/institutions registration **[CONFIRMED]**
- Interactive rooms via URL params (`?sala=`) **[CONFIRMED]**

Legacy/inactive (defined in MOZFACIL_MODULES but isAvailable false): Compras e Oportunidades (repurposed to MOZ MODA), Perdidos e Achados, Luto e Apoio Funerário, Fé e Medicina Tradicional, Turismo e Viagens (repurposed to Txopela), Smile to Smile S2S (repurposed to Heart Link), Turma dos Vencedores, Entretenimento e Relacionamentos.

Cross-check: src/components contains *Module components for HeartLink, OndeDormir, RentACar, MozModa, TxopelaMotoTaxi, Imoveis, ViagensMocambique, **TransporteMercadorias**; services exist for each.