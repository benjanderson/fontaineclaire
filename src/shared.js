export function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

// Sign-ups are defined in the posts; Hugo collects them into this file.
export async function loadSignups(env) {
  const res = await env.ASSETS.fetch("https://assets.local/signups.json");
  if (!res.ok) throw new Error(`signups.json: ${res.status}`);
  return res.json();
}

// Today's date in the ward's time zone, as YYYY-MM-DD.
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}
