// The pages ask for /api/proxy?url=... for video, downloads, subtitles and posters.
// This sends the browser on to that link, so no video data passes through Vercel.
export const config = { runtime: 'edge' };

export default function handler(request) {
  // Only our own pages may use it, so it cannot be used as an open redirect.
  if (request.headers.get('sec-fetch-site') !== 'same-origin') {
    return new Response('Forbidden', { status: 403 });
  }
  let target;
  try {
    target = new URL(new URL(request.url).searchParams.get('url'));
  } catch {
    return new Response('Bad url', { status: 400 });
  }
  if (target.protocol !== 'https:') return new Response('Bad url', { status: 400 });

  return new Response(null, {
    status: 302,
    headers: { Location: target.toString(), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
  });
}
