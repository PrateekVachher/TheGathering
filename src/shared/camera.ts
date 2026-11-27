export const MAX_PHOTO_BYTES = 100 * 1024 * 1024;
export interface CameraPhoto {
  id: string;
  filename: string;
  contentType: string;
  bytes: number;
  sha256: string;
  createdAt: string;
  uploader: string;
  hasPreview: boolean;
}
export interface CameraAlbumPage {
  photos: CameraPhoto[];
  total: number;
  totalBytes: number;
  nextCursor: string | null;
  maxPhotoBytes: number;
}
