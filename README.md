# Moto Auction Studio

Lokalny panel do generowania **12 studyjnych zdjęć motocykla** pod aukcję sprzedażową.

**Silniki (wybór w UI):**
- **Nano Banana 3** (`gemini-nano-banana-3`) — **Interactions API** + `previous_interaction_id` (jak czat Gemini), pełny polski brief aukcyjny
- **Astra** (`gpt-6.3-astra`) — czat ChatGPT (Responses + `image_generation`)
- **Direct** — awaryjny `images.edit` OpenAI

## Co robi

- wgrywasz **zdjęcia referencyjne** (max 16)
- podpinasz klucz OpenAI
- generujesz **pojedynczo w sesji** (`previous_response_id`)
- każdy kadr ma edytowalny prompt z lockiem napisów/oklein
- pobierasz ZIP JPG

Opcjonalnie: silnik **Direct** = czysty `images.edit` bez Astry.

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

Klucze w UI albo `.env`:
- Gemini: [aistudio.google.com](https://aistudio.google.com/apikey) → `GEMINI_API_KEY`
- OpenAI: [platform.openai.com/api-keys](https://platform.openai.com/api-keys) → `OPENAI_API_KEY`

## Stack

- React + Vite
- Express + `@google/genai` + OpenAI SDK
- Domyślnie: Nano Banana 3 jako czat Gemini
- Prompty: krótki polski brief aukcyjny (bez ściany angielskich „locków”)
