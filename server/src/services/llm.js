import { env } from '../config/env.js';

export const llmEnabled = () => Boolean(env.groq.apiKey && env.groq.model);

// Groq exposes an OpenAI-compatible chat completions endpoint.
export async function chat({ system, user, json = false, maxTokens = 400 }) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.groq.apiKey}` },
    body: JSON.stringify({
      model: env.groq.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.2,
      max_tokens: maxTokens,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const choice = data.choices?.[0];
  if (choice?.finish_reason === 'length') console.warn('Groq output hit max_tokens; consider raising it.');
  return (choice?.message?.content || '').trim();
}
