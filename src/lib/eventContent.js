import { supabase } from './supabase';

export async function loadEventSnapshot(signal) {
  const { data, error } = await supabase.rpc('event_public_snapshot').abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function loadPromptDocument(signal) {
  const { data, error } = await supabase.rpc('event_prompt_document').abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function eventImageUrl(path) {
  if (!path) return '';
  const { data, error } = await supabase.storage.from('event-media').createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}

export async function uploadEventImage(userId, file) {
  if (!file?.type?.startsWith('image/') || file.size > 5 * 1024 * 1024)
    throw new Error('Choose an image under 5 MB.');
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve; image.onerror = () => reject(new Error('Could not read that image.'));
      image.src = objectUrl;
    });
    const scale = Math.min(1, 1600 / image.width, 1200 / image.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('The image remains over 2 MB. Choose a smaller one.');
    const path = `${userId}/${crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage.from('event-media').upload(path, blob, { contentType: 'image/webp', upsert: false });
    if (error) throw new Error('Could not upload the image.');
    const registered = await supabase.rpc('register_event_media', { p_path: path });
    if (registered.error) throw new Error('Could not attach the image.');
    return path;
  } finally { URL.revokeObjectURL(objectUrl); }
}
