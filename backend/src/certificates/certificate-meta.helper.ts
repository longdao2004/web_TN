const ISSUER_MARKER = ' || [ISSUER]:';
const EXP_MARKER = ' || [EXP]:';

export function packCertificateName(
  name: string,
  issuer?: string | null,
  expiryDate?: string | null,
): string {
  const cleanName = stripCertificateMeta(name);
  let packed = cleanName;

  const cleanIssuer = issuer?.trim();
  if (cleanIssuer) {
    packed += `${ISSUER_MARKER}${cleanIssuer}`;
  }

  const cleanExp = expiryDate?.trim();
  if (cleanExp) {
    packed += `${EXP_MARKER}${cleanExp}`;
  }

  return packed;
}

export function stripCertificateMeta(rawName: string): string {
  if (!rawName) return '';
  return rawName
    .split(ISSUER_MARKER)[0]
    .split(EXP_MARKER)[0]
    .trim();
}

export function parseCertificate<T extends { name: string }>(
  cert: T,
): T & { issuer: string | null; expiryDate: string | null } {
  const raw = cert?.name || '';
  let name = raw;
  let issuer: string | null = null;
  let expiryDate: string | null = null;

  if (raw.includes(EXP_MARKER)) {
    const expParts = raw.split(EXP_MARKER);
    expiryDate = expParts[1]?.trim() || null;
    name = expParts[0];
  }

  if (name.includes(ISSUER_MARKER)) {
    const issuerParts = name.split(ISSUER_MARKER);
    issuer = issuerParts[1]?.trim() || null;
    name = issuerParts[0];
  }

  return {
    ...cert,
    name: name.trim(),
    issuer,
    expiryDate,
  };
}
