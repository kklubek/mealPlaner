import assert from "node:assert/strict";
import test from "node:test";
import {
  SafeFetchError,
  isPrivateOrReservedIp,
  validateTargetUrl,
} from "./safe-fetch.ts";

test("isPrivateOrReservedIp blokuje wszystkie adresy prywatne, loopback, CGNAT, link-local i specjalne IPv4", () => {
  const blockedIpv4 = [
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "10.255.255.254",
    "100.64.0.1",
    "100.127.255.254",
    "127.0.0.1",
    "127.0.1.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.254",
    "192.0.0.1",
    "192.0.2.1",
    "192.168.0.1",
    "192.168.1.100",
    "198.18.0.1",
    "198.19.255.254",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
  ];

  for (const ip of blockedIpv4) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Oczekiwano blokady dla ${ip}`);
  }

  const allowedIpv4 = [
    "1.1.1.1",
    "8.8.8.8",
    "9.9.9.9",
    "172.15.255.255",
    "172.32.0.1",
    "100.63.255.255",
    "100.128.0.1",
    "192.167.1.1",
  ];

  for (const ip of allowedIpv4) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Oczekiwano dopuszczenia dla ${ip}`);
  }
});

test("isPrivateOrReservedIp blokuje prywatne IPv6, IPv4-mapped IPv6, zone ID i błędne ciągi (fail-closed)", () => {
  const blockedIpv6 = [
    "::",
    "::1",
    "0:0:0:0:0:0:0:1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "::ffff:192.168.1.10",
    "::ffff:7f00:1",
    "::ffff:c0a8:0101",
    "::127.0.0.1",
    "::192.168.0.1",
    "64:ff9b::192.0.2.1",
    "64:ff9b:1::1",
    "100::1",
    "2001::1",
    "2001:db8::1",
    "2002:c0a8:0101::1",
    "fc00::1",
    "fd12:3456:789a::1",
    "fe80::1",
    "fe80::1%eth0",
    "ff02::1",
    "not-an-ip",
    "",
  ];

  for (const ip of blockedIpv6) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Oczekiwano blokady dla ${ip}`);
  }

  const allowedIpv6 = [
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "::ffff:8.8.8.8",
  ];

  for (const ip of allowedIpv6) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Oczekiwano dopuszczenia dla ${ip}`);
  }
});

test("validateTargetUrl odrzuca niebezpieczne protokoły, dane logowania, niestandardowe porty i adresy lokalne", () => {
  const invalidUrls = [
    "ftp://example.com/recipe",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "https://user:pass@example.com/recipe",
    "https://example.com:3000/recipe",
    "http://example.com:5432/",
    "https://example.com:8006/",
    "http://localhost/api",
    "https://localhost./api",
    "http://db.local/admin",
    "https://service.internal/health",
    "http://router.lan/",
    "http://nas.home/",
    "http://127.0.0.1/test",
    "http://192.168.1.1/test",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/test",
    "http://[::ffff:127.0.0.1]/test",
  ];

  for (const url of invalidUrls) {
    assert.throws(
      () => validateTargetUrl(url),
      SafeFetchError,
      `Oczekiwano odrzucenia dla ${url}`,
    );
  }
});

test("validateTargetUrl akceptuje poprawne publiczne adresy HTTP/HTTPS ze standardowymi portami", () => {
  const validUrls = [
    "https://www.kwestiasmaku.com/przepis/zupa-pomidorowa",
    "http://aniagotuje.pl/przepis/pierogi-ruskie",
    "https://example.com:443/recipe?id=1",
    "http://example.com:80/recipe",
  ];

  for (const url of validUrls) {
    const parsed = validateTargetUrl(url);
    assert.ok(parsed.protocol === "http:" || parsed.protocol === "https:");
  }
});
