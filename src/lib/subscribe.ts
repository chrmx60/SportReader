/** Öffnet das Kalender-Abo. Apple und Outlook kennen webcal, unter Android nimmt es nur Google Kalender über diese Adresse. */
export function calendarUrl(slug: string): string {
  const feed = new URL(`kalender/${slug}.ics`, location.origin + location.pathname).href.replace(/^https?:/, 'webcal:');
  return /Android/.test(navigator.userAgent) ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(feed)}` : feed;
}
