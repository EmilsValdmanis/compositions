import { BlockList, isIP } from "node:net";
import type { Config } from "./config";

export function clientAddress(config: Pick<Config, "TRUSTED_PROXY_CIDRS" | "TRUST_PROXY_HEADERS">) {
  const networks = new BlockList();
  for (const entry of config.TRUSTED_PROXY_CIDRS.split(",")) {
    if (!entry.trim()) continue;
    const [address = "", prefix] = entry.trim().split("/");
    networks.addSubnet(address, Number(prefix), isIP(address) === 6 ? "ipv6" : "ipv4");
  }
  const trusted = (ip: string) =>
    isIP(ip) > 0 && networks.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
  return function address(peer: string, headers: Headers) {
    const real = headers.get("x-real-ip")?.trim() ?? "";
    if (config.TRUST_PROXY_HEADERS) return isIP(real) ? real : peer;
    if (!trusted(peer)) return peer;
    const hops = headers.get("x-forwarded-for")?.split(",").reverse() ?? [];
    for (const hop of hops) {
      const ip = hop.trim();
      if (isIP(ip) && !trusted(ip)) return ip;
    }
    return isIP(real) ? real : peer;
  };
}
