import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { Lang } from '../api/types';

const LOCALE_MAP: Record<Lang, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
};

let _isSpeaking = false;

/**
 * Speaks `text` using the device TTS engine (Web Speech Synthesis or native expo-speech).
 * - Maps our Lang code to a locale.
 * - Speaks sentence-by-sentence so the user can interrupt cleanly.
 */
export async function speakWithDeviceTts(
  text: string,
  lang: Lang | string,
  rate: number = 1.0
): Promise<void> {
  const locale = LOCALE_MAP[lang as Lang] ?? 'en-IN';
  _isSpeaking = true;

  // Web Implementation using browser window.speechSynthesis
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}

    const sentences = text.match(/[^.!?\n]+[.!?\n]*/g) ?? [text];
    for (const sentence of sentences) {
      if (!_isSpeaking) break;
      const trimmed = sentence.trim();
      if (!trimmed) continue;

      await new Promise<void>((resolve) => {
        try {
          const utterance = new SpeechSynthesisUtterance(trimmed);
          utterance.lang = locale;
          utterance.rate = Math.max(0.7, Math.min(1.6, rate));

          // Try finding a matching installed browser voice
          const voices = window.speechSynthesis.getVoices();
          if (voices && voices.length > 0) {
            const shortLang = locale.slice(0, 2);
            const foundVoice = voices.find((v) => v.lang.toLowerCase().startsWith(shortLang));
            if (foundVoice) {
              utterance.voice = foundVoice;
            }
          }

          utterance.onend = () => resolve();
          utterance.onerror = () => resolve();

          window.speechSynthesis.speak(utterance);
        } catch {
          resolve();
        }
      });
    }

    _isSpeaking = false;
    return;
  }

  // Native iOS / Android implementation
  const sentences = text.match(/[^.!?\n]+[.!?\n]*/g) ?? [text];

  for (const sentence of sentences) {
    if (!_isSpeaking) break;
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    await new Promise<void>((resolve) => {
      Speech.speak(trimmed, {
        language: locale,
        rate: Math.max(0.5, Math.min(2.0, rate)),
        onDone: resolve,
        onError: () => resolve(),
        onStopped: resolve,
      });
    });
  }

  _isSpeaking = false;
}

/**
 * Stop any in-progress device TTS speech.
 */
export function stopDeviceTts(): void {
  _isSpeaking = false;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
  try {
    Speech.stop();
  } catch {}
}

/**
 * Returns available device voices filtered by locale.
 */
export async function getAvailableDeviceVoices(lang: Lang): Promise<any[]> {
  const locale = LOCALE_MAP[lang];
  if (!locale) return [];

  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const all = window.speechSynthesis.getVoices();
    return all.filter((v) => v.lang === locale || v.lang.startsWith(lang + '-'));
  }

  try {
    const all = await Speech.getAvailableVoicesAsync();
    return all.filter((v) => v.language === locale || v.language.startsWith(lang + '-'));
  } catch {
    return [];
  }
}

/**
 * Check whether a device voice is available for the given language.
 */
export async function isDeviceVoiceAvailable(lang: Lang): Promise<boolean> {
  const voices = await getAvailableDeviceVoices(lang);
  return voices.length > 0;
}
