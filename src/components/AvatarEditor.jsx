import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Minus, Plus, X } from 'lucide-react';
import { avatarUrl } from '../lib/profile';
import DefaultAvatar from './DefaultAvatar';

const SIZE = 240;

export default function AvatarEditor({ currentPath, onChange, preview, profileColor }) {
  const inputRef = useRef(null);
  const imageRef = useRef(null);
  const dragRef = useRef(null);
  const [source, setSource] = useState('');
  const [image, setImage] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);

  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError('Choose a JPG, PNG, or WebP image under 8 MB.');
      return;
    }
    setError('');
    const url = URL.createObjectURL(file);
    const nextImage = new Image();
    nextImage.onload = () => {
      setImage(nextImage);
      setSource(url);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setEditing(true);
    };
    nextImage.onerror = () => { URL.revokeObjectURL(url); setError('Could not open that image.'); };
    nextImage.src = url;
  };

  const geometry = image ? (() => {
    const base = Math.max(SIZE / image.width, SIZE / image.height) * zoom;
    return { width: image.width * base, height: image.height * base };
  })() : null;
  const bounds = geometry ? { x: Math.max(0, (geometry.width - SIZE) / 2), y: Math.max(0, (geometry.height - SIZE) / 2) } : { x: 0, y: 0 };
  const clamp = (value, max) => Math.max(-max, Math.min(max, value));
  const drag = (event) => {
    if (!dragRef.current) return;
    setOffset({
      x: clamp(dragRef.current.x + event.clientX - dragRef.current.clientX, bounds.x),
      y: clamp(dragRef.current.y + event.clientY - dragRef.current.clientY, bounds.y),
    });
  };

  const finish = async () => {
    if (!image || !geometry) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const context = canvas.getContext('2d');
    const factor = 512 / SIZE;
    context.drawImage(image, (SIZE - geometry.width) / 2 * factor + offset.x * factor,
      (SIZE - geometry.height) / 2 * factor + offset.y * factor,
      geometry.width * factor, geometry.height * factor);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', .86));
    if (!blob || blob.size > 2 * 1024 * 1024) { setError('Could not prepare that photo. Try a different one.'); return; }
    onChange(blob, canvas.toDataURL('image/webp', .86));
    setEditing(false);
  };

  const visible = preview || avatarUrl(currentPath);
  return (
    <div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} aria-label="Choose profile photo" />
      <button type="button" onClick={() => inputRef.current?.click()} className="group relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[1.7rem] border border-[#0b6a6d]/15 bg-[#d8ece6] text-[#0b6a6d] transition hover:border-[#0b6a6d] focus-visible:outline-2 focus-visible:outline-[#0b807b]" aria-label="Change profile photo">
        {visible ? <img src={visible} alt="Your profile preview" className={`h-full w-full ${visible.includes('/assets/pfp-presets/') ? 'object-contain' : 'object-cover'}`} /> : <DefaultAvatar color={profileColor} className="h-full w-full" />}
        <span className="absolute inset-x-0 bottom-0 flex justify-center bg-[#061d20]/80 py-1 text-white"><Camera className="h-4 w-4" /></span>
      </button>
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9c3131]">{error}</p>}
      {editing && geometry && (
        <div className="fixed inset-0 z-[150] grid place-items-center bg-[#071b1d]/75 p-4" role="dialog" aria-modal="true" aria-label="Adjust profile photo">
          <div className="w-full max-w-sm rounded-[1.7rem] bg-white p-5 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">Adjust photo</h2><button type="button" onClick={() => setEditing(false)} aria-label="Close photo editor" className="rounded-full p-2 hover:bg-[#eff4f2]"><X className="h-5 w-5" /></button></div>
            <p className="mt-1 text-xs text-[#62716d]">Drag to position, then zoom to fit.</p>
            <div ref={imageRef} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); dragRef.current = { clientX: event.clientX, clientY: event.clientY, ...offset }; }} onPointerMove={drag} onPointerUp={() => { dragRef.current = null; }} className="relative mx-auto mt-5 h-[240px] w-[240px] touch-none overflow-hidden rounded-[1.5rem] bg-[#d8ece6] cursor-grab active:cursor-grabbing">
              <img src={source} alt="Crop preview" draggable="false" className="pointer-events-none absolute max-w-none select-none" style={{ width: geometry.width, height: geometry.height, left: (SIZE - geometry.width) / 2 + offset.x, top: (SIZE - geometry.height) / 2 + offset.y }} />
            </div>
            <div className="mt-5 flex items-center gap-3"><Minus className="h-4 w-4" /><input aria-label="Photo zoom" type="range" min="1" max="2.5" step="0.01" value={zoom} onChange={(event) => { const next = Number(event.target.value); const ratio = next / zoom; setZoom(next); setOffset((current) => ({ x: clamp(current.x * ratio, (image.width * Math.max(SIZE / image.width, SIZE / image.height) * next - SIZE) / 2), y: clamp(current.y * ratio, (image.height * Math.max(SIZE / image.width, SIZE / image.height) * next - SIZE) / 2) })); }} className="w-full accent-[#0b807b]" /><Plus className="h-4 w-4" /></div>
            <button type="button" onClick={finish} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b6a6d] px-5 py-3 font-bold text-white hover:bg-[#08575a]"><Check className="h-4 w-4" /> Use photo</button>
          </div>
        </div>
      )}
    </div>
  );
}
