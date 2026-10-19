import { MAX_PHOTOS } from "@repo/diagnosis-contract";
import { useEffect, useRef, useState } from "react";
import { resizePhoto } from "../lib/resize-photo";

export type Photo = { id: string; blob: Blob; previewUrl: string };

export function usePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Preview URLs hold the image in memory until revoked
  const previewUrls = useRef(new Set<string>());

  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const revoke = (url: string) => {
    URL.revokeObjectURL(url);
    previewUrls.current.delete(url);
  };

  const toPhoto = async (file: File): Promise<Photo> => {
    const blob = await resizePhoto(file);
    const previewUrl = URL.createObjectURL(blob);
    previewUrls.current.add(previewUrl);
    return { id: crypto.randomUUID(), blob, previewUrl };
  };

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
    photos.filter((p) => p.id === id).forEach((p) => revoke(p.previewUrl));
    setPhotos((current) => current.filter((p) => p.id !== id));
  };

  const clear = () => {
    photos.forEach((p) => revoke(p.previewUrl));
    setPhotos([]);
  };

  return { photos, error, add, remove, clear, isFull: photos.length >= MAX_PHOTOS };
}
