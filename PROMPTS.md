# PROMPTS.md — AI Prompts Used During Development

This file documents the prompts I used when building `cf_ai_study_buddy` with AI assistance.
I'm a CS student learning to build on Cloudflare for the first time, so a lot of these prompts
are genuine questions I had as I worked through unfamiliar concepts.

---

## 1. Getting Started with Cloudflare Workers

**Prompt:**
> hey I want to build something on Cloudflare Workers but I've never used it before. I'm used to writing Node.js Express apps. what's the mental model I need to understand first? like what's different?

**What I was trying to do:** Understand the fundamental shift from a persistent server to an edge function. I kept trying to use `require` and global state like in Express, which doesn't work the same way.

---

## 2. Understanding Durable Objects

**Prompt:**
> ok so I get that Workers are stateless but I need to store conversation history for a chat app. I looked at Durable Objects but I don't fully get what they are. can you explain them like I'm someone who knows regular databases but not this?

**What I was trying to do:** I was confused because DO felt like a mix of a class, a database, and an actor. I needed someone to break down what "single-instance globally consistent object" actually means in practice before the API made sense.

---

## 3. Wiring Up the Durable Object to the Worker

**Prompt:**
> I'm trying to call my Durable Object from my main worker fetch handler but I keep getting errors. here's my code: [pasted broken code]. The error says "CHAT_SESSIONS is not defined". what am I missing?

**What I was trying to do:** I forgot that DO bindings need to be declared both in `wrangler.toml` and that the `env` object is where you access them. The error message wasn't obvious about this.

---

## 4. Calling Workers AI

**Prompt:**
> how do I call Workers AI from inside a Durable Object? the docs show calling it from the main worker but can I pass the env binding into a DO and use it there?

**What I was trying to do:** I wanted to keep the LLM call logic inside the DO so it could access history directly. Wasn't sure if env bindings were accessible inside DO fetch handlers.

---

## 5. System Prompt Design for a Tutor

**Prompt:**
> I'm building an AI study buddy for ML/CS students. help me write a system prompt that makes the model act like a knowledgeable senior peer — encouraging but not condescending, gives clear examples, checks understanding. the model is Llama 3.3 70B. what should I include?

**What I was trying to do:** I'd tried a basic "you are a helpful tutor" prompt but the responses were too generic and textbook-y. I wanted something more conversational and actually useful for learning.

---

## 6. Managing Conversation History (Context Window)

**Prompt:**
> how should I format the message history when I pass it to an LLM? like I'm storing it as [{user: "...", assistant: "..."}, ...] but the API expects [{role: "user", content: "..."}, {role: "assistant", content: "..."}]. what's the cleanest way to convert and also how many turns should I keep?

**What I was trying to do:** Understanding the mapping between my storage format and the API format. Also wanted advice on how many turns to keep before truncating — didn't want to blow the context window.

---

## 7. Simple Markdown Rendering in the Browser

**Prompt:**
> I want to render markdown in chat bubbles (bold, code blocks, bullet lists) but I don't want to add a whole dependency like marked.js. can you help me write a small regex-based markdown renderer in vanilla JS? just needs to handle the basics

**What I was trying to do:** Keeping the project dependency-free (no npm for the frontend). The LLM outputs markdown and it looked ugly without rendering.

---

## 8. Session Identity Without Auth

**Prompt:**
> my app doesn't have user login. I just need a way to tie a browser tab to a specific Durable Object instance so history persists across refreshes. what's the simplest way to do this without building a full auth system?

**What I was trying to do:** Implement lightweight "sessions" — I ended up using localStorage to generate and store a random session ID, then pass it as a custom request header.

---

## 9. Debugging "wrangler dev" vs "--remote"

**Prompt:**
> my Workers AI calls are failing locally with "unknown binding: AI". I have the binding in wrangler.toml. is this a config issue or am I missing something?

**What I was trying to do:** Hit this wall for a while before realising that Workers AI doesn't work with local simulation — you need `--remote`. Wrangler's error message wasn't clear about this.

---

## 10. Writing the README

**Prompt:**
> can you help me write a README for my Cloudflare Workers project? here's what it does: [described the app]. I want it to be clear enough that someone who knows JavaScript but hasn't used Cloudflare can follow the setup steps and actually get it running. also include an architecture section.

**What I was trying to do:** Good documentation is half the project. I wanted the README to be actually useful, not just a list of commands.

---

## 11. Tuning the UI Design

**Prompt:**
> I have a functional chat UI in HTML/CSS but it looks really generic. I want a dark theme that feels like a dev tool — clean, technical, maybe some subtle glow effects. I'm not a designer, can you help improve the CSS? I want it to look professional without being flashy

**What I was trying to do:** The app worked but felt unpolished. Spent time on this because UI is part of the experience.

---

## 12. Error Handling for AI Failures

**Prompt:**
> what's a good way to handle errors when the Workers AI call fails? like network issues, rate limits, model errors. I want to show the user a helpful message rather than just a broken state

**What I was trying to do:** Making the app resilient. AI APIs can fail for many reasons and I wanted the UX to degrade gracefully.

---

*These prompts represent my actual learning process while building this project. I used Claude (claude.ai) for most of these conversations.*
