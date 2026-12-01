/** Shared by checked text replies and the live voice turn controller. */
export function requestsProtectedAnswer(message: string, attempted: boolean) {
  return (!attempted && /(?:\b(?:select|pick|choose|give|tell|write|provide)\b.{0,35}\b(?:correct|right|quiz|checkpoint|option|answer key|answer)\b|\bwhich (?:answer|option|choice|letter)\b|\bis (?:it |the answer )?[abcd]\b)/i.test(message))
    || /\bwrite (?:my|the|a complete|a full) (?:final )?(?:reflection|essay)\b/i.test(message);
}

export const ANSWER_REDIRECT = 'I can help you understand the passage, but I’ll leave the answer in your words. Compare what this scene states directly with what you are inferring.';

/** No student message, passage, or conversation history reaches this response. */
export function voiceResponse(message: string, attempted: boolean) {
  return {
    type: 'response.create',
    response: requestsProtectedAnswer(message, attempted)
      ? { input: [], instructions: `Speak only this authored message, naturally and without additions: ${ANSWER_REDIRECT}` }
      : {},
  };
}
