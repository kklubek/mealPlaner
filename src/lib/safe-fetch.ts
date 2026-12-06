import dns from "node:dns/promises";
import type { LookupAddress, LookupOptions } from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

export class SafeFetchError extends Error {
  public readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "SafeFetchError";
    this.status = status;
  }
}

export interface SafeFetchOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export interface SafeFetchResult {
  html: string;
  finalUrl: string;
  contentType: string;
}

const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const DEFAULT_MAX_REDIRECTS = 5;

const BLOCKED_HOSTNAMES = new Set(["localhost"]);
const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".lan",
  ".home",
  ".arpa",
];

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function normalizeHostname(hostname: string): string {
  let normalized = hostname.trim().toLowerCase();
  if (normalized.startsWith("[") && normalized.endsWith("]")) {
    normalized = normalized.slice(1, -1);
  }
  normalized = normalized.replace(/\.+$/, "");
  return normalized;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const num = Number.parseInt(part, 10);
    if (!Number.isInteger(num) || num < 0 || num > 255) {
      return null;
    }
    octets.push(num);
  }
  if (
    octets[0] === undefined ||
    octets[1] === undefined ||
    octets[2] === undefined ||
    octets[3] === undefined
  ) {
    return null;
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

function isPrivateOrReservedIpv4Octets(
  octets: [number, number, number, number],
): boolean {
  const [a, b, c] = octets;

  // 0.0.0.0/8 ("this network")
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC 1918 private)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT RFC 6598)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC 1918 private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.168.0.0/16 (RFC 1918 private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved / broadcast)
  if (a >= 224) return true;

  return false;
}

function parseIpv6Groups(ip: string): number[] | null {
  let working = ip.toLowerCase();

  // Convert trailing embedded IPv4 (e.g., ::ffff:192.0.2.1) into two 16-bit hex groups
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.includes(".")) {
    const ipv4Part = working.slice(lastColon + 1);
    const octets = parseIpv4Octets(ipv4Part);
    if (!octets) {
      return null;
    }
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const doubleColonParts = working.split("::");
  if (doubleColonParts.length > 2) {
    return null;
  }

  let leftGroups: string[] = [];
  let rightGroups: string[] = [];

  if (doubleColonParts.length === 2) {
    const leftRaw = doubleColonParts[0] ?? "";
    const rightRaw = doubleColonParts[1] ?? "";
    leftGroups = leftRaw ? leftRaw.split(":") : [];
    rightGroups = rightRaw ? rightRaw.split(":") : [];

    const missingCount = 8 - (leftGroups.length + rightGroups.length);
    if (missingCount < 1) {
      return null;
    }
    const zeroFill = Array.from({ length: missingCount }, () => "0");
    const combined = [...leftGroups, ...zeroFill, ...rightGroups];
    return parseHexGroupList(combined);
  }

  const parts = working.split(":");
  if (parts.length !== 8) {
    return null;
  }
  return parseHexGroupList(parts);
}

