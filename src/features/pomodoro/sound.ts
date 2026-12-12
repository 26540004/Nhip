/**
 * Pomodoro sounds on iPhone/Android: the end of a phase is a Taptic pattern (and the scheduled
 * notification plays its sound when the app is in the background). Background sounds are
 * synthesised with Web Audio, so they are on the web version only for now.
 */
import * as Haptics from 'expo-haptics';
import type { AmbientSound } from './store';

export const ambientSupported = false;

export function playAmbient(_name: AmbientSound, _volume: number): void {}

export function setAmbientVolume(_volume: number): void {}

export function stopAmbient(): void {}

export function chime(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
