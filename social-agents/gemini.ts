import { GoogleGenAI } from "@google/genai";
import type { LLM } from "./types";

const TEXT_MODEL = process.env.SOCIAL_TEXT_MODEL || "gemini-2.5-flash";
const IMAGE_MODEL = process.env.SOCIAL_IMAGE_MODEL || "gemini-2.5-flash-image";

async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const wait = 1500 * 2 ** i;
      console.warn(`[gemini] ${label} failed (attempt ${i + 1}/${attempts}): ${(err as Error).message}`);
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw lastErr;
}

export function createGeminiLLM(apiKey = process.env.GEMINI_API_KEY): LLM {
  if (!apiKey) throw new Error("GEMINI_API_KEY is required to run the social agents.");
  const ai = new GoogleGenAI({ apiKey });

  return {
    async json<T>({ system, prompt, schema, temperature = 0.8 }: { system: string; prompt: string; schema: object; temperature?: number }) {
      return withRetry("json", async () => {
        const res = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            systemInstruction: system,
            temperature,
            responseMimeType: "application/json",
            responseJsonSchema: schema,
          },
        });
        const text = res.text;
        if (!text) throw new Error("Empty model response");
        return JSON.parse(text) as T;
      });
    },

    async image(prompt: string, aspectRatio: string) {
      try {
        return await withRetry(
          "image",
          async () => {
            const res = await ai.models.generateContent({
              model: IMAGE_MODEL,
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio } },
            });
            const parts = res.candidates?.[0]?.content?.parts || [];
            const img = parts.find((p) => p.inlineData?.data);
            if (!img?.inlineData?.data) throw new Error("No image returned");
            return {
              data: Buffer.from(img.inlineData.data, "base64"),
              mimeType: img.inlineData.mimeType || "image/png",
            };
          },
          2,
        );
      } catch (err) {
        // Images are nice-to-have: a post without one is still a usable draft.
        console.warn(`[gemini] image generation skipped: ${(err as Error).message}`);
        return null;
      }
    },
  };
}