function parseHexGroupList(groups: string[]): number[] | null {
  if (groups.length !== 8) {
    return null;
  }
  const parsed: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) {
      return null;
    }
    parsed.push(Number.parseInt(group, 16));
  }
  return parsed;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const groups = parseIpv6Groups(ip);
  if (!groups || groups.length !== 8) {
    return true;
  }

  const g0 = groups[0] ?? 0;
  const g1 = groups[1] ?? 0;
  const g2 = groups[2] ?? 0;
  const g3 = groups[3] ?? 0;
  const g4 = groups[4] ?? 0;
  const g5 = groups[5] ?? 0;
  const g6 = groups[6] ?? 0;
  const g7 = groups[7] ?? 0;

  const isAllZeroPrefix5 = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;

  // ::/128 (unspecified) and ::1/128 (loopback)
  if (isAllZeroPrefix5 && g5 === 0 && g6 === 0 && (g7 === 0 || g7 === 1)) {
    return true;
  }

  // IPv4-mapped IPv6 (::ffff:0:0/96)
  if (isAllZeroPrefix5 && g5 === 0xffff) {
    const octets: [number, number, number, number] = [
      (g6 >> 8) & 0xff,
      g6 & 0xff,
      (g7 >> 8) & 0xff,
      g7 & 0xff,
    ];
    return isPrivateOrReservedIpv4Octets(octets);
  }

  // IPv4-compatible IPv6 (::/96)
  if (isAllZeroPrefix5 && g5 === 0) {
    const octets: [number, number, number, number] = [
      (g6 >> 8) & 0xff,
      g6 & 0xff,
      (g7 >> 8) & 0xff,
      g7 & 0xff,
    ];
    return isPrivateOrReservedIpv4Octets(octets);
  }

  // 64:ff9b::/96 (NAT64 well-known prefix) & 64:ff9b:1::/48 (local-use NAT64)
  if (g0 === 0x0064 && g1 === 0xff9b) {
    if (g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
      return true;
    }
    if (g2 === 0x0001) {
      return true;
    }
  }

  // 100::/64 (discard-only)
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) {
    return true;
  }

  // 2001::/32 (Teredo) and 2001:db8::/32 (documentation)
  if (g0 === 0x2001 && (g1 === 0x0000 || g1 === 0x0db8)) {
    return true;
  }

  // 2002::/16 (6to4)
  if (g0 === 0x2002) {
    return true;
  }

  // fc00::/7 (Unique Local Addresses)
  if ((g0 & 0xfe00) === 0xfc00) {
    return true;
  }

  // fe80::/10 (Link-local)
  if ((g0 & 0xffc0) === 0xfe80) {
    return true;
  }

  // ff00::/8 (Multicast)
  if ((g0 & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = normalizeHostname(ip);
  if (!cleaned || cleaned.includes("%")) {
    return true;
  }

  const ipVersion = net.isIP(cleaned);
  if (ipVersion === 0) {
    return true;
  }

  if (ipVersion === 4) {
    const octets = parseIpv4Octets(cleaned);
    if (!octets) {
      return true;
    }
    return isPrivateOrReservedIpv4Octets(octets);
  }

  return isPrivateOrReservedIpv6(cleaned);
}

export function validateTargetUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SafeFetchError("Podany link ma nieprawidłowy format adresu URL.", 400);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SafeFetchError(
      "Dozwolone są wyłącznie linki zaczynające się od http:// lub https://.",
      400,
    );
  }

  if (parsed.username || parsed.password) {
    throw new SafeFetchError(
      "Link nie może zawierać danych logowania w adresie URL.",
      400,
    );
  }

  if (parsed.port !== "" && parsed.port !== "80" && parsed.port !== "443") {
    throw new SafeFetchError(
      "Obsługiwane są wyłącznie standardowe porty stron internetowych (80 i 443).",
      400,
    );
  }

  const normalizedHost = normalizeHostname(parsed.hostname);
  if (!normalizedHost) {
    throw new SafeFetchError("Adres URL nie zawiera nazwy domeny.", 400);
  }

  if (
    BLOCKED_HOSTNAMES.has(normalizedHost) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => normalizedHost.endsWith(suffix))
  ) {
    throw new SafeFetchError(
      "Podany adres prowadzi do sieci lokalnej lub prywatnej i został zablokowany.",
      400,
    );
  }

  if (net.isIP(normalizedHost) !== 0 && isPrivateOrReservedIp(normalizedHost)) {
    throw new SafeFetchError(
      "Podany adres prowadzi do sieci lokalnej lub prywatnej i został zablokowany.",
      400,
    );
  }

  return parsed;
}

interface PinnedAddress {
  address: string;
  family: 4 | 6;
}

async function resolveAndVerifyHost(normalizedHost: string): Promise<PinnedAddress> {
  const directVersion = net.isIP(normalizedHost);
  if (directVersion === 4 || directVersion === 6) {
    if (isPrivateOrReservedIp(normalizedHost)) {
      throw new SafeFetchError(
        "Podany adres prowadzi do sieci lokalnej lub prywatnej i został zablokowany.",
        400,
      );
    }
    return { address: normalizedHost, family: directVersion };
  }

  let records: LookupAddress[];
  try {
    records = await dns.lookup(normalizedHost, { all: true, verbatim: true });
  } catch {
    throw new SafeFetchError(
      "Nie udało się odnaleźć serwera dla podanego linku (błąd DNS).",
      422,
    );
  }

  if (records.length === 0) {
    throw new SafeFetchError(
      "Nie udało się odnaleźć adresu IP dla podanego linku.",
      422,
    );
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new SafeFetchError(
        "Podany adres prowadzi do sieci lokalnej lub prywatnej i został zablokowany.",
        400,
      );
    }
  }

  const first = records[0];
  if (!first || (first.family !== 4 && first.family !== 6)) {
    throw new SafeFetchError("Nieprawidłowa odpowiedź serwera DNS.", 422);
  }

  return { address: first.address, family: first.family };
}

