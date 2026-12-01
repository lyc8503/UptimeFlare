export type NotificationOptions = {
  gracePeriod?: number
  skipErrorChangeNotification?: boolean
}

export type DownCheck = {
  incidentStart: number
  now: number
  statusChanged: boolean
  // DOWN was already sent for this incident
  downNotified: boolean
}

// The cron tick that crosses the grace period may be late or skipped, so it is
// a threshold on the incident age, and DOWN is tracked per incident instead of inferred from timing
export function shouldNotifyDown(
  { gracePeriod, skipErrorChangeNotification }: NotificationOptions,
  { incidentStart, now, statusChanged, downNotified }: DownCheck
): boolean {
  if (gracePeriod !== undefined && !downNotified) {
    return now - incidentStart >= gracePeriod * 60 - 30
  }
  if (!statusChanged) return false
  const isFirstNotification = incidentStart === now
  return !(skipErrorChangeNotification && !isFirstNotification)
}

export function shouldNotifyUp(
  { gracePeriod }: NotificationOptions,
  downNotified: boolean
): boolean {
  return gracePeriod === undefined || downNotified
}
