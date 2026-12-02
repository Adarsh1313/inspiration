// When to nudge "take a note" on a YouTube video. Pure, so it is tested.
export const NUDGE_AFTER_S = 60; // seconds actually played, not page time

export type NudgeState = { playedS: number; shown: boolean; dismissed: boolean; noted: boolean; hasNotes: boolean | null };

/** Once per video, after a minute of real playback, never if the video already has notes or you said "not this one". */
export function shouldNudge(s: NudgeState): boolean {
  return !s.shown && !s.dismissed && !s.noted && s.hasNotes === false && s.playedS >= NUDGE_AFTER_S;
}
