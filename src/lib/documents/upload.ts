import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

import { INBOX_BUCKET } from "./document";

/*
 * Leaves a file in the inbox from the browser, telling how much has gone. Storage takes it with
 * the session of whoever is signed in (policy document_inbox_insert). XMLHttpRequest and not
 * the Supabase client, because fetch does not report the progress of an upload.
 */

export type Upload = (
  path: string,
  file: Blob,
  options: { onProgress: (percent: number) => void; signal: AbortSignal },
) => Promise<"ok" | "error">;

export const uploadToInbox: Upload = async (path, file, { onProgress, signal }) => {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } = getPublicEnv();
  const { data } = await createClient().auth.getSession();
  if (!data.session || signal.aborted) return "error";
  const token = data.session.access_token;
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${url}/storage/v1/object/${INBOX_BUCKET}/${path}`);
    request.setRequestHeader("apikey", key);
    request.setRequestHeader("authorization", `Bearer ${token}`);
    request.setRequestHeader("content-type", file.type);
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status !== 200) console.error(`document upload: ${request.status}`);
      resolve(request.status === 200 ? "ok" : "error");
    };
    request.onerror = () => resolve("error");
    request.onabort = () => resolve("error");
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });
};
