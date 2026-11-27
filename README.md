# DukaanSaathi — Multilingual AI Retail Assistant

A production-oriented, mobile-first retail companion for small Indian shopkeepers supporting **Telugu (`తెలుగు`)**, **Hindi (`हिन्दी`)**, and **English** voice workflows, billing, inventory, Udhar credit ledger, expenses, reports, and AI business insights.

## Features
- **Multilingual Voice Assistant**: Supports live browser speech recognition (`te-IN`, `hi-IN`, `en-IN`), Gemini audio transcription (`gemini-3.5-transcribe`), automatic summarization, structured NLU (`gemini-4-hydrogen`), and spoken confirmations (`gemini-3.8-flash-lite-tts` with browser fallback).
- **Financial Safety & Validation**: Read-back confirmation cards before saving, editable draft recovery, 3-minute duplicate transaction detection, and server-side SQLite atomic recalculation of line totals, inventory stock, and Udhar balances.
- **Shop Isolation & Auth**: Phone + 4-digit PIN authentication (`scrypt` salted password hashing + SHA-256 hashed Bearer session tokens) with strict per-shop data isolation and instant Demo Mode.
- **Offline Capability**: Business snapshot caching and offline manual transaction queueing in `localStorage` with automatic sync when connectivity resumes.

## Environment Variables
Configure in AI Studio Secrets or `.env`:
- `GEMINI_API_KEY`: Server-side Gemini API key (used exclusively on the Express backend).
- `APP_URL`: Hosted application URL.
- `DB_PATH` *(optional)*: Custom SQLite database file path (defaults to `./dukaansaathi.db`).

## Setup & Running Locally
```bash
npm install
npm run dev
```
For production build:
```bash
npm run build
NODE_ENV=production npm start
```

## Demo Credentials
- **Sri Lakshmi Kirana & General Store (Telugu-first)**: Phone `9876543210` · PIN `1234`
- **Annapurna Fresh Sabzi Mandi (Hindi-first)**: Phone `9876500000` · PIN `1234`
