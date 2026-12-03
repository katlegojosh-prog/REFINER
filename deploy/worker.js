/**
 * Static hosting for the built SPA.
 *
 * Assets are served by the platform; anything that is not a file falls back to
 * index.html so a deep link still boots the app. Security headers are set here
 * because this app handles a camera stream and store data.
 */
const FALLBACK = "/index.html";

export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);

    if (response.status !== 404) {
      return withHeaders(response);
    }

    const url = new URL(request.url);
    const fallback = await env.ASSETS.fetch(
      new Request(new URL(FALLBACK, url).toString(), {
        method: "GET",
        headers: request.headers,
      }),
    );

    return withHeaders(fallback);
  },
};

function withHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  headers.set("X-Frame-Options", "SAMEORIGIN");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
