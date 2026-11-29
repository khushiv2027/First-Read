# First Read

Executive news briefs: hundreds of daily articles in, the few that matter to your role out, in about 4 minutes. Built for the Media.net APM case (Problem 2).

**How it works:** live fetch (RBI / SEBI / PIB official RSS for India, regional Google News for India, US and EU) → filter funnel (hard rules → noise removal → group into events → importance score → final pick) → LLM summaries (Groq model chain, model-agnostic) → role-specific "why it matters" → on screen + email.

## Structure
- `public/`: the web app (`index.html`) and the "Under the hood" page (`hood.html`)
- `api/brief.js`: builds a brief (streams progress steps) and emails it
- `api/feedback.js`: one-click feedback from the email or the app
- `api/config.js`: presets, prompts, weights (shown on Under the hood)
- `lib/`: sources, funnel, LLM, email, cache/limits, pipeline

## Environment variables (set in Vercel, never in code)
| Name | What |
|---|---|
| `GROQ_API_KEY` | Groq API key |
| `GMAIL_USER` | Sending Gmail address |
| `GMAIL_APP_PASSWORD` | Gmail app password (16 characters, no spaces) |
| `GEMINI_API_KEY` | Optional. Adds Google Gemini to the model chain |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-flash-latest` |
| `LEAD_MODEL` | Optional. Which Groq model goes first, e.g. `openai/gpt-oss-120b`, or `gemini` |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Added automatically when Upstash Redis is connected in Vercel Storage |
