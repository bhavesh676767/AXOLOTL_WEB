import { useEffect, useRef } from 'react';
import { ArrowLeft } from 'lucide-react';

export default function AuthLayout({ register = false, profileEdit = false, redesign = null, onBack, children }) {
  const videoRef = useRef(null);
  const backdropRef = useRef(null);
  const media = profileEdit ? '/assets/profile-edit-panel' : register ? '/assets/register-panel' : '/assets/sign-in-panel';
  const poster = media + '.jpg';

  useEffect(() => {
    const video = videoRef.current;
    const canvas = backdropRef.current;
    const context = canvas.getContext('2d');
    let frame;
    let retried = false;

    // Mirror the panel at low resolution so the blurred layer needs no second player.
    function draw() {
      if (!context || video.readyState < 2) return;
      if (canvas.width !== 480) {
        canvas.width = 480;
        canvas.height = Math.round(480 * video.videoHeight / video.videoWidth);
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    function nextFrame() {
      draw();
      frame = video.requestVideoFrameCallback(nextFrame);
    }

    function resume() {
      if (document.hidden) { video.pause(); return; }
      if (video.error) {
        if (retried) return;
        retried = true;
        video.load();
      }
      if (video.paused) video.play().catch(() => {});
    }

    if (video.requestVideoFrameCallback) nextFrame();
    else video.addEventListener('timeupdate', draw);
    video.addEventListener('error', resume);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    resume();
    return () => {
      if (frame !== undefined) video.cancelVideoFrameCallback(frame);
      video.removeEventListener('timeupdate', draw);
      video.removeEventListener('error', resume);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
    };
  }, [media]);

  return (
    <main className={`relative grid min-h-screen place-items-center overflow-hidden bg-[#d6e1dc] p-4 ${profileEdit ? 'profile-edit-page' : ''} ${redesign ? `auth-redesign-page auth-${redesign}-page` : ''}`}>
      <canvas
        ref={backdropRef}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full scale-[1.03] bg-cover bg-center object-cover opacity-[.92] blur-[4px]"
        style={{ backgroundImage: 'url(' + poster + ')' }}
      />
      <div aria-hidden="true" className="absolute inset-0 bg-[#fffdf7]/[.08]" />
      <div className="auth-shell relative isolate grid w-full max-w-[1320px] overflow-hidden rounded-[1.75rem] bg-[#fffdf7] p-3 shadow-[0_28px_80px_rgba(27,42,41,.26)] sm:rounded-[2rem] sm:p-4 md:grid-cols-[minmax(280px,36%)_minmax(0,1fr)]">
        <div className="auth-art relative isolate min-h-[240px] overflow-hidden rounded-[1.3rem] bg-[#155f69] md:min-h-full">
          <video
            ref={videoRef}
            src={media + '.mp4'}
            poster={poster}
            autoPlay loop muted playsInline preload="auto"
            className="absolute inset-0 h-full w-full object-cover"
            aria-label={profileEdit ? 'Animated ocean surface' : register ? 'Animated game jam scene' : 'Hand-drawn boat sailing on ocean waves'}
          />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#07313c]/35 via-transparent to-white/10" />
          <div className="auth-art-label absolute bottom-5 left-5 rounded-full bg-[#fffdf7]/90 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em] text-[#124b52] backdrop-blur">
            {register ? 'Make something wild' : '48-hour game jam'}
          </div>
        </div>
        <section className={`auth-form-panel relative z-10 flex flex-col bg-white px-6 py-6 text-[#07090e] sm:px-9 lg:px-10 ${register ? 'min-h-[540px]' : 'min-h-[480px]'}`}>
          <button
            type="button"
            onClick={onBack}
            className="auth-back -ml-3.5 mb-3 inline-flex w-fit items-center gap-2 px-3.5 py-2 text-xs font-semibold transition-colors hover:text-[#0b807b] focus-visible:outline-[#0b807b]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back
          </button>
          {children}
          <div className="auth-footer mx-auto mt-5 flex w-full max-w-[38rem] flex-col gap-3 border-t border-[#171a1d]/10 pt-4 text-[#171a1d] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3"><span className="font-malevice text-[26px] font-black leading-none tracking-[-.02em]">AXOLOTL</span><span className="relative top-px max-w-[8rem] text-[8px] font-bold uppercase leading-[1.25] tracking-[.1em] text-[#171a1d]/45">Build the unbuildable</span></div>
            <nav aria-label="Legal" className="flex self-end gap-5 text-[11px] font-semibold text-[#171a1d]/55 sm:self-auto">
              <a href="/privacy.html" className="py-1 hover:text-[#0b807b] hover:underline">Privacy</a>
              <a href="/terms.html" className="py-1 hover:text-[#0b807b] hover:underline">Terms</a>
            </nav>
          </div>
        </section>
      </div>
    </main>
  );
}
