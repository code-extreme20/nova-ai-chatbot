import { GoogleGenAI } from "@google/genai";

function getClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("AI is not configured. Add GEMINI_API_KEY to backend/.env.");
  }
  if (!process.env.GEMINI_MODEL) {
    throw new Error("GEMINI_MODEL is missing. Add a model currently available to your API key in backend/.env.");
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

function buildContents(history, userMessage) {
  // Shorter context reduces input tokens and usually improves latency.
  const context = history.slice(-8).map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }]
  }));
  return [...context, { role: "user", parts: [{ text: userMessage }] }];
}

const config = {
  systemInstruction:
    "You are Nova, a helpful AI assistant. Answer clearly and directly. Keep the default answer concise; use more detail only when asked. Use Markdown when useful.",
  temperature: 0.5,
  maxOutputTokens: 1024
};

export async function generateReply(history, userMessage) {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL,
    contents: buildContents(history, userMessage),
    config
  });
  const answer = response.text?.trim();
  if (!answer) throw new Error("The AI returned an empty response. Please try again.");
  return answer;
}

// Stream text as soon as Gemini produces it, instead of waiting for the
// entire answer before updating the chat UI.
export async function* streamReply(history, userMessage) {
  const ai = getClient();
  const stream = await ai.models.generateContentStream({
    model: process.env.GEMINI_MODEL,
    contents: buildContents(history, userMessage),
    config
  });

  for await (const chunk of stream) {
    const text = chunk.text;
    if (text) yield text;
  }
}
