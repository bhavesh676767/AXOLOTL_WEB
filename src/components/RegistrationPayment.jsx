import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CreditCard } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { navigateTo } from '../utils/navigation';

const scriptUrl = 'https://checkout.razorpay.com/v1/checkout.js';
async function callPayment(action, body = {}) {
  const { data, error } = await supabase.functions.invoke(`registration-payment?action=${action}`, { body });
  if (error) throw new Error(data?.error || 'Could not check payment. Please try again.');
  return data;
}
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load secure checkout. Please retry.'));
    document.head.appendChild(script);
  });
}

export default function RegistrationPayment({ user, onPaid, compact = false }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  useEffect(() => {
    let active = true;
    callPayment('status').then((data) => { if (!active) return; setCheckoutEnabled(Boolean(data.checkoutEnabled)); if (data.status === 'paid' || data.status === 'exempt') onPaidRef.current(); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const pay = async () => {
    setBusy(true); setMessage('');
    try {
      const [order] = await Promise.all([callPayment('create'), loadCheckout()]);
      if (order.status === 'paid' || order.status === 'exempt') { onPaid(); return; }
      const checkout = new window.Razorpay({ key: order.keyId, amount: order.amount, currency: order.currency,
        name: 'AXOLOTL', description: 'Game Jam registration', order_id: order.orderId,
        prefill: { email: user.email || '' }, theme: { color: '#111317' },
        handler: async (result) => {
          try {
            const verified = await callPayment('verify', { orderId: result.razorpay_order_id, paymentId: result.razorpay_payment_id, signature: result.razorpay_signature });
            if (verified.status === 'paid') onPaid();
            else setMessage('Payment received. Confirmation is processing; check again shortly.');
          } catch { setMessage('Payment may have succeeded. Check status before trying again.'); }
          finally { setBusy(false); }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on('payment.failed', () => { setMessage('Payment did not complete. You can retry.'); setBusy(false); });
      checkout.open();
    } catch (error) { setMessage(error.message); setBusy(false); }
  };
  const check = async () => {
    setBusy(true); setMessage('');
    try {
      const data = await callPayment('status');
      if (data.status === 'paid' || data.status === 'exempt') onPaid();
      else setMessage('No completed payment found yet. If you were charged, wait a moment and check again.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  return <section className={compact ? 'rounded-[22px] border-[2px] border-[#171717] bg-gradient-to-br from-[#f2f2f2] to-[#d9d9d9] p-6' : 'mx-auto mt-8 max-w-xl rounded-[24px] border-[2px] border-[#171717] bg-white p-7 sm:p-10'}>
    <CreditCard className="h-7 w-7" aria-hidden="true" />
    <h2 className="mt-3 font-malevice text-3xl font-black">Complete your registration</h2>
    <p className="mt-2 text-sm leading-6 text-[#3d4545]">{checkoutEnabled ? 'Your profile is saved. Pay ₹799 to confirm your place in the jam.' : 'Your profile is saved. Payments will open soon; you can enter the dashboard now.'}</p>
    <div className="mt-6 flex flex-wrap items-center gap-3">{checkoutEnabled && <button type="button" onClick={pay} disabled={busy} className="rounded-xl bg-[#111317] px-6 py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Please wait…' : 'Pay ₹799'} <ArrowRight className="ml-1 inline h-4 w-4" /></button>}<button type="button" onClick={check} disabled={busy} className="rounded-xl border border-[#171717] px-4 py-3.5 text-sm font-semibold disabled:opacity-50">Check payment</button></div>
    {!compact && <button type="button" onClick={() => navigateTo('#projects')} className="mt-5 text-sm font-semibold underline">Pay later and enter dashboard</button>}
    {message && <p role="status" className="mt-4 text-sm">{message}</p>}
  </section>;
}
