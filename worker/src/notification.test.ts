import { describe, expect, it } from 'vitest'
import { NotificationOptions, shouldNotifyDown, shouldNotifyUp } from './notification'

type Tick = { at: number; up: boolean; err?: string }

// Mirrors how the scheduled handler drives the decisions, minus storage and fetch
function replay(options: NotificationOptions, ticks: Tick[]): string[] {
  const sent: string[] = []
  let incidentStart: number | null = null
  let lastErr: string | null = null
  let downNotifiedFor: number | null = null

  for (const { at, up, err = 'down' } of ticks) {
    if (up) {
      if (incidentStart !== null) {
        if (shouldNotifyUp(options, downNotifiedFor === incidentStart)) sent.push(`UP@${at}`)
        incidentStart = null
        lastErr = null
        downNotifiedFor = null
      }
      continue
    }
    let statusChanged = false
    if (incidentStart === null) {
      incidentStart = at
      statusChanged = true
    } else if (lastErr !== err) {
      statusChanged = true
    }
    lastErr = err
    const downNotified = downNotifiedFor === incidentStart
    if (shouldNotifyDown(options, { incidentStart, now: at, statusChanged, downNotified })) {
      sent.push(`DOWN@${at}`)
      downNotifiedFor = incidentStart
    }
  }
  return sent
}

const every60 = (from: number, to: number, up = false, err?: string): Tick[] => {
  const ticks: Tick[] = []
  for (let at = from; at <= to; at += 60) ticks.push({ at, up, err })
  return ticks
}

describe('without grace period', () => {
  it('sends DOWN on the first failure and UP on recovery', () => {
    const ticks = [...every60(1000, 1180), { at: 1240, up: true }]
    expect(replay({}, ticks)).toEqual(['DOWN@1000', 'UP@1240'])
  })

  it('sends DOWN again on an error change', () => {
    const ticks = [...every60(1000, 1060), ...every60(1120, 1180, false, 'other')]
    expect(replay({}, ticks)).toEqual(['DOWN@1000', 'DOWN@1120'])
  })

  it('skips error changes when skipErrorChangeNotification is set', () => {
    const ticks = [...every60(1000, 1060), ...every60(1120, 1180, false, 'other')]
    expect(replay({ skipErrorChangeNotification: true }, ticks)).toEqual(['DOWN@1000'])
  })
})

describe('with grace period of 2 minutes', () => {
  const options = { gracePeriod: 2 }

  it('sends DOWN once, at the first tick past the grace period', () => {
    const ticks = every60(1000, 1420)
    expect(replay(options, ticks)).toEqual(['DOWN@1120'])
  })

  it('still sends DOWN when the tick at the grace period is skipped', () => {
    const ticks = [...every60(1000, 1060), ...every60(1180, 1420)]
    expect(replay(options, ticks)).toEqual(['DOWN@1180'])
  })

  it('still sends DOWN when the tick is late', () => {
    const ticks = [
      { at: 1000, up: false },
      { at: 1061, up: false },
      { at: 1200, up: false },
    ]
    expect(replay(options, ticks)).toEqual(['DOWN@1200'])
  })

  it('sends neither DOWN nor UP when the monitor recovers before the grace period', () => {
    const ticks = [...every60(1000, 1060), { at: 1120, up: true }]
    expect(replay(options, ticks)).toEqual([])
  })

  it('sends UP once after DOWN was sent', () => {
    const ticks = [...every60(1000, 1180), ...every60(1240, 1420, true)]
    expect(replay(options, ticks)).toEqual(['DOWN@1120', 'UP@1240'])
  })

  it('sends UP after DOWN even when recovery comes right after the grace period', () => {
    const ticks = [...every60(1000, 1120), { at: 1180, up: true }]
    expect(replay(options, ticks)).toEqual(['DOWN@1120', 'UP@1180'])
  })

  it('sends UP when DOWN went out late after a skipped tick', () => {
    const ticks = [...every60(1000, 1060), { at: 1180, up: false }, { at: 1240, up: true }]
    expect(replay(options, ticks)).toEqual(['DOWN@1180', 'UP@1240'])
  })

  it('sends DOWN for the next incident too', () => {
    const ticks = [
      ...every60(1000, 1180),
      { at: 1240, up: true },
      ...every60(2000, 2180),
      { at: 2240, up: true },
    ]
    expect(replay(options, ticks)).toEqual(['DOWN@1120', 'UP@1240', 'DOWN@2120', 'UP@2240'])
  })

  it('sends DOWN for an error change after DOWN', () => {
    const ticks = [...every60(1000, 1180), ...every60(1240, 1300, false, 'other')]
    expect(replay(options, ticks)).toEqual(['DOWN@1120', 'DOWN@1240'])
  })

  it('skips an error change after DOWN when skipErrorChangeNotification is set', () => {
    const ticks = [...every60(1000, 1180), ...every60(1240, 1300, false, 'other')]
    expect(replay({ ...options, skipErrorChangeNotification: true }, ticks)).toEqual(['DOWN@1120'])
  })

  it('sends nothing for an error change before the grace period', () => {
    const ticks = [
      { at: 1000, up: false, err: 'a' },
      { at: 1060, up: false, err: 'b' },
      { at: 1090, up: true },
    ]
    expect(replay(options, ticks)).toEqual([])
  })

  it('sends DOWN with skipErrorChangeNotification set when the grace period is met', () => {
    const ticks = every60(1000, 1180)
    expect(replay({ ...options, skipErrorChangeNotification: true }, ticks)).toEqual(['DOWN@1120'])
  })
})

describe('with grace period of 0', () => {
  it('sends DOWN on the first failure', () => {
    expect(replay({ gracePeriod: 0 }, every60(1000, 1120))).toEqual(['DOWN@1000'])
  })
})
