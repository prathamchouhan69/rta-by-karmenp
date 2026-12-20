# Environment & Secret Keys

You only need **4 Zoho Books API codes** to connect live Zoho Books — plus whichever **AI agent API key(s)** you want to enable. Nothing else is required.

## 1. Zoho Books API Codes (Required for Live Zoho)
- `ZOHO_ORG_ID` — your Zoho Books Organization ID.
- `ZOHO_CLIENT_ID` — OAuth Client ID from Zoho API Console.
- `ZOHO_CLIENT_SECRET` — OAuth Client Secret from Zoho API Console.
- `ZOHO_REFRESH_TOKEN` — long-lived OAuth Refresh Token for Books read scope.

When all 4 codes are set in **AI Studio → Settings → Secrets** (or your server `.env`), the server automatically enables **live read-only mode** (`ZOHO_DC` defaults to `in`, `ZOHO_WRITE_ENABLED` defaults to `false`, and Flux reuses your 4 Zoho codes automatically).

## 2. AI Agent API Keys (Optional — 24 Supported Providers)
Add any one or more of these server-side keys:
- `GEMINI_API_KEY` (automatically powers Flux's Google AI slot too)
- `OPENAI_API_KEY` (GPT & o-series)
- `ANTHROPIC_API_KEY` (Claude)
- `XAI_API_KEY` (Grok)
- `PERPLEXITY_API_KEY` (Sonar live web search)
- `OPENROUTER_API_KEY` (Multi-model router)
- `GROQ_API_KEY` (Ultra-fast inference)
- `DEEPSEEK_API_KEY` (Reasoning & code)
- `MISTRAL_API_KEY` (Mistral AI)
- `COHERE_API_KEY` (Command & RAG)
- `TOGETHER_AI_API_KEY` (Open-weights inference)
- `CEREBRAS_API_KEY` (High-speed inference)
- `FIREWORKS_API_KEY` (Serverless inference)
- `SAMBANOVA_API_KEY` (Fast cloud inference)
- `NVIDIA_API_KEY` (NVIDIA NIM)
- `HF_TOKEN` (Hugging Face Inference Router)
- `MOONSHOT_API_KEY` (Moonshot AI / Kimi)
- `DASHSCOPE_API_KEY` (Alibaba Qwen)
- `SILICONFLOW_API_KEY` (SiliconFlow)
- `NOVITA_API_KEY` (Novita AI)
- `AI21_API_KEY` (AI21 Jamba)
- `DEEPINFRA_API_KEY` (DeepInfra)
- `SARVAM_API_KEY` (Sarvam AI — India multilingual)
- `OMNIROUTE_API_KEY` (Custom OpenAI-compatible gateway)

If no AI keys are added, the app still runs cleanly with deterministic local fallback logic. Each Flux provider also accepts an optional `<PROVIDER>_BASE_URL` override when needed.

## Auto-Managed Server Defaults (No Setup Needed)
The backend automatically handles `ZOHO_MODE`, `ZOHO_DC` (`in`), `ZOHO_WRITE_ENABLED` (`false`), Flux's Zoho read slot, session/signing secrets (`SESSION_SECRET`, `SETUP_CODE`, `FLUX_AUTH_SECRET`, `FLUX_APPROVAL_SECRET`, `FLUX_AUDIT_KEY`), and local data storage. Add live values only in **AI Studio → Settings → Secrets** or your server `.env` — never in browser inputs or git.
