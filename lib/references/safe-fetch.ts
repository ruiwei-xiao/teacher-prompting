/**
 * Fetch a public URL for the teacher, refusing private and internal
 * addresses (so the server can't be pointed at itself or the cloud
 * metadata service), re-checking every redirect, with size and time limits.
 */
import dns from "dns/promises";
import net from "net";

export const MAX_LINK_BYTES = 4 * 1024 * 1024;

function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return (
    v6 === "::" || v6 === "::1" ||
    v6.startsWith("fc") || v6.startsWith("fd") ||
    v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb")
  );
}

export class LinkFetchError extends Error {}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new LinkFetchError("That doesn't look like a link. Paste the full address, starting with https://");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new LinkFetchError("Only http and https links can be added.");
  }
  if (url.username || url.password) throw new LinkFetchError("Links with a username or password can't be added.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addresses.length === 0) throw new LinkFetchError("Couldn't reach that site. Check the link.");
  if (addresses.some(isPrivateAddress)) throw new LinkFetchError("That address isn't public, so it can't be added.");
  return url;
}

export async function fetchPublicLink(raw: string): Promise<{
  url: URL;
  contentType: string;
  bytes: Buffer;
}> {
  let url = await assertPublicUrl(raw.trim());
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { "User-Agent": "PAICraft link reader", Accept: "text/html,application/pdf,text/plain;q=0.9,*/*;q=0.5" },
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (!next) throw new LinkFetchError("That link redirects nowhere.");
      url = await assertPublicUrl(new URL(next, url).toString());
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new LinkFetchError("That page needs a sign-in. Download the syllabus and upload the file instead.");
    }
    if (!res.ok) throw new LinkFetchError(`That page returned an error (${res.status}).`);
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > MAX_LINK_BYTES) throw new LinkFetchError("That file is over 4 MB. Upload a smaller version.");
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_LINK_BYTES) {
          await reader.cancel();
          throw new LinkFetchError("That file is over 4 MB. Upload a smaller version.");
        }
        chunks.push(value);
      }
    }
    return {
      url,
      contentType: (res.headers.get("content-type") || "").toLowerCase(),
      bytes: Buffer.concat(chunks),
    };
  }
  throw new LinkFetchError("That link redirects too many times.");
}
