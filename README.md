# Stacje Krzyżowe — Generator AI

Lokalny panel do generowania **14 stacji Drogi Krzyżowej** przez OpenAI Image API.

## Co robi

- wgrywasz **jedną referencję stylu** w UI
- podpinasz klucz OpenAI
- klikasz **Generuj wszystkie →** i dostajesz serię 14 obrazów
- możesz też generować / ponawiać pojedyncze stacje
- pobierasz ZIP ze wszystkimi gotowymi

Prompt wymusza pionową **stelię z łukiem** i małym wycięciem na górze (białe tło poza kształtem), dopasowaną do referencji.

## Start

```bash
cp .env.example .env   # opcjonalnie
npm install
npm install --prefix server
npm install --prefix web
npm run dev
```

- UI: http://localhost:5173  
- API: http://localhost:8787  

Klucz API możesz wkleić w panelu (localStorage) albo ustawić `OPENAI_API_KEY` w `.env`.

## Stack

- React + Vite (frontend)
- Express + OpenAI SDK (backend proxy)
- Modele: `gpt-image-2.5-sunburst` (domyślnie), Flare / 2.6 do wyboru

Gdy jest referencja, backend woła `images.edit`; bez referencji — `images.generate`.