function extractCharsetFromContentType(contentType: string): string {
  const match = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(contentType);
  return match?.[1]?.trim().toLowerCase() || "utf-8";
}

function isAllowedContentType(contentType: string): boolean {
  const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!mime) {
    return true;
  }
  return (
    mime === "text/html" ||
    mime === "application/xhtml+xml" ||
    mime === "text/plain"
  );
}

function decodeBufferWithCharset(buffer: Buffer, charset: string): string {
  try {
    const decoder = new TextDecoder(charset);
    return decoder.decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

interface RawHttpResponse {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  bodyBuffer: Buffer;
}

function performPinnedRequest(
  url: URL,
  pinned: PinnedAddress,
  normalizedHost: string,
  timeoutMs: number,
  maxBytes: number,
): Promise<RawHttpResponse> {
  return new Promise((resolve, reject) => {
    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    const port = url.port
      ? Number.parseInt(url.port, 10)
      : isHttps
        ? 443
        : 80;

    let settled = false;
    let activeStream: NodeJS.ReadableStream | null = null;
    let req: http.ClientRequest | null = null;

    const fail = (err: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      if (activeStream && "destroy" in activeStream && typeof activeStream.destroy === "function") {
        activeStream.destroy();
      }
      req?.destroy();
      reject(err);
    };

    const timer = setTimeout(() => {
      fail(
        new SafeFetchError(
          "Przekroczono limit czasu podczas pobierania strony z przepisem.",
          422,
        ),
      );
    }, timeoutMs);

    const lookupFn = (
      _hostname: string,
      options: LookupOptions,
      callback: (
        err: NodeJS.ErrnoException | null,
        address: string | LookupAddress[],
        family?: number,
      ) => void,
    ) => {
      if (options && typeof options === "object" && options.all) {
        callback(null, [{ address: pinned.address, family: pinned.family }]);
        return;
      }
      callback(null, pinned.address, pinned.family);
    };

    const requestOptions: https.RequestOptions &
      Pick<net.TcpSocketConnectOpts, "autoSelectFamily"> = {
      protocol: url.protocol,
      hostname: normalizedHost,
      port,
      path: `${url.pathname}${url.search}`,
      method: "GET",
      autoSelectFamily: false,
      lookup: lookupFn as unknown as http.RequestOptions["lookup"],
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; MealPlannerRecipeFetcher/1.0; +https://localhost)",
        Accept:
          "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.5,*/*;q=0.1",
        "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.7",
        "Accept-Encoding": "gzip, deflate, br",
        Connection: "close",
      },
      ...(isHttps && net.isIP(normalizedHost) === 0
        ? { servername: normalizedHost }
        : {}),
    };

    req = transport.request(requestOptions, (res) => {
      const statusCode = res.statusCode ?? 0;

      if (REDIRECT_STATUS_CODES.has(statusCode)) {
        res.resume();
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            statusCode,
            headers: res.headers,
            bodyBuffer: Buffer.alloc(0),
          });
        }
        return;
      }

      if (statusCode >= 400) {
        res.resume();
        if (statusCode === 403 || statusCode === 429 || statusCode === 503) {
          fail(
            new SafeFetchError(
              "Strona zablokowała automatyczne pobranie przepisu (ochrona antybotowa). Wpisz nazwę potrawy i użyj „Uzupełnij składniki i przepis”.",
              422,
            ),
          );
          return;
        }
        if (statusCode === 404 || statusCode === 410) {
          fail(
            new SafeFetchError(
              "Nie znaleziono strony pod podanym linkiem (błąd 404).",
              422,
            ),
          );
          return;
        }
        fail(
          new SafeFetchError(
            `Strona zwróciła błąd HTTP ${statusCode} i nie można było pobrać przepisu.`,
            422,
          ),
        );
        return;
      }

      const rawContentType = res.headers["content-type"];
      const contentType = Array.isArray(rawContentType)
        ? (rawContentType[0] ?? "")
        : (rawContentType ?? "");

      if (!isAllowedContentType(contentType)) {
        res.resume();
        fail(
          new SafeFetchError(
            "Podany link nie wskazuje na stronę internetową z przepisem (nieobsługiwany typ pliku).",
            422,
          ),
        );
        return;
      }

      const rawEncoding = res.headers["content-encoding"];
      const encoding = (
        Array.isArray(rawEncoding) ? (rawEncoding[0] ?? "") : (rawEncoding ?? "")
      )
        .trim()
        .toLowerCase();

      let rawBytes = 0;
      res.on("data", (chunk: Buffer) => {
        rawBytes += chunk.length;
        if (rawBytes > maxBytes) {
          fail(
            new SafeFetchError(
              "Strona z przepisem przekracza maksymalny dopuszczalny rozmiar (2 MB).",
              422,
            ),
          );
        }
      });

      let decodedStream: NodeJS.ReadableStream = res;
      if (encoding === "gzip" || encoding === "x-gzip") {
        decodedStream = res.pipe(zlib.createGunzip());
      } else if (encoding === "deflate") {
        decodedStream = res.pipe(zlib.createInflate());
      } else if (encoding === "br") {
        decodedStream = res.pipe(zlib.createBrotliDecompress());
      }
      activeStream = decodedStream;

      const chunks: Buffer[] = [];
      let decompressedBytes = 0;

      decodedStream.on("data", (chunk: Buffer) => {
        decompressedBytes += chunk.length;
        if (decompressedBytes > maxBytes) {
          fail(
            new SafeFetchError(
              "Rozpakowana treść strony przekracza maksymalny dopuszczalny rozmiar (2 MB).",
              422,
            ),
          );
          return;
        }
        chunks.push(chunk);
      });

      decodedStream.on("end", () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve({
          statusCode,
          headers: res.headers,
          bodyBuffer: Buffer.concat(chunks),
        });
      });

      decodedStream.on("error", () => {
        fail(
          new SafeFetchError(
            "Nie udało się odczytać lub rozpakować odpowiedzi ze strony przepisu.",
            422,
          ),
        );
      });

      res.on("error", () => {
        fail(
          new SafeFetchError(
            "Połączenie zostało przerwane podczas pobierania strony.",
            422,
          ),
        );
      });
    });

    req.on("error", () => {
      fail(
        new SafeFetchError(
          "Nie udało się połączyć ze stroną pod podanym linkiem.",
          422,
        ),
      );
    });

    req.end();
  });
}

