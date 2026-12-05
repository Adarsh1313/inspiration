// When to nudge "take a note" on a YouTube video. Pure, so it is tested.
export const NUDGE_SHOW_MS = 5000; // on screen this long, then it fades out on its own
export const NUDGE_AFTER_S = 8; // seconds actually played: long enough to skip trailers and misclicks

export type NudgeState = { playedS: number; shown: boolean; dismissed: boolean; noted: boolean; hasNotes: boolean | null };

/** Once per video, after a few seconds of real playback, never once the video is known to have notes or you said "not this one". */
export function shouldNudge(s: NudgeState): boolean {
  return !s.shown && !s.dismissed && !s.noted && s.hasNotes !== true && s.playedS >= NUDGE_AFTER_S;
}
