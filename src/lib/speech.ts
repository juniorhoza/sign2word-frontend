// Text to speech with the browser's built-in Web Speech API.
export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, opts: { voiceURI?: string; rate?: number; interrupt?: boolean } = {}) {
  if (!speechSupported() || !text.trim()) return;
  const synth = window.speechSynthesis;
  if (opts.interrupt) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = opts.rate ?? 1;
  if (opts.voiceURI) {
    const v = synth.getVoices().find((v) => v.voiceURI === opts.voiceURI);
    if (v) u.voice = v;
  }
  synth.speak(u);
}

// Single letters read better as their own names ("bee", not "b").
export function spokenForm(token: string): string {
  return token.length === 1 && /[A-Z]/.test(token) ? token.toLowerCase() : token;
}
