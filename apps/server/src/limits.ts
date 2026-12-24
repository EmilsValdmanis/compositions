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

export class Bucket {
  private tokens: number;
  constructor(
    private readonly rate: number,
    private readonly burst: number,
    public lastSeen = performance.now(),
  ) {
    this.tokens = burst;
  }
  allow(now = performance.now()) {
    this.tokens = Math.min(
      this.burst,
      this.tokens + (Math.max(0, now - this.lastSeen) * this.rate) / 1000,
    );
    this.lastSeen = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

const limits = {
  http: [20, 120],
  guest: [1 / 60, 8],
  connection: [0.5, 12],
  create_room: [0.1, 3],
  join_room: [0.5, 10],
} as const;
const ttl = 10 * 60 * 1000;
export class Limits {
  private buckets = new Map<string, Bucket>();
  private pending = new Map<string, number>();
  private lastCleanup = performance.now();

  allow(kind: keyof typeof limits, key: string) {
    const now = performance.now();
    if (now - this.lastCleanup > ttl) {
      this.lastCleanup = now;
      for (const [id, bucket] of this.buckets)
        if (now - bucket.lastSeen > ttl) this.buckets.delete(id);
    }
    const id = kind + ":" + key;
    let bucket = this.buckets.get(id);
    if (!bucket) {
      const [rate, burst] = limits[kind];
      bucket = new Bucket(rate, burst, now);
      this.buckets.set(id, bucket);
    }
    return bucket.allow(now);
  }

  begin(ip: string) {
    const count = this.pending.get(ip) ?? 0;
    if (count >= 32 || !this.allow("connection", ip)) return false;
    this.pending.set(ip, count + 1);
    return true;
  }

  release(ip: string) {
    const remaining = (this.pending.get(ip) ?? 0) - 1;
    if (remaining > 0) this.pending.set(ip, remaining);
    else this.pending.delete(ip);
  }
}
