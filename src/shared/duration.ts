export function formatDuration(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  return whole < 60 ? `${whole} min` : `${Math.floor(whole / 60)} h ${whole % 60} min`;
}

export function formatRemaining(ms: number): string {
  return formatDuration(Math.ceil(Math.max(0, ms) / 60_000));
}
