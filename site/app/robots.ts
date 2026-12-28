// robots.txt: asks crawlers to stay out of the pages that cost the most to serve and have nothing
// to index (the terminal workspace, the API, the account page). Only well-behaved crawlers obey
// it; the live stream's sign-in check (app/api/live/stream) is what holds for the rest.
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/terminal", "/api/", "/account"] } };
}
