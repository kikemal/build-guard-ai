import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { AppError } from "@/lib/errors.js";

let supabase: SupabaseClient | null = null;

/**
 * Returns a Supabase client when configured, otherwise null (local fallback).
 * @returns Supabase client or null
 */
function getSupabase(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key || url.includes("xxxx")) {
    return null;
  }
  if (!supabase) {
    supabase = createClient(url, key);
  }
  return supabase;
}

/**
 * Stores a frame buffer in Supabase Storage or local data/frames.
 * @param projectId - Project id
 * @param cameraId - Camera id
 * @param imageBuffer - JPEG bytes
 * @returns Storage path or public URL
 */
export async function storeFrame(
  projectId: string,
  cameraId: string,
  imageBuffer: Buffer
): Promise<string> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const objectPath = `projects/${projectId}/cameras/${cameraId}/${timestamp}.jpg`;
  const bucket = process.env.SUPABASE_BUCKET_FRAMES ?? "frames";
  const client = getSupabase();

  if (!client) {
    const localPath = join("data", "frames", objectPath);
    await mkdir(dirname(localPath), { recursive: true });
    await writeFile(localPath, imageBuffer);
    return localPath.replace(/\\/g, "/");
  }

  const { error } = await client.storage
    .from(bucket)
    .upload(objectPath, imageBuffer, {
      contentType: "image/jpeg",
      upsert: false,
    });

  if (error) {
    throw new AppError("frame_upload_failed", "Failed to upload frame", 502, {
      cause: error.message,
    });
  }

  const { data } = client.storage.from(bucket).getPublicUrl(objectPath);
  return data.publicUrl;
}

/**
 * Stores a PDF buffer in Supabase Storage or local data/swos.
 * @param projectId - Project id
 * @param swoId - SWO / violation id
 * @param pdfBuffer - PDF bytes
 * @returns Storage path or public URL
 */
export async function storePdf(
  projectId: string,
  swoId: string,
  pdfBuffer: Buffer
): Promise<string> {
  const objectPath = `projects/${projectId}/swos/${swoId}.pdf`;
  const bucket = process.env.SUPABASE_BUCKET_REPORTS ?? "reports";
  const client = getSupabase();

  if (!client) {
    const localPath = join("data", "swos", objectPath);
    await mkdir(dirname(localPath), { recursive: true });
    await writeFile(localPath, pdfBuffer);
    return localPath.replace(/\\/g, "/");
  }

  const { error } = await client.storage.from(bucket).upload(objectPath, pdfBuffer, {
    contentType: "application/pdf",
    upsert: true,
  });
  if (error) {
    throw new AppError("swo_upload_failed", "Failed to upload SWO PDF", 502, {
      cause: error.message,
    });
  }
  const { data } = client.storage.from(bucket).getPublicUrl(objectPath);
  return data.publicUrl;
}

export { getSupabase };
