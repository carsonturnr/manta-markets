"use client";
// The terminal's live data for the contract in focus: its order book and latest trades, shared with
// every panel that needs them (book, depth, liquidity, tape, ticket) through one React context.
// For a signed-in user, Kalshi contracts stream from the recorder's relay (/api/live/stream) while
// it is up and its book is complete; otherwise, for Polymarket and for everyone signed out,
// /api/live is polled every 2 s while the tab is visible. The stream is signed-in only because each
// one holds a Vercel function open, and nearly every visitor is a crawler: on 2026-12-27 all 734
// streams in 12 hours ran to the 5-minute limit, about 61 function-hours (docs/decisions.md).
import { useAuth } from "@clerk/nextjs";
import { createContext, useContext, useEffect, useState } from "react";
import { mergeTrades, relayBook, relayTrades, type RelayUpdate } from "@/lib/live";
import type { Book, Trade } from "@/lib/venues";

type Feed = {
  book: Book | null;
  trades: Trade[] | null;
  at: number | null;
  error: boolean;
  streaming: boolean;
  snapshot?: boolean; // one fixed reading (the home page's preview), never refreshed
};
const empty: Feed = { book: null, trades: null, at: null, error: false, streaming: false };
const LiveContext = createContext<Feed>(empty);

export const useLive = () => useContext(LiveContext);

// After the relay stream fails outright (an error response, which EventSource never retries), try
// it again this often; meanwhile polling carries the panels. Signed-in users only: signed out, the
// stream is never opened, so nothing retries against its 401.
const RETRY_MS = 30_000;

export default function Live({
  venue,
  id,
  token,
  children,
}: {
  venue: string;
  id: string;
  token?: string;
  children: React.ReactNode;
}) {
  const [feed, setFeed] = useState<Feed>(empty);
  // False while Clerk loads and when signed out, so a signed-out page never restarts this effect.
  const signedIn = useAuth().isSignedIn === true;
  useEffect(() => {
    let stop = false;
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let streaming = false; // stream open and its last book complete: polling pauses
    const q = new URLSearchParams({ venue, id, ...(token ? { token } : {}) });

    const load = async () => {
      if (document.visibilityState !== "visible" || streaming) return;
      try {
        const r = await fetch(`/api/live?${q}`);
        const j = await r.json();
        if (stop) return;
        // The stream may have started while this was in flight: then only its older trades count.
        setFeed((f) =>
          f.streaming
            ? { ...f, trades: mergeTrades(f.trades ?? [], j.trades ?? null) }
            : { book: j.book ?? null, trades: j.trades ?? null, at: Date.now(), error: !r.ok, streaming: false },
        );
      } catch {
        if (!stop) setFeed((f) => ({ ...f, error: true })); // keep the last data, mark it stale
      }
    };

    const open = () => {
      if (!signedIn || venue !== "kalshi" || es || stop || document.visibilityState !== "visible") return;
      const s = new EventSource(`/api/live/stream?ticker=${encodeURIComponent(id)}`);
      es = s;
      s.onmessage = (e) => {
        const u = JSON.parse(e.data) as RelayUpdate;
        streaming = u.live;
        if (!u.live) {
          setFeed((f) => ({ ...f, streaming: false })); // incomplete book: polled until the next snapshot
          return;
        }
        setFeed((f) => ({
          book: relayBook(u),
          trades: mergeTrades(relayTrades(u), f.trades),
          at: Date.now(),
          error: false,
          streaming: true,
        }));
      };
      s.onerror = () => {
        streaming = false; // EventSource reconnects by itself after a dropped connection...
        setFeed((f) => ({ ...f, streaming: false }));
        if (s.readyState === EventSource.CLOSED) {
          es = null; // ...but not after an error response: try again later
          retry = setTimeout(open, RETRY_MS);
        }
      };
    };
    const close = () => {
      es?.close();
      es = null;
      streaming = false;
      clearTimeout(retry);
    };
    // A hidden tab neither polls nor holds a stream open.
    const onVisibility = () => (document.visibilityState === "visible" ? (open(), load()) : close());

    load(); // the first paint, and the trades from before the stream starts
    open();
    const t = setInterval(load, 2000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop = true;
      clearInterval(t);
      close();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [venue, id, token, signedIn]);
  return <LiveContext.Provider value={feed}>{children}</LiveContext.Provider>;
}

/** The same panels on one reading taken by the server: no polling and no stream, so a page that
 * only shows the terminal (home) adds no load on the venues or the relay. */
export function SnapshotLive({ book, trades, at, children }: { book: Book | null; trades: Trade[] | null; at: number; children: React.ReactNode }) {
  return (
    <LiveContext.Provider value={{ book, trades, at, error: false, streaming: false, snapshot: true }}>
      {children}
    </LiveContext.Provider>
  );
}
