# 🧠 cf_ai_study_buddy

> **An AI-powered study companion for ML & CS learners — built on Cloudflare Workers AI, Durable Objects, and Llama 3.3 70B.**

---

## 📸 What It Does

StudyBuddy is a real-time AI tutoring chat app that helps students learn Machine Learning, Deep Learning, and Computer Science concepts. Think of it as a senior peer who's always available, infinitely patient, and deeply knowledgeable.

**Key features:**
- 💬 **Conversational AI tutor** — powered by Meta's Llama 3.3 70B (via Cloudflare Workers AI)
- 🧠 **Persistent memory** — conversation history stored in Durable Objects (survives page refreshes)
- ⚡ **Edge-first** — runs on Cloudflare's global network, low latency worldwide
- 🎯 **ML-focused prompting** — system prompt tuned for teaching ML/CS concepts clearly
- 📱 **Responsive UI** — clean dark-themed chat interface, works on mobile

---

## 🏗️ Architecture

```
Browser  ──→  Cloudflare Worker (src/worker.js)
                │
                ├── GET  /          → Serves inline HTML/JS chat UI
                ├── POST /api/chat  → Forwards to Durable Object → Workers AI (Llama 3.3)
                ├── GET  /api/history → Load past conversation from DO storage
                └── DELETE /api/history → Clear session memory
                
Durable Object: ChatSession
  - Stores full conversation history per session (keyed by session ID)
  - Passes rolling history as context to each LLM request
  - Caps history at 20 turns to stay within context window

Workers AI: @cf/meta/llama-3.3-70b-instruct-fp8-fast
  - Inference at the edge, no external API keys needed
  - System prompt shapes the "StudyBuddy" tutor persona
```

---

## 🚀 Running Locally

### Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [Cloudflare account](https://dash.cloudflare.com/sign-up) (free tier works)
- Wrangler CLI

### 1. Clone & install

```bash
git clone https://github.com/YOUR_USERNAME/cf_ai_study_buddy.git
cd cf_ai_study_buddy
npm install
```

### 2. Authenticate with Cloudflare

```bash
npx wrangler login
```

### 3. Run locally (with Workers AI)

> **Important:** Workers AI requires a remote connection (`--remote` flag). Local-only mode won't have access to the AI model.

```bash
npx wrangler dev --remote
```

Then open: `http://localhost:8787`

You'll see the StudyBuddy chat UI. Type a question like:
- *"Explain how attention mechanisms work in transformers"*
- *"What's the difference between bagging and boosting?"*
- *"Help me understand why SMOTE helps with imbalanced datasets"*

---

## ☁️ Deploy to Production

```bash
npx wrangler deploy
```

Wrangler will output a live URL like:
```
https://cf-ai-study-buddy.YOUR_SUBDOMAIN.workers.dev
```

That's it — no servers, no containers, no config.

---

## 🧩 Component Breakdown

| Component | Technology | Purpose |
|---|---|---|
| **LLM** | Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) | Generates tutor responses |
| **Memory/State** | Durable Objects (`ChatSession` class) | Persists conversation history per session |
| **Workflow/Coordination** | Cloudflare Worker fetch handler | Routes requests, orchestrates DO ↔ AI calls |
| **User Interface** | HTML/CSS/JS (served inline from worker) | Chat UI with markdown rendering |
| **Session Identity** | `localStorage` (client-side) + `x-session-id` header | Ties browser tab to a Durable Object instance |

---

## 📁 Project Structure

```
cf_ai_study_buddy/
├── src/
│   └── worker.js         # Main worker + Durable Object + inline HTML UI
├── wrangler.toml         # Cloudflare config (AI binding, DO binding)
├── package.json
├── README.md             # This file
└── PROMPTS.md            # AI prompts used during development
```

---

## 💡 Design Decisions

**Why Durable Objects for memory?**
Durable Objects give each user session a single-instance JavaScript object with persistent KV storage. This means conversation history survives page refreshes and is globally consistent without any external database.

**Why serve UI from the Worker?**
Keeping everything in one Worker file makes deployment dead simple — one `wrangler deploy` and you're live. No separate Pages project needed.

**Why Llama 3.3 70B?**
It's the most capable open model available on Workers AI, and the `fp8-fast` variant balances quality with latency well for a tutoring use case.

---

## 🔧 Configuration

You can adjust these in `wrangler.toml`:

| Variable | Default | Description |
|---|---|---|
| `MAX_HISTORY` | `20` | Number of conversation turns to keep in memory |

To change the AI model, update the model string in `src/worker.js`:
```js
"@cf/meta/llama-3.3-70b-instruct-fp8-fast"  // current
"@cf/meta/llama-3.1-8b-instruct"             // faster, smaller
```

Available models: [Cloudflare Workers AI Model Catalog](https://developers.cloudflare.com/workers-ai/models/)

---

## 🤝 Built With

- [Cloudflare Workers](https://workers.cloudflare.com/)
- [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/)
- [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)
- Meta Llama 3.3 70B

---

*Built as part of a Cloudflare AI application assignment.*
