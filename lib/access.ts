// Second layer behind Cloudflare Access: verifies the Cf-Access-Jwt-Assertion header so admin
// routes stay closed even if the Access application is misconfigured or bypassed.

type Jwk = JsonWebKey & { kid: string };
let certs: { team: string; keys: Jwk[]; fetchedAt: number } | null = null;

const decoder = new TextDecoder();
function base64url(input: string): Uint8Array<ArrayBuffer> {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(input.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function keysFor(team: string): Promise<Jwk[]> {
  if (!certs || certs.team !== team || Date.now() - certs.fetchedAt > 60 * 60 * 1000) {
    const response = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!response.ok) return [];
    const { keys } = (await response.json()) as { keys: Jwk[] };
    certs = { team, keys, fetchedAt: Date.now() };
  }
  return certs.keys;
}

export async function verifyAccessJwt(token: string | null, team: string, aud: string): Promise<boolean> {
  if (!token || !team || !aud) return false;
  try {
    const [head, body, signature] = token.split(".");
    if (!signature) return false;
    const header = JSON.parse(decoder.decode(base64url(head)));
    const claims = JSON.parse(decoder.decode(base64url(body)));
    if (header.alg !== "RS256") return false;
    const jwk = (await keysFor(team)).find((k) => k.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      base64url(signature),
      new TextEncoder().encode(`${head}.${body}`),
    );
    const audiences: unknown[] = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    return (
      valid &&
      audiences.includes(aud) &&
      claims.iss === `https://${team}` &&
      typeof claims.exp === "number" &&
      claims.exp * 1000 > Date.now()
    );
  } catch {
    return false;
  }
}
