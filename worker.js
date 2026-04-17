/**
 * cf_ai_study_buddy - Main Worker Entry Point
 *
 * Architecture:
 *  - Workers AI (Llama 3.3 70B) for LLM inference
 *  - Durable Objects (ChatSession) for persistent per-user conversation memory
 *  - Fetch handler routes: GET / (UI), POST /api/chat, GET /api/history, DELETE /api/history
 */

// ─── Durable Object: ChatSession ───────────────────────────────────────────
export class ChatSession {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.storage = state.storage;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/history") {
      const history = (await this.storage.get("history")) || [];
      return Response.json({ history });
    }

    if (request.method === "DELETE" && url.pathname === "/history") {
      await this.storage.delete("history");
      return Response.json({ ok: true });
    }

    if (request.method === "POST" && url.pathname === "/chat") {
      const { userMessage } = await request.json();

      // Load existing history (max MAX_HISTORY turns to keep context window sane)
      let history = (await this.storage.get("history")) || [];
      const MAX = parseInt(this.env.MAX_HISTORY || "20");

      // Build messages array for LLM
      const systemPrompt = `You are StudyBuddy — a friendly, knowledgeable AI tutor specialising in Machine Learning, Deep Learning, Computer Science fundamentals, and software engineering.

Your personality:
- Encouraging and patient, like a senior peer who genuinely wants you to understand
- You break down complex topics step-by-step with analogies and examples
- You ask follow-up questions to check understanding
- You celebrate "aha!" moments
- You use emojis sparingly but effectively 🎯
- You prefer concrete examples over abstract definitions
- When relevant, you suggest mini coding exercises or thought experiments

Formatting rules:
- Use markdown: **bold** for key terms, \`code\` for code snippets, bullet lists for steps
- Keep responses concise but complete — no padding
- If explaining math, write it clearly in plain text (e.g., "loss = sum of (y_hat - y)^2")

You remember the entire conversation history provided.`;

      const messages = [
        ...history.map((h) => [
          { role: "user", content: h.user },
          { role: "assistant", content: h.assistant },
        ]).flat(),
        { role: "user", content: userMessage },
      ];

      // Call Workers AI
      let assistantReply = "";
      try {
        const aiResponse = await this.env.AI.run(
          "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
          {
            system: systemPrompt,
            messages,
            max_tokens: 1024,
            temperature: 0.7,
          }
        );
        assistantReply =
          aiResponse?.response ||
          aiResponse?.result?.response ||
          "Sorry, I couldn't generate a response. Please try again.";
      } catch (err) {
        assistantReply = `⚠️ AI Error: ${err.message}. Make sure you're running with \`wrangler dev --remote\` so Workers AI is available.`;
      }

      // Persist turn to history
      history.push({ user: userMessage, assistant: assistantReply, ts: Date.now() });
      if (history.length > MAX) history = history.slice(-MAX);
      await this.storage.put("history", history);

      return Response.json({ reply: assistantReply });
    }

    return new Response("Not Found", { status: 404 });
  }
}

