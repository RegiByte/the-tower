/**
 * How an export writes a moment, in the sender's zone and locale as a reader says it: `day` a turn's start (`Dec 18,
 * 12:16 AM`), `time` a moment the reader can place by the turn's day, `exact` a step's, to the second. Throws a
 * `RangeError` on a zone or locale Intl doesn't know.
 */
export const clockOf = (locale: string, zone: string) => {
  const at = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: zone, ...options })
  const day = at({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  const time = at({ hour: 'numeric', minute: '2-digit' })
  const exact = at({ hour: 'numeric', minute: '2-digit', second: '2-digit' })
  const date = at({ year: 'numeric', month: 'short', day: 'numeric' })
  const dayKey = at({ year: 'numeric', month: 'numeric', day: 'numeric' })
  return {
    day: day.format,
    exact: exact.format,
    after: (since: number, at: number) => (dayKey.format(since) === dayKey.format(at) ? time : day).format(at),
    span: date.formatRange.bind(date),
    zoneName: (first: number) => at({ timeZoneName: 'short' }).formatToParts(first).find((p) => p.type === 'timeZoneName')!.value,
  }
}
export type Clock = ReturnType<typeof clockOf>
