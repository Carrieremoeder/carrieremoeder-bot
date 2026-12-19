// De bot woont op bot.meestermasha.nl. Wie nog het oude adres gebruikt
// (bot.carrieremoeder.com), wordt automatisch doorgestuurd, inclusief inloglinks.
const OLD_HOSTS = new Set(['bot.carrieremoeder.com']);
const NEW_ORIGIN = 'https://bot.meestermasha.nl';

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (OLD_HOSTS.has(url.hostname)) {
    return Response.redirect(NEW_ORIGIN + url.pathname + url.search, 301);
  }
  const response = await next();
  const secured = new Response(response.body, response);
  secured.headers.set('Referrer-Policy', 'no-referrer');
  secured.headers.set('X-Content-Type-Options', 'nosniff');
  secured.headers.set('X-Frame-Options', 'DENY');
  secured.headers.set('Permissions-Policy', 'microphone=(), camera=(), geolocation=()');
  return secured;
}
