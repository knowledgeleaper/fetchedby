// Networks run only by one company's own crawlers, so an automated browser from them can be named after it.
// Clouds that rent machines to anyone (AWS, Azure, Google Cloud) don't belong here. Add one line per network.
const OPERATOR_BY_ASN: Record<number, string> = {
  32934: 'Meta',
};

export const CRAWLER_OPERATOR_ASNS = Object.keys(OPERATOR_BY_ASN).map(Number);

export const crawlerOperator = (asn: number | null | undefined): string | undefined => (asn ? OPERATOR_BY_ASN[asn] : undefined);
