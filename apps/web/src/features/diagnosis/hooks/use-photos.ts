import { MAX_PHOTOS } from "@repo/diagnosis-contract";
import { useState } from "react";
import { resizePhoto } from "../lib/resize-photo";

export type Photo = { id: string; blob: Blob; previewUrl: string };

export function usePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const toPhoto = async (file: File): Promise<Photo> => {
    const blob = await resizePhoto(file);
    return { id: crypto.randomUUID(), blob, previewUrl: URL.createObjectURL(blob) };
  };

  // Not on unmount: Next.js runs effect cleanups when it hides this page, and photos must survive that
  const revoke = (photo: Photo) => URL.revokeObjectURL(photo.previewUrl);

  const add = async (files: FileList | null) => {
    const picked = Array.from(files ?? []).slice(0, MAX_PHOTOS - photos.length);
    if (picked.length === 0) return;
    setError(null);
    try {
      const added = await Promise.all(picked.map(toPhoto));
      setPhotos((current) => [...current, ...added].slice(0, MAX_PHOTOS));
    } catch {
      setError("That photo couldn't be read. Try a JPEG or PNG.");
    }
  };

  const remove = (id: string) => {
    photos.filter((p) => p.id === id).forEach(revoke);
    setPhotos((current) => current.filter((p) => p.id !== id));
  };

  const clear = () => {
    photos.forEach(revoke);
    setPhotos([]);
  };

  return { photos, error, add, remove, clear, isFull: photos.length >= MAX_PHOTOS };
}
