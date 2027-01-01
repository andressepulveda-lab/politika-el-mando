export function speak(text: string, enabled: boolean) {
  if (!enabled || typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  utter.voice = voices.find((voice) => voice.lang.toLowerCase().startsWith("es-co"))
    ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("es"))
    ?? null;
  utter.lang = utter.voice?.lang ?? "es-CO";
  utter.rate = 0.96;
  window.speechSynthesis.speak(utter);
}

export function stopSpeak() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
}
