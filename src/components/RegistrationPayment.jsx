import { useEffect, useRef, useState } from 'react';
import { ArrowRight, CreditCard } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { navigateTo } from '../utils/navigation';

const scriptUrl = 'https://checkout.razorpay.com/v1/checkout.js';
const registrationComplete = (status) => status === 'paid' || status === 'comped' || status === 'exempt';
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
  const [couponCode, setCouponCode] = useState('');
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  useEffect(() => {
    let active = true;
    callPayment('status').then((data) => { if (!active) return; setCheckoutEnabled(Boolean(data.checkoutEnabled)); if (registrationComplete(data.status)) onPaidRef.current(); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const pay = async () => {
    setBusy(true); setMessage('');
    try {
      const [order] = await Promise.all([callPayment('create'), loadCheckout()]);
      if (registrationComplete(order.status)) { onPaid(); setBusy(false); return; }
      const checkout = new window.Razorpay({ key: order.keyId, amount: order.amount, currency: order.currency,
        name: 'AXOLOTL', description: 'Game Jam registration', order_id: order.orderId,
        prefill: { email: user.email || '' }, theme: { color: '#111317' },
        handler: async (result) => {
          try {
            const verified = await callPayment('verify', { orderId: result.razorpay_order_id, paymentId: result.razorpay_payment_id, signature: result.razorpay_signature });
            if (registrationComplete(verified.status)) onPaid();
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
      if (registrationComplete(data.status)) onPaid();
      else setMessage('No completed payment found yet. If you were charged, wait a moment and check again.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  const redeem = async (event) => {
    event.preventDefault();
    if (!couponCode.trim() || busy) return;
    setBusy(true); setMessage('');
    try {
      const data = await callPayment('redeem', { code: couponCode.trim() });
      if (registrationComplete(data.status)) onPaid();
      else setMessage('Could not apply this code. Please try again.');
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  };
  return <section className={`text-[#111317] ${compact ? 'rounded-[22px] border-[2px] border-[#171717] bg-gradient-to-br from-[#f2f2f2] to-[#d9d9d9] p-6' : 'mx-auto mt-8 w-full max-w-[640px] rounded-[26px] border-[2px] border-[#171717] bg-[#fffdf7] p-6 sm:p-10'}`}>
    <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#ffe585]"><CreditCard className="h-6 w-6" aria-hidden="true" /></span>
    <h2 className="mt-5 font-malevice text-[clamp(2rem,5vw,2.8rem)] font-black leading-tight">Confirm your place.</h2>
    <p className="mt-3 max-w-[46ch] text-sm leading-6 text-[#4d5552]">{checkoutEnabled ? 'Your profile is saved. Pay ₹799 to confirm your spot in the jam, or pay later from your dashboard.' : 'Your profile is saved. You can enter the dashboard and complete payment when checkout is available.'}</p>
    <div className="mt-6 flex flex-col gap-3 sm:flex-row">{checkoutEnabled && <button type="button" onClick={pay} disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-[#111317] bg-[#111317] px-6 text-sm font-bold text-white transition hover:bg-[#303334] disabled:opacity-50">{busy ? 'Please wait…' : 'Pay ₹799'} <ArrowRight className="h-4 w-4" /></button>}{!compact && <button type="button" onClick={() => navigateTo('#projects')} className="inline-flex min-h-12 items-center justify-center rounded-xl border-2 border-[#171717] bg-transparent px-6 text-sm font-bold text-[#111317] transition hover:bg-[#f2f0e8]">Pay later</button>}</div>
    {checkoutEnabled && <form onSubmit={redeem} className="mt-7 border-t border-[#d7d4c9] pt-6"><label htmlFor={compact ? 'coupon-compact' : 'coupon-full'} className="block text-xs font-bold">Have a coupon?</label><div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id={compact ? 'coupon-compact' : 'coupon-full'} type="text" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} maxLength={80} autoComplete="off" placeholder="Enter code" className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-[#171717] bg-white px-4 text-sm text-[#111317] outline-none placeholder:text-[#7a837f] focus-visible:ring-2 focus-visible:ring-[#0b807b]" /><button type="submit" disabled={busy || !couponCode.trim()} className="min-h-12 rounded-xl border-2 border-[#171717] bg-white px-5 text-sm font-bold text-[#111317] transition hover:bg-[#f2f0e8] disabled:opacity-50">Apply code</button></div></form>}
    <button type="button" onClick={check} disabled={busy} className="mt-5 text-xs font-bold text-[#386c69] underline underline-offset-4 disabled:opacity-50">Already paid? Check status</button>
    {message && <p role="status" className="mt-4 rounded-xl bg-[#f1eee7] px-4 py-3 text-sm text-[#313a37]">{message}</p>}
  </section>;
}
