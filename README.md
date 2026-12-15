# Moto Auction Studio

Lokalny panel do generowania **12 studyjnych zdjęć motocykla** pod aukcję sprzedażową przez **OpenAI GPT Image** (`gpt-image-2.6-sunburst`).

## Co robi

- wgrywasz **zdjęcia referencyjne** tego samego motocykla (do 30; na request idzie max 16)
- podpinasz klucz OpenAI
- generujesz **pojedynczo**: referencje + poprzedni kadr jako kotwica tożsamości
- każdy kadr ma **edytowalny prompt** z twardym lockiem napisów/oklein
- pobierasz ZIP ze wszystkimi gotowymi JPG

Prompty wymuszają białe tło `#FFFFFF`, oświetlenie studyjne oraz wierne odwzorowanie oklein, napisów, części i uszkodzeń — bez „upiększania”.

## Kadry

1. Lewy bok  
2. Przód  
3. Prawy bok  
4. Tył  
5. Przedni lewy skos 45°  
6. Tylny prawy skos 45°  
7. Kierownica  
8. Przednia opona  
9. Tylna opona  
10. Przednie hamulce  
11. Tylne hamulce  
12. Kokpit / licznik  

## Start

```bash
cp .env.example .env
npm install
npm install --prefix server
npm install --prefix web
npm run dev
```

- UI: http://localhost:5173  
- API: http://localhost:8787  

Klucz API: [platform.openai.com](https://platform.openai.com/api-keys) → `OPENAI_API_KEY` lub pole w UI.

## Stack

- React + Vite (frontend)
- Express + OpenAI SDK (backend proxy)
- Domyślny model: `gpt-image-2.6-sunburst`
- Alternatywy: `gpt-image-2.6-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2`
- Endpoint: `images.edit` z referencjami (+ opcjonalna kotwica poprzedniego kadru)
