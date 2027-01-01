import { supabase } from './supabase';

export async function qaCall(name, args = {}, signal) {
  const request = supabase.rpc(name, args);
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw error;
  return data;
}

export function questionError(error) {
  const message = error?.message || '';
  if (/wait|limit|too many/i.test(message)) return message;
  if (/title|description|content|subject|reason|category|image|answer|reply|closed|unavailable|edit|length|private|HTML/i.test(message)) return message;
  if (/access|permission|member|organizer|cannot|vote/i.test(message)) return 'You do not have permission for that action.';
  return 'Something went wrong. Please retry.';
}

export async function uploadQuestionImage(file) {
  if (!file.type.startsWith('image/') || file.size > 6 * 1024 * 1024) throw new Error('Choose an image under 6 MB.');
  const imageUrl = URL.createObjectURL(file);
  let blob;
  try {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = imageUrl; });
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(32, Math.round(image.width * scale));
    canvas.height = Math.max(32, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.78));
  } finally { URL.revokeObjectURL(imageUrl); }
  if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('Image is still over 2 MB. Choose a smaller one.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to upload.');
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/qa-media`, {
    method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'image/webp' }, body: blob,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.path) throw new Error(result.error || 'Upload failed. Please retry.');
  return result.path;
}

export async function questionImageUrls(paths) {
  return Promise.all(paths.map(async (path) => {
    const { data, error } = await supabase.storage.from('qa-media').createSignedUrl(path, 3600);
    return error ? null : data.signedUrl;
  }));
}
