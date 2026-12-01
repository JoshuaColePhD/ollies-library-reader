export function readingStep(skill: string, sceneId?: string) {
  const name = skill.toLowerCase();
  if (name.includes('pacing')) return 'Track a repeated action and any pauses; explain how that pattern controls the speed and tension of the scene.';
  if (name.includes('setting')) return 'Name one physical detail in the setting, then connect it to the mood it creates.';
  if (name.includes('symbolism')) return 'Start with what the image literally shows, then point to the details that make a second meaning plausible.';
  if (name.includes('ambiguity')) return 'Set two plausible readings beside each other and match each to the wording that could support it; leave the uncertainty open.';
  if (name.includes('unreliable narrator')) return 'Separate what Montresor claims from what the passage lets you verify, then use that gap to shape your reading.';
  if (name.includes('dramatic irony')) return 'Compare what Montresor knows with what Fortunato appears to believe, then point to the words that create that gap.';
  if (name.includes('manipulation')) return 'Identify one tactic, then explain how it steers another character’s choice using a specific detail.';
  if (name.includes('planning') && sceneId === '5.1') return 'Notice the time jump and separate what Montresor explains from what he still leaves unexplained.';
  if (name.includes('planning')) return 'Identify what Montresor arranged beforehand, then explain what that preparation makes possible in this scene.';
  return 'Separate what the passage states from what you infer, then use one detail to support your reading.';
}

export function fallbackAcknowledgement(message: string) {
  if (/\b(boring|dull|tedious|slow)\b/i.test(message)) return 'The repeated action can feel slow.';
  if (/\b(confused|confusing|lost|stuck|do not understand|don.t understand)\b/i.test(message)) return 'Let’s make this simpler.';
  if (/\b(uncomfortable|upsetting|disturbing|scary)\b/i.test(message)) return 'That reaction makes sense.';
  return '';
}

export function bestTakeaway(takeaways: string[], message: string) {
  const words = message.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  return [...takeaways].sort((a, b) => {
    const score = (value: string) => words.reduce((total, word) => total + Number(value.toLowerCase().includes(word)), 0);
    return score(b) - score(a);
  })[0] ?? '';
}
