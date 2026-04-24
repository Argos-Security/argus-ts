export declare function normalizeIp(ip: string): string;
export declare function isIpInCidr(ipStr: string, cidr: string): boolean;
export declare function extractClientIp(directIpStr: string, xForwardedFor: string | string[] | undefined, xRealIp: string | string[] | undefined, trustedProxies?: string[]): string;
