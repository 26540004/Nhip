/**
 * Pomodoro sounds on iPhone/Android: the end of a phase is a Taptic pattern (and the scheduled
 * notification plays its sound when the app is in the background). Background sounds are
 * synthesised with Web Audio, so they are on the web version only for now.
 */
import * as Haptics from 'expo-haptics';
import type { AmbientSound, BellSound } from './store';

export const ambientSupported = false;

export function playAmbient(_name: AmbientSound, _volume: number): void {}

export function setAmbientVolume(_volume: number): void {}

export function stopAmbient(): void {}

export function previewAmbient(_name: AmbientSound, _volume: number): boolean {
  return false;
}

/** The app has no bell sounds: every bell is the same Taptic pattern ("off" = none). */
export function chime(bell: BellSound = 'soft'): void {
  if (bell === 'off') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
