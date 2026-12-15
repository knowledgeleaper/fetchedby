// Networks run by email-security gateways, which open every link in an email before the recipient sees it.
// Only dedicated mail-filtering networks belong here: web proxies (Zscaler, Forcepoint) carry real people, and
// Microsoft's Safe Links runs from Azure, which anyone can rent. Add one line per network.
const VENDOR_BY_ASN: Record<number, string> = {
  30031: 'Mimecast', 33538: 'Mimecast', 39588: 'Mimecast', 42427: 'Mimecast', 60492: 'Mimecast', 208638: 'Mimecast', 37235: 'Mimecast', 136792: 'Mimecast',
  13916: 'Proofpoint', 22843: 'Proofpoint', 26211: 'Proofpoint', 52129: 'Proofpoint',
  16417: 'Cisco Secure Email', 30215: 'Cisco Secure Email', 30238: 'Cisco Secure Email', 40427: 'Cisco Secure Email',
  15324: 'Barracuda',
  48328: 'Retarus',
  53780: 'AppRiver',
  13380: 'Zix',
  401943: 'Hornetsecurity',
  20317: 'Abnormal Security',
  16880: 'Trend Micro',
};

export const LINK_SCANNER_ASNS = Object.keys(VENDOR_BY_ASN).map(Number);

export const linkScannerVendor = (asn: number | null | undefined): string | undefined => (asn ? VENDOR_BY_ASN[asn] : undefined);