export async function safeFetchPublicWebPage(
  rawUrl: string,
  options?: SafeFetchOptions,
): Promise<SafeFetchResult> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options?.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

  let currentUrl = rawUrl;
  const deadline = Date.now() + timeoutMs;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new SafeFetchError(
        "Przekroczono limit czasu podczas pobierania strony z przepisem.",
        422,
      );
    }

    const validatedUrl = validateTargetUrl(currentUrl);
    const normalizedHost = normalizeHostname(validatedUrl.hostname);
    const pinned = await resolveAndVerifyHost(normalizedHost);

    const response = await performPinnedRequest(
      validatedUrl,
      pinned,
      normalizedHost,
      remainingMs,
      maxBytes,
    );

    if (REDIRECT_STATUS_CODES.has(response.statusCode)) {
      if (hop >= maxRedirects) {
        throw new SafeFetchError(
          "Zbyt wiele przekierowań pod podanym adresem.",
          422,
        );
      }
      const rawLocation = response.headers.location;
      const location = Array.isArray(rawLocation) ? rawLocation[0] : rawLocation;
      if (!location) {
        throw new SafeFetchError(
          "Strona zwróciła nieprawidłowe przekierowanie bez docelowego adresu.",
          422,
        );
      }
      try {
        currentUrl = new URL(location, validatedUrl).toString();
      } catch {
        throw new SafeFetchError(
          "Strona zwróciła nieprawidłowy adres przekierowania.",
          422,
        );
      }
      continue;
    }

    const rawContentType = response.headers["content-type"];
    const contentType = Array.isArray(rawContentType)
      ? (rawContentType[0] ?? "")
      : (rawContentType ?? "");
    const charset = extractCharsetFromContentType(contentType);
    const html = decodeBufferWithCharset(response.bodyBuffer, charset);

    return {
      html,
      finalUrl: validatedUrl.toString(),
      contentType,
    };
  }

  throw new SafeFetchError(
    "Zbyt wiele przekierowań pod podanym adresem.",
    422,
  );
}
