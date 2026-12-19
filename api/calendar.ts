/**
 * Calendar proxy (Vercel Edge Function).
 *
 * Browsers can't read an iCloud / Google calendar feed directly (CORS), so the
 * app asks this function to fetch the published .ics feed and hand it back.
 *
 *   GET /api/calendar?url=<webcal or https link>
 *   GET /api/calendar            -> uses the CALENDAR_ICS_URL env var if set
 *
 * Only well-known calendar hosts are allowed, so this can't be used as an
 * open proxy.
 */
export const config = { runtime: 'edge' };

const ALLOWED_HOST_SUFFIXES = [
  '.icloud.com',
  'calendar.google.com',
  'outlook.live.com',
  'outlook.office365.com',
];

function normalise(raw: string): URL | null {
  try {
    const url = new URL(raw.trim().replace(/^webcals?:\/\//i, 'https://'));
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    const allowed = ALLOWED_HOST_SUFFIXES.some((s) =>
      s.startsWith('.') ? host.endsWith(s) : host === s
    );
    return allowed ? url : null;
  } catch {
    return null;
  }
}

declare const process: { env: Record<string, string | undefined> };

export default async function handler(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const raw = params.get('url') || process.env.CALENDAR_ICS_URL || '';
  if (!raw) {
    return new Response('No calendar link configured', { status: 404 });
  }

  const target = normalise(raw);
  if (!target) {
    return new Response('Only iCloud, Google or Outlook calendar links are supported', {
      status: 400,
    });
  }

  try {
    const upstream = await fetch(target.toString(), {
      headers: { Accept: 'text/calendar, */*' },
      redirect: 'follow',
    });
    if (!upstream.ok) {
      return new Response(`Calendar server answered ${upstream.status}`, { status: 502 });
    }
    const text = await upstream.text();
    if (!text.includes('BEGIN:VCALENDAR')) {
      return new Response('That link did not return a calendar', { status: 502 });
    }
    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        // Short CDN cache so timetable edits show up within a few minutes.
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch {
    return new Response('Could not reach the calendar server', { status: 502 });
  }
}
