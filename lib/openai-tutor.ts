import { createOpenAI } from '@ai-sdk/openai';

// Server routes and offline evaluations only. Explicit provider objects bypass
// the AI SDK's Gateway routing for bare model strings.
export const tutorModelId = () => process.env.AI_MODEL?.trim() || 'gpt-6-luna';
export const tutorConfigured = () => process.env.AI_LIVE_ENABLED === 'true' && !!process.env.OPENAI_API_KEY?.trim();
export function tutorGeneration() {
  const provider = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return {
    model: provider.responses(tutorModelId()),
    // Brief passage-grounded replies need no extended reasoning budget.
    providerOptions: { openai: { store: false, reasoningEffort: 'none' as const } },
    maxOutputTokens: 300,
    maxRetries: 0,
  };
}
