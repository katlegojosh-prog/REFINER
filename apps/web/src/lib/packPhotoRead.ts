export type PackPhotoDetails = {
  name: string;
  size: string;
  expiry: string;
};

export const PACK_PHOTO_NOT_READABLE = "Not readable on this photo";

export function hasAnyPackPhotoDetails(details: PackPhotoDetails | null): boolean {
  if (!details) return false;
  return Boolean(details.name.trim() || details.size.trim() || details.expiry.trim());
}

export function packPhotoFieldText(value: string): string {
  return value.trim() || PACK_PHOTO_NOT_READABLE;
}
