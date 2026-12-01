import '../src/config/env.js';
import { chat, llmEnabled } from '../src/services/llm.js';

console.log('LLM enabled:', llmEnabled());
if (llmEnabled()) {
  try {
    const out = await chat({ system: 'You are concise.', user: 'Reply with the single word: ready', maxTokens: 300 });
    console.log('Groq replied:', JSON.stringify(out));
  } catch (e) {
    console.error('Groq error:', e.message);
  }
}