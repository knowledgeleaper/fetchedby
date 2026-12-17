// Cloud and hosting networks: traffic from them is a server or a hosted browser, almost never a person at home
const HOSTING_ASNS = new Set([
  16509, 14618, 8987, // Amazon
  15169, 396982, 19527, // Google, Google Cloud
  8075, 8068, // Microsoft, Azure
  31898, // Oracle Cloud
  14061, // DigitalOcean
  24940, 213230, // Hetzner
  16276, // OVH
  63949, // Akamai Linode
  20473, // Vultr
  12876, // Scaleway
  51167, // Contabo
  60781, 28753, 30633, // Leaseweb
  36351, // IBM Cloud
  45102, 37963, // Alibaba Cloud
  132203, 45090, // Tencent Cloud
  136907, 55990, // Huawei Cloud
  47583, // Hostinger
  197540, // netcup
  9009, // M247
  212238, // Datacamp
  46606, // Unified Layer
  26496, // GoDaddy
  62567, // DigitalOcean (legacy)
  55286, // B2 Net Solutions
  62874, // Web2Objects
  397423, // Tier.Net
  396356, // Latitude.sh
  64286, // LogicWeb
  13213, // UK-2
  62240, // Clouvider
  40676, // Psychz Networks
  13737, // Interconnecx
  394625, // WhiteLabel IT Solutions
  133159, // Mammoth Media
]);

// Cloudflare, Fastly and Akamai are left out on purpose: iCloud Private Relay and WARP send real people through them
// Hosting names are often run together (HostPapa, EGIHosting, FDCservers), so those words match inside a name
const HOSTING_WORDS = /\b(host|cloud|server|vps|colo(cation)?|compute)\b|^host|hosting|servers\b|data ?cent(er|re)s?\b|datacenters?\b/i;

export function isDataCentre(asn: number | null, name: string | null): boolean {
  if (asn !== null && HOSTING_ASNS.has(asn)) return true;
  return Boolean(name && HOSTING_WORDS.test(name));
}
