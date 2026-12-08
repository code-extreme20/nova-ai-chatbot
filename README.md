# Nova AI — Full-Stack AI Chatbot

A full-stack AI chatbot starter built from the supplied project brief.

## Stack
- Frontend: Next.js App Router, React, Tailwind CSS, Lucide React
- Backend: Node.js, Express, MongoDB/Mongoose
- Authentication: JWT + bcrypt
- AI: Gemini API through the official `@google/genai` SDK (server-side only)
- Realtime: Socket.IO

## Requirements
- Node.js 22+
- MongoDB local or Atlas
- Gemini API key from Google AI Studio

## Run locally

### 1. Backend
```bash
cd backend
copy .env.example .env
npm install
```
Add `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, and `GEMINI_API_KEY` to `backend/.env`, then:
```bash
npm run dev
```
Backend runs at `http://localhost:5000`.

### 2. Frontend
Open another terminal:
```bash
cd frontend
copy .env.local.example .env.local
npm install
npm run dev
```
Open `http://localhost:3000`.

## Important setup
1. Create a Gemini API key in Google AI Studio and put it only in `backend/.env`.
2. Never put the Gemini key in a `NEXT_PUBLIC_` variable or frontend code.
3. For MongoDB Atlas, use your own connection string and allow your current IP in Atlas Network Access.
4. Register the first account through the app. To grant admin access, update that user's `role` to `admin` in MongoDB.

## Included
- Signup/login with JWT
- Protected chat API
- Create, list, rename and delete conversations
- Gemini-powered responses with persisted messages
- Socket.IO event for new assistant responses
- Dark/light theme preference
- User settings and assistant name
- Response feedback
- Admin overview endpoint and dashboard page
- Rate limiting, validation, CORS, helmet and centralized errors

## Notes
- Real AI responses require a valid Gemini API key and available API quota.
- Socket.IO broadcasts a completion event to the authenticated user's room; message persistence and chat requests use REST for reliable recovery.
- Admin analytics are available only to users whose MongoDB `role` is `admin`.


## Faster chat responses
The chat UI now streams generated text as soon as the model returns chunks, rather than waiting for the complete answer. The prompt uses a shorter recent-history window and a 1,024-token output cap to reduce typical latency. This improves perceived speed, but no client can guarantee a complete AI answer in under five seconds: provider load, network latency, quota, and answer length still matter.

Keep `GEMINI_MODEL` set to a model currently available to your Google AI Studio API key. The app intentionally does not force a model ID, because availability and free-tier access vary by project.
