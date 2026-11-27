// Shared Gemini->Groq rotation mechanism. Gemini is always tried first on
// every call (no sticky "currently active provider" state — Gemini's quota
// resets daily, so there's no reason to keep skipping it once it's hit).
// Groq is only tried when Gemini's failure is specifically a quota/rate
// limit error; any other Gemini error (network blip, bad response) is
// rethrown as-is so it isn't silently masked as a provider swap.

function isQuotaError(err) {
  if (err?.status === 429) return true;
  const msg = err?.message || '';
  return /429|quota|too many requests/i.test(msg);
}

/**
 * @param {() => Promise<T>} geminiCall
 * @param {() => Promise<T>} groqCall
 * @param {string} label - for logging, e.g. "classify" / "summarize"
 * @returns {Promise<T>} the result, unwrapped — use withGeminiFallbackTagged
 *   instead when the caller needs to know which provider actually answered.
 */
export async function withGeminiFallback(geminiCall, groqCall, label) {
  const { result } = await withGeminiFallbackTagged(geminiCall, groqCall, label);
  return result;
}

/**
 * Same rotation as withGeminiFallback, but also reports which provider
 * actually produced the result — for callers that persist a modelUsed
 * field and need it to be accurate rather than assumed.
 * @returns {Promise<{result: T, provider: 'gemini' | 'groq'}>}
 */
export async function withGeminiFallbackTagged(geminiCall, groqCall, label) {
  try {
    return { result: await geminiCall(), provider: 'gemini' };
  } catch (geminiError) {
    if (!isQuotaError(geminiError)) {
      throw geminiError;
    }
    console.warn(`[LLMRouter] Gemini quota exhausted for "${label}" (${geminiError.message}). Falling back to Groq.`);
    return { result: await groqCall(), provider: 'groq' };
  }
}
