const prefix = 'zungara:child:';

export function isChildPublicId(value: string) {
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function childQrValue(publicId: string) {
  return prefix + publicId;
}

export function readChildQr(value: string) {
  if (!value.startsWith(prefix)) return undefined;
  const publicId = value.slice(prefix.length);
  return isChildPublicId(publicId) ? publicId : undefined;
}
