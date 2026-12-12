/** The always-on-top window exists in the web version only (Chrome / Edge). */
export const floatingSupported = false;

export interface FloatingLabels {
  title: string;
  phase: (phase: 'focus' | 'short' | 'long') => string;
  round: (n: number, total: number) => string;
  pause: string;
  resume: string;
  skip: string;
}

export async function openFloating(_labels: FloatingLabels, _taskTitle: () => string | null): Promise<boolean> {
  return false;
}