// ─── Main Fetch Handler ──────────────────────────────────────────────────────
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // CORS headers for local dev
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // Helper to get or create a Durable Object stub per session
    function getSessionStub(sessionId) {
      const id = env.CHAT_SESSIONS.idFromName(sessionId);
      return env.CHAT_SESSIONS.get(id);
    }

    // ── API Routes ──────────────────────────────────────────────────────────

    if (url.pathname.startsWith("/api/")) {
      // Read session from cookie or header (simple approach)
      const sessionId =
        request.headers.get("x-session-id") ||
        getCookieValue(request.headers.get("cookie") || "", "session_id") ||
        "default-session";

      const stub = getSessionStub(sessionId);

      // Forward to Durable Object
      const doUrl = new URL(request.url);
      doUrl.pathname = url.pathname.replace("/api", "");

      const doRequest = new Request(doUrl.toString(), {
        method: request.method,
        headers: request.headers,
        body: request.body,
      });

      const doResponse = await stub.fetch(doRequest);
      const body = await doResponse.text();

      return new Response(body, {
        status: doResponse.status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      });
    }

    // ── Serve Frontend ──────────────────────────────────────────────────────
    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(getHTML(), {
        headers: { "Content-Type": "text/html;charset=UTF-8" },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function getCookieValue(cookieStr, name) {
  const match = cookieStr.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

// ─── Inline HTML UI ──────────────────────────────────────────────────────────
function getHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>StudyBuddy · AI Tutor</title>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet"/>
<style>
  :root {
    --bg: #0d0f14;
    --surface: #13161e;
    --surface2: #1a1e2a;
    --border: #252a38;
    --accent: #6ee7b7;
    --accent2: #818cf8;
    --accent3: #f472b6;
    --text: #e2e8f0;
    --muted: #64748b;
    --user-bubble: #1e2a45;
    --ai-bubble: #131c14;
    --font: 'Sora', sans-serif;
    --mono: 'JetBrains Mono', monospace;
    --radius: 16px;
    --radius-sm: 8px;
  }

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: var(--font);
    background: var(--bg);
    color: var(--text);
    height: 100dvh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  /* Animated background */
  body::before {
    content: '';
    position: fixed; inset: 0; z-index: 0;
    background:
      radial-gradient(ellipse 60% 40% at 10% 10%, rgba(110,231,183,0.07) 0%, transparent 60%),
      radial-gradient(ellipse 50% 50% at 90% 80%, rgba(129,140,248,0.07) 0%, transparent 60%),
      radial-gradient(ellipse 40% 30% at 50% 50%, rgba(244,114,182,0.04) 0%, transparent 60%);
    pointer-events: none;
  }

  /* Header */
  header {
    position: relative; z-index: 10;
    display: flex; align-items: center; justify-content: space-between;
    padding: 14px 24px;
    background: rgba(19,22,30,0.9);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }

  .logo {
    display: flex; align-items: center; gap: 10px;
  }

  .logo-icon {
    width: 36px; height: 36px;
    background: linear-gradient(135deg, var(--accent), var(--accent2));
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    font-size: 18px;
  }

  .logo-text {
    font-size: 1.1rem; font-weight: 700;
    background: linear-gradient(90deg, var(--accent), var(--accent2));
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .logo-sub {
    font-size: 0.65rem; color: var(--muted); font-weight: 400;
    display: block; margin-top: -3px;
    -webkit-text-fill-color: var(--muted);
  }

  .header-right {
    display: flex; align-items: center; gap: 10px;
  }

  .pill {
    font-size: 0.7rem; font-family: var(--mono);
    padding: 4px 10px; border-radius: 20px;
    background: rgba(110,231,183,0.1);
    color: var(--accent); border: 1px solid rgba(110,231,183,0.2);
    display: flex; align-items: center; gap: 5px;
  }

  .pill::before {
    content: ''; width: 6px; height: 6px;
    border-radius: 50%; background: var(--accent);
    animation: pulse 2s infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.8); }
  }

  .btn-clear {
    background: none; border: 1px solid var(--border);
    color: var(--muted); padding: 6px 12px; border-radius: var(--radius-sm);
    font-family: var(--font); font-size: 0.75rem; cursor: pointer;
    transition: all 0.2s;
  }
  .btn-clear:hover { border-color: var(--accent3); color: var(--accent3); }

  /* Chat area */
  #chat-area {
    flex: 1; overflow-y: auto; overflow-x: hidden;
    position: relative; z-index: 1;
    padding: 24px 16px;
    scroll-behavior: smooth;
  }

  #chat-area::-webkit-scrollbar { width: 4px; }
  #chat-area::-webkit-scrollbar-track { background: transparent; }
  #chat-area::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px; }

  .messages-inner {
    max-width: 780px; margin: 0 auto;
    display: flex; flex-direction: column; gap: 20px;
  }

  /* Welcome */
  .welcome {
    text-align: center; padding: 40px 20px;
    animation: fadeUp 0.5s ease both;
  }

  .welcome h1 {
    font-size: 2rem; font-weight: 700; margin-bottom: 8px;
    background: linear-gradient(90deg, var(--accent), var(--accent2), var(--accent3));
    -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .welcome p { color: var(--muted); font-size: 0.95rem; margin-bottom: 28px; }

  .suggestions {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 10px; max-width: 600px; margin: 0 auto;
  }

  .suggestion {
    background: var(--surface); border: 1px solid var(--border);
    border-radius: var(--radius); padding: 14px 16px;
    cursor: pointer; text-align: left;
    transition: all 0.25s; font-size: 0.82rem; color: var(--text);
    font-family: var(--font);
  }

  .suggestion:hover {
    border-color: var(--accent2);
    background: rgba(129,140,248,0.08);
    transform: translateY(-2px);
  }

  .suggestion .s-icon { font-size: 1.2rem; margin-bottom: 6px; display: block; }
  .suggestion .s-text { color: var(--muted); font-size: 0.75rem; margin-top: 2px; }

  /* Message bubbles */
  .message {
    display: flex; gap: 12px;
    animation: fadeUp 0.35s ease both;
  }

  @keyframes fadeUp {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .message.user { flex-direction: row-reverse; }

  .avatar {
    width: 34px; height: 34px; border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    font-size: 16px; flex-shrink: 0; margin-top: 2px;
  }

  .avatar.ai { background: linear-gradient(135deg, #1a2e1a, #0d1f0d); border: 1px solid rgba(110,231,183,0.3); }
  .avatar.user { background: linear-gradient(135deg, #1a1e3a, #0d1120); border: 1px solid rgba(129,140,248,0.3); }

  .bubble {
    max-width: 75%;
    padding: 14px 18px;
    border-radius: var(--radius);
    font-size: 0.9rem;
    line-height: 1.7;
  }

  .message.ai .bubble {
    background: var(--ai-bubble);
    border: 1px solid rgba(110,231,183,0.15);
    border-top-left-radius: 4px;
    color: var(--text);
  }

  .message.user .bubble {
    background: var(--user-bubble);
    border: 1px solid rgba(129,140,248,0.2);
    border-top-right-radius: 4px;
    color: var(--text);
  }

  /* Markdown-like styling inside bubbles */
  .bubble strong { color: var(--accent); font-weight: 600; }
  .bubble code {
    font-family: var(--mono); font-size: 0.82rem;
    background: rgba(255,255,255,0.07); padding: 2px 6px;
    border-radius: 4px; color: var(--accent2);
  }
  .bubble pre {
    background: rgba(0,0,0,0.3); border: 1px solid var(--border);
    border-radius: var(--radius-sm); padding: 14px;
    overflow-x: auto; margin: 10px 0;
    font-family: var(--mono); font-size: 0.8rem;
    color: var(--accent);
  }
  .bubble ul, .bubble ol { padding-left: 20px; margin: 8px 0; }
  .bubble li { margin: 4px 0; color: var(--text); }
  .bubble h1,.bubble h2,.bubble h3 { color: var(--accent2); margin: 12px 0 6px; font-size: 1rem; }
  .bubble p { margin-bottom: 8px; }
  .bubble p:last-child { margin-bottom: 0; }

  .timestamp {
    font-size: 0.65rem; color: var(--muted);
    margin-top: 4px;
    font-family: var(--mono);
  }
  .message.user .timestamp { text-align: right; }

  /* Typing indicator */
  .typing-indicator {
    display: flex; gap: 5px; align-items: center;
    padding: 14px 18px;
    background: var(--ai-bubble);
    border: 1px solid rgba(110,231,183,0.15);
    border-radius: var(--radius); border-top-left-radius: 4px;
    max-width: 80px;
  }

  .typing-dot {
    width: 7px; height: 7px; border-radius: 50%;
    background: var(--accent);
    animation: typingBounce 1.2s infinite ease-in-out;
  }
  .typing-dot:nth-child(2) { animation-delay: 0.2s; background: var(--accent2); }
  .typing-dot:nth-child(3) { animation-delay: 0.4s; background: var(--accent3); }

  @keyframes typingBounce {
    0%, 80%, 100% { transform: translateY(0); opacity: 0.5; }
    40% { transform: translateY(-6px); opacity: 1; }
  }

  /* Input area */
  .input-area {
    position: relative; z-index: 10;
    background: rgba(19,22,30,0.95);
    backdrop-filter: blur(12px);
    border-top: 1px solid var(--border);
    padding: 16px;
  }

  .input-inner {
    max-width: 780px; margin: 0 auto;
    display: flex; gap: 10px; align-items: flex-end;
  }

  .input-wrapper {
    flex: 1;
    background: var(--surface2);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    transition: border-color 0.2s;
    position: relative;
  }

  .input-wrapper:focus-within { border-color: var(--accent2); }

  #user-input {
    width: 100%;
    background: none;
    border: none; outline: none;
    color: var(--text);
    font-family: var(--font); font-size: 0.9rem;
    padding: 14px 16px;
    resize: none;
    max-height: 160px; min-height: 52px;
    line-height: 1.5;
  }

  #user-input::placeholder { color: var(--muted); }

  .char-count {
    position: absolute; bottom: 8px; right: 12px;
    font-size: 0.65rem; color: var(--muted); font-family: var(--mono);
  }

  .send-btn {
    width: 52px; height: 52px;
    background: linear-gradient(135deg, var(--accent), var(--accent2));
    border: none; border-radius: 14px;
    cursor: pointer; display: flex; align-items: center; justify-content: center;
    transition: all 0.2s; flex-shrink: 0;
    font-size: 20px;
  }

  .send-btn:hover { transform: scale(1.05); box-shadow: 0 4px 20px rgba(110,231,183,0.3); }
  .send-btn:active { transform: scale(0.97); }
  .send-btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }

  .input-hint {
    text-align: center; font-size: 0.68rem; color: var(--muted);
    margin-top: 8px;
  }
  .input-hint kbd {
    background: var(--surface2); border: 1px solid var(--border);
    border-radius: 4px; padding: 1px 5px; font-family: var(--mono);
    font-size: 0.65rem;
  }

  @media (max-width: 600px) {
    header { padding: 12px 16px; }
    .logo-text { font-size: 0.95rem; }
    .pill { display: none; }
    .bubble { max-width: 90%; font-size: 0.85rem; }
    .welcome h1 { font-size: 1.5rem; }
  }
</style>
</head>
<body>

<header>
  <div class="logo">
    <div class="logo-icon">🧠</div>
    <div>
      <span class="logo-text">StudyBuddy<span class="logo-sub">Powered by Llama 3.3 · Cloudflare Workers AI</span></span>
    </div>
  </div>
  <div class="header-right">
    <div class="pill">Live</div>
    <button class="btn-clear" onclick="clearHistory()">Clear chat</button>
  </div>
</header>

<div id="chat-area">
  <div class="messages-inner" id="messages">
    <div class="welcome" id="welcome">
      <h1>Hey there, learner! 👋</h1>
      <p>I'm your AI study companion. Ask me anything about ML, CS, coding, or career advice.</p>
      <div class="suggestions">
        <button class="suggestion" onclick="sendSuggestion(this)">
          <span class="s-icon">⚡</span>
          Explain backpropagation
          <div class="s-text">with a simple example</div>
        </button>
        <button class="suggestion" onclick="sendSuggestion(this)">
          <span class="s-icon">🌲</span>
          XGBoost vs Random Forest
          <div class="s-text">when to use which?</div>
        </button>
        <button class="suggestion" onclick="sendSuggestion(this)">
          <span class="s-icon">🔍</span>
          What is SHAP?
          <div class="s-text">model explainability basics</div>
        </button>
        <button class="suggestion" onclick="sendSuggestion(this)">
          <span class="s-icon">🤖</span>
          How do Transformers work?
          <div class="s-text">attention mechanism explained</div>
        </button>
        <button class="suggestion" onclick="sendSuggestion(this)">
          <span class="s-icon">📊</span>
          Handle imbalanced datasets
          <div class="s-text">SMOTE and other techniques</div>
        </button>
        <button class="suggestion" onclick="sendSuggestion(this)">
          <span class="s-icon">🎯</span>
          Crack ML interviews
          <div class="s-text">common questions & tips</div>
        </button>
      </div>
    </div>
  </div>
</div>

<div class="input-area">
  <div class="input-inner">
    <div class="input-wrapper">
      <textarea
        id="user-input"
        placeholder="Ask anything — ML, code, concepts, career..."
        rows="1"
        maxlength="2000"
      ></textarea>
      <span class="char-count" id="char-count">0/2000</span>
    </div>
    <button class="send-btn" id="send-btn" onclick="sendMessage()" title="Send">
      ➤
    </button>
  </div>
  <div class="input-hint">
    Press <kbd>Enter</kbd> to send · <kbd>Shift+Enter</kbd> for new line
  </div>
</div>

<script>
// ── Session ID (persisted in localStorage for tab consistency) ───────────────
const SESSION_ID = (() => {
  let id = localStorage.getItem('sb_session');
  if (!id) { id = 'sb_' + Math.random().toString(36).slice(2, 11); localStorage.setItem('sb_session', id); }
  return id;
})();

// ── Markdown-lite renderer ───────────────────────────────────────────────────
function renderMarkdown(text) {
  return text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    // code blocks
    .replace(/\`\`\`[\w]*\\n?([\s\S]*?)\`\`\`/g, '<pre><code>$1</code></pre>')
    // inline code
    .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
    // bold
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // italic
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // headings
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // unordered list
    .replace(/^[*-] (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>')
    // numbered list
    .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
    // line breaks to paragraphs
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br/>')
    .replace(/^(.+)$/, '<p>$1</p>');
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── Render a message bubble ──────────────────────────────────────────────────
function appendMessage(role, content, ts) {
  const welcome = document.getElementById('welcome');
  if (welcome) welcome.remove();

  const container = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'message ' + role;

  const isAI = role === 'ai';

  div.innerHTML = \`
    <div class="avatar \${role}">\${isAI ? '🧠' : '👤'}</div>
    <div>
      <div class="bubble">\${isAI ? renderMarkdown(content) : escapeHtml(content)}</div>
      <div class="timestamp">\${formatTime(ts || Date.now())}</div>
    </div>
  \`;

  container.appendChild(div);
  div.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

function escapeHtml(t) {
  return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── Typing indicator ─────────────────────────────────────────────────────────
let typingEl = null;
function showTyping() {
  const welcome = document.getElementById('welcome');
  if (welcome) welcome.remove();

  const container = document.getElementById('messages');
  typingEl = document.createElement('div');
  typingEl.className = 'message ai';
  typingEl.id = 'typing';
  typingEl.innerHTML = \`
    <div class="avatar ai">🧠</div>
    <div class="typing-indicator">
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
    </div>
  \`;
  container.appendChild(typingEl);
  typingEl.scrollIntoView({ behavior: 'smooth', block: 'end' });
}
function hideTyping() {
  const el = document.getElementById('typing');
  if (el) el.remove();
}

// ── Send message ─────────────────────────────────────────────────────────────
let isLoading = false;

async function sendMessage(overrideText) {
  if (isLoading) return;
  const input = document.getElementById('user-input');
  const userMessage = (overrideText || input.value).trim();
  if (!userMessage) return;

  input.value = '';
  input.style.height = 'auto';
  document.getElementById('char-count').textContent = '0/2000';
  document.getElementById('send-btn').disabled = true;
  isLoading = true;

  appendMessage('user', userMessage, Date.now());
  showTyping();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session-id': SESSION_ID,
      },
      body: JSON.stringify({ userMessage }),
    });

    const data = await res.json();
    hideTyping();
    appendMessage('ai', data.reply || 'No response received.', Date.now());
  } catch (err) {
    hideTyping();
    appendMessage('ai', \`⚠️ Connection error: \${err.message}. Is the worker running?\`, Date.now());
  } finally {
    isLoading = false;
    document.getElementById('send-btn').disabled = false;
    input.focus();
  }
}

function sendSuggestion(btn) {
  const text = btn.querySelector('.s-icon').nextSibling.textContent.trim();
  sendMessage(text);
}

// ── Load history on page load ────────────────────────────────────────────────
async function loadHistory() {
  try {
    const res = await fetch('/api/history', {
      headers: { 'x-session-id': SESSION_ID }
    });
    const data = await res.json();
    if (data.history && data.history.length > 0) {
      data.history.forEach(turn => {
        appendMessage('user', turn.user, turn.ts);
        appendMessage('ai', turn.assistant, turn.ts);
      });
    }
  } catch (e) { /* offline or not deployed */ }
}

async function clearHistory() {
  try {
    await fetch('/api/history', {
      method: 'DELETE',
      headers: { 'x-session-id': SESSION_ID }
    });
  } catch (e) {}
  document.getElementById('messages').innerHTML = \`
    <div class="welcome" id="welcome">
      <h1>Chat cleared ✨</h1>
      <p>Fresh start! What do you want to learn today?</p>
    </div>
  \`;
}

// ── Textarea auto-resize & Enter to send ────────────────────────────────────
const inputEl = document.getElementById('user-input');
inputEl.addEventListener('input', () => {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + 'px';
  document.getElementById('char-count').textContent = inputEl.value.length + '/2000';
});

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// ── Init ─────────────────────────────────────────────────────────────────────
loadHistory();
inputEl.focus();
</script>
</body>
</html>`;
}
