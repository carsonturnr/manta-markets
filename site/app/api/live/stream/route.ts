// The terminal's live Kalshi book and trades, pushed by the recorder's relay on the VM
// (recorder/internal/relay) and passed through unchanged as Server-Sent Events. Only this server
// knows RELAY_TOKEN; the browser falls back to polling /api/live when this stream is down.
// Signed-in users only: a stream holds this function open until the visitor leaves or Vercel's
// 5-minute limit, and crawlers that run JavaScript opened one on every terminal and Market view
// (2026-12-27: 734 in 12 hours, all to the limit). Signed-out visitors poll /api/live instead.
import { auth } from "@clerk/nextjs/server";
import { vmGet } from "@/lib/vm";

const TICKER = /^[A-Z0-9.\-]{3,80}$/; // the same check as /api/live

export async function GET(request: Request) {
  // Before the ticker check, as in /api/v1: a signed-out caller always gets 401.
  if (!(await auth()).userId) return Response.json({ error: "Sign in to stream" }, { status: 401 });
  const ticker = new URL(request.url).searchParams.get("ticker") ?? "";
  const url = process.env.RELAY_URL;
  const token = process.env.RELAY_TOKEN;
  if (!TICKER.test(ticker)) return Response.json({ error: "Unknown contract" }, { status: 400 });
  if (!url || !token) return Response.json({ error: "Relay not configured" }, { status: 503 });
  try {
    // request.signal: the relay stream closes when the browser leaves.
    const res = await vmGet(`${url}/stream?tickers=${ticker}`, token, request.signal);
    if (!res.ok) return Response.json({ error: "Relay unavailable" }, { status: 502 });
    return new Response(res.body, {
      headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform" },
    });
  } catch {
    return Response.json({ error: "Relay unavailable" }, { status: 502 });
  }
}
