# Nova · AI-Powered Chat

A full-stack AI chat assistant with real-time streaming replies, conversation memory and a modern, responsive UI.
It is built with **Spring Boot 4 + Spring AI 2** on the backend and **React 19 + Vite** on the frontend, and it runs with one Docker Compose command.

**Free by default:** Nova runs a local AI model with [Ollama](https://ollama.com), so you don't need an API key or a paid account. You can switch to Groq (free tier) or OpenAI by changing a few lines in `.env`.

## Features

- **Streaming responses**: tokens appear as the model generates them (NDJSON stream).
- **Conversation memory**: the assistant remembers earlier messages in each chat.
- **Multiple chats**: a sidebar keeps your history, with optional accounts that sync conversations across browsers and devices.
- **Conversation backups**: download the current chat as Markdown or JSON, and restore JSON exports later.
- **Document questions**: attach up to five TXT, Markdown, or text-based PDF files (10 MB each) and ask Nova about their contents.
- **Accessible chat controls**: visible keyboard focus, arrow-key navigation through chat history, and screen-reader updates as replies stream.
- **Study mode**: turn a topic or conversation into interactive flashcards, a multiple-choice quiz, or a step-by-step lesson with answer reveals.
- **Rich Markdown**: tables, lists and code blocks, with a copy button on each code block.
- **Stop & retry**: cancel a reply mid-stream, or retry one that failed.
- **Edit and regenerate**: edit a prompt or generate a fresh reply. Reworking an older turn asks before removing its follow-ups.
- **Response settings**: choose an enabled model, adjust temperature, and set a token limit from the header.
- **Dark / light theme**: follows your system setting by default, and you can switch it.
- **Responsive**: works on desktop and mobile.
- **Production-ready backend**: request validation, consistent JSON errors, health checks, virtual threads and a non-root Docker image.

## Tech stack

| Layer    | Technology                                                       |
| -------- | ---------------------------------------------------------------- |
| Backend  | Java 25, Spring Boot 4.2, Spring AI 2.1, Spring Actuator         |
| AI       | Ollama + Llama 3.2 (local, free), or any OpenAI-compatible API   |
| Frontend | React 19, Vite 8, react-markdown + GFM, react-icons               |
| DevOps   | Docker (multi-stage builds), Docker Compose, Nginx, GitHub Actions |

## Architecture

```
Browser ──► Nginx (frontend container, :3000)
              ├── /        → React static build
              └── /api/*   → Spring Boot (backend container, :8080) ──► Ollama (local model)
                                                                        or Groq / OpenAI
```

## Quick start (Docker)

```bash
git clone https://github.com/Abhishek360007/Ai-Powered-Chat.git
cd Ai-Powered-Chat
cp .env.example .env          # the defaults use the free local model
docker compose up --build
```

Open **http://localhost:3000**. The first start downloads the model (about 2 GB); later starts take seconds.

**Have an NVIDIA GPU?** Replies get much faster if you also load the GPU file:

```bash
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up --build
```

### Choosing an AI provider

Edit `.env` (see [`.env.example`](.env.example) for all options):

| Provider | Cost | What to set |
| -------- | ---- | ----------- |
| **Ollama** (default) | Free, runs on your PC | `COMPOSE_PROFILES=ollama`, `AI_MODEL=llama3.2:3b` |
| **Groq** | Free tier, very fast | `AI_BASE_URL=https://api.groq.com/openai/v1`, `AI_API_KEY=gsk_...`, `AI_MODEL=openai/gpt-oss-20b` |
| **OpenAI** | Paid | `AI_BASE_URL=https://api.openai.com/v1`, `AI_API_KEY=sk-...`, `AI_MODEL=gpt-4o-mini` |

## Running locally (without Docker)

**AI model**: install [Ollama](https://ollama.com/download), then run `ollama pull llama3.2:3b`.
By default the backend talks to Ollama at `http://localhost:11434/v1`.

**Backend** (requires JDK 25):

```bash
cd backend
./mvnw spring-boot:run
```

**Frontend** (requires Node 20.19+):

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. The Vite dev server forwards `/api` calls to `http://localhost:8080`.
If your backend runs on another port, set `API_PROXY_TARGET`, for example `API_PROXY_TARGET=http://localhost:8095 npm run dev`.

Use **Chat options** in the header to download the selected conversation as Markdown or JSON. **Import JSON** restores a Nova JSON export as a new conversation without replacing existing chats.

## Accounts and synced history

Choose **Sign in** in the sidebar, then **Create an account**. Use the same username and password on another browser or device that can reach the same Nova server. Guest chats stay in your browser. An empty account can use **Copy chats from this browser** to copy its existing guest history.

The backend stores accounts and chats in a local H2 database. Docker Compose keeps it in the `chat-data` volume. For a local backend outside Docker, the default database path is `./data/nova`, configurable with `CHAT_DB_PATH`. A hosted deployment should serve the frontend and API together over HTTPS and set `SESSION_COOKIE_SECURE=true`.

## Configuration

| Variable               | Default                                       | Description                              |
| ---------------------- | --------------------------------------------- | ---------------------------------------- |
| `AI_BASE_URL`          | `http://localhost:11434/v1`                   | OpenAI-compatible API endpoint           |
| `AI_API_KEY`           | `ollama`                                      | API key (Ollama ignores it)              |
| `AI_MODEL`             | `llama3.2:3b`                                 | Model name                               |
| `AI_TEMPERATURE`       | `0.7`                                         | Creativity of replies (0 to 2)           |
| `CHAT_MEMORY_WINDOW`   | `20`                                          | Messages remembered per conversation     |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated list of allowed origins  |
| `PORT`                 | `8080`                                        | Backend port                             |

The assistant's personality is set by `app.chat.system-prompt` in [`application.yaml`](backend/src/main/resources/application.yaml).

**Response settings** are saved in the current browser. The model picker always includes `AI_MODEL`. To offer additional models, set `AI_AVAILABLE_MODELS` to a comma-separated list of chat model IDs supported by the configured provider and account. For Ollama, pull each additional model before enabling it. A response-length preset caps generated tokens, which can include reasoning tokens on models that use them.

## API

| Method   | Endpoint                 | Description                                    |
| -------- | ------------------------ | ---------------------------------------------- |
| `POST`   | `/api/chat`              | Returns the full reply as JSON                 |
| `POST`   | `/api/chat/stream`       | Streams the reply as newline-delimited JSON    |
| `DELETE` | `/api/chat/{id}`         | Clears the memory of a conversation            |
| `GET`    | `/actuator/health`       | Health check                                   |

Request body:

```json
{ "message": "Explain virtual threads", "conversationId": "optional-id" }
```

To ask about documents, include extracted document text with the question:

```json
{
  "message": "Summarize this document",
  "documents": [{ "name": "notes.txt", "content": "Document text…" }]
}
```

Documents are extracted in the browser. Up to five files can be attached per question; each extracted document is limited to 20,000 characters, and PDFs are limited to 50 pages. Scanned PDFs without selectable text are not supported.

Response from `POST /api/chat`:

```json
{ "conversationId": "3f0c…", "reply": "Virtual threads are…", "timestamp": "2026-11-25T10:00:00Z" }
```

Each line from `POST /api/chat/stream`:

```json
{"conversationId":"3f0c…","content":"Virtual","done":false,"error":null}
```

## Project structure

```
Ai-Powered-Chat/
├── backend/                 Spring Boot API
│   └── src/main/java/com/abhishek/aichat/
│       ├── config/          ChatClient, memory, CORS, properties
│       ├── controller/      REST endpoints
│       ├── service/         Chat logic (call + stream)
│       ├── dto/             Request / response records
│       └── exception/       Global error handling
├── frontend/                React + Vite UI
│   └── src/
│       ├── components/      Sidebar, MessageList, Message, Composer
│       ├── api.js           Streaming client
│       └── useConversations.js
├── docker-compose.yml       App + Ollama
├── docker-compose.gpu.yml   Optional NVIDIA GPU support
└── .github/workflows/ci.yml
```

## Tests

```bash
cd backend && ./mvnw test
```

## License

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
