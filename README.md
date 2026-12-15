# Moto Auction Studio

Lokalny panel do generowania **12 studyjnych zdjęć motocykla** pod aukcję sprzedażową.

Domyślnie działa jak ChatGPT: **`gpt-6.3-astra`** prowadzi sesję i woła tool `image_generation` na **`gpt-image-2.6-sunburst`**.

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

Klucz: [platform.openai.com/api-keys](https://platform.openai.com/api-keys) → `OPENAI_API_KEY` lub pole w UI.

## Stack

- React + Vite
- Express + OpenAI SDK
- Domyslnie: Responses API (`gpt-6.3-astra` + `image_generation`)
- Model obrazu: `gpt-image-2.6-sunburst` (jakość `xhigh`)
