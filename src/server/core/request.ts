import "server-only";
import { resolveTimeZone } from "@/lib/time";

/** The caller's IANA time zone, sent by the client as `X-Timezone`. Defaults to UTC. */
export function getRequestTimeZone(req: Request): string {
  return resolveTimeZone(req.headers.get("x-timezone"));
}
