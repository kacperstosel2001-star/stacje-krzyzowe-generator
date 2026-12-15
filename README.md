# Moto Auction Studio

Lokalny panel do generowania **12 studyjnych zdjęć motocykla** pod aukcję sprzedażową przez **Gemini Nano Banana Pro** (`gemini-3-pro-image`).

## Co robi

- wgrywasz **zdjęcia referencyjne** tego samego motocykla (do 30; na 1. kadr idzie max 8)
- podpinasz klucz Gemini (Paid Tier)
- generujesz **pojedynczo w sesji** (jak czat Gemini): 1. kadr z referencjami, kolejne przez `previous_interaction_id`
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

Klucz API: [Google AI Studio](https://aistudio.google.com/apikey) (Paid Tier). Możesz wkleić go w panelu albo ustawić `GEMINI_API_KEY` w `.env`.

## Stack

- React + Vite (frontend)
- Express + `@google/genai` (backend proxy)
- Domyślny model: `gemini-3-pro-image` (Nano Banana Pro — lepsze napisy)
- Alternatywa: `gemini-nano-banana-3`
- Interactions API (`v1beta`) + łańcuch sesji między kadrami
