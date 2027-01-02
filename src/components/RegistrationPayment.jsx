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
  const [paymentState, setPaymentState] = useState(null);
  const onPaidRef = useRef(onPaid);
  const completedCheckout = useRef(false);
  const verifyingCheckout = useRef(false);
  onPaidRef.current = onPaid;
  useEffect(() => {
    let active = true;
    callPayment('status').then((data) => { if (!active) return; setCheckoutEnabled(Boolean(data.checkoutEnabled)); setPaymentState(data); if (registrationComplete(data.status)) onPaidRef.current(); }).catch(() => { if (active) setMessage('Could not check your payment yet. Check status before paying again.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!paymentState || paymentState.canPay || registrationComplete(paymentState.status)) return undefined;
    const timer = window.setInterval(() => {
      callPayment('status').then((data) => {
        setPaymentState(data);
        if (registrationComplete(data.status)) onPaidRef.current();
      }).catch(() => setMessage('Payment verification is delayed. If money was deducted, please do not pay again.'));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [paymentState?.state, paymentState?.canPay, paymentState?.status]);
  const pay = async () => {
    completedCheckout.current = false;
    verifyingCheckout.current = false;
    setBusy(true); setMessage('');
    try {
      const [order] = await Promise.all([callPayment('create'), loadCheckout()]);
      if (registrationComplete(order.status)) { onPaid(); setBusy(false); return; }
      setPaymentState({ state: 'initiated', canPay: false, orderId: order.orderId });
      const checkout = new window.Razorpay({ key: order.keyId, amount: order.amount, currency: order.currency,
        name: 'AXOLOTL', description: 'Game Jam registration', order_id: order.orderId,
        prefill: { email: user.email || '' }, theme: { color: '#111317' },
        handler: async (result) => {
          verifyingCheckout.current = true;
          try {
            const verified = await callPayment('verify', { orderId: result.razorpay_order_id, paymentId: result.razorpay_payment_id, signature: result.razorpay_signature });
            setPaymentState(verified);
            if (registrationComplete(verified.status)) { completedCheckout.current = true; onPaid(); }
            else setMessage('We are confirming your transaction. You do not need to pay again.');
          } catch { setPaymentState({ state: 'verification_pending', canPay: false, orderId: order.orderId }); setMessage('Payment may have succeeded. Please check status before trying again.'); }
          finally { verifyingCheckout.current = false; setBusy(false); }
        },
        modal: { ondismiss: () => { if (completedCheckout.current || verifyingCheckout.current) return; setBusy(false); setPaymentState({ state: 'verification_pending', canPay: false, orderId: order.orderId }); setMessage('Checkout closed. Checking whether a payment started…'); callPayment('refresh').then((data) => { setPaymentState(data); if (registrationComplete(data.status)) onPaidRef.current(); else setMessage(data.canPay ? 'No payment started. You can try again safely.' : 'This payment may still be processing. Check its status before trying again.'); }).catch(() => setMessage('Verification is delayed. If money was deducted, please do not pay again.')); } },
      });
      checkout.on('payment.failed', () => { setMessage('The transaction did not complete. Check its status before retrying.'); setPaymentState({ state: 'verification_pending', canPay: false, orderId: order.orderId }); setBusy(false); });
      checkout.open();
    } catch (error) { setMessage(error.message); setBusy(false); }
  };
  const check = async () => {
    setBusy(true); setMessage('');
    try {
      const data = await callPayment('refresh');
      setPaymentState(data);
      if (registrationComplete(data.status)) onPaid();
      else setMessage(data.state === 'processing' || data.state === 'pending' || data.state === 'verification_pending'
        ? 'Your transaction is still being checked. You do not need to pay again.'
        : data.canPay ? 'No completed payment found. You can safely continue checkout.' : 'Verification is delayed. If money was deducted, please do not pay again.');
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
  return <section className={`text-[#111317] ${compact ? 'w-full max-w-[640px] rounded-[20px] border-[2px] border-[#171717] bg-gradient-to-br from-[#f2f2f2] to-[#d9d9d9] p-4 sm:p-5' : 'mx-auto mt-8 w-full max-w-[580px] rounded-[24px] border-[2px] border-[#171717] bg-[#fffdf7] p-5 sm:p-7'}`}>
    <div className="flex items-center gap-3"><span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#ffe585]"><CreditCard className="h-5 w-5" aria-hidden="true" /></span><h2 className="font-malevice text-[clamp(1.5rem,4vw,2rem)] font-black leading-tight">Confirm your place.</h2></div>
    <p className="mt-2 max-w-[52ch] text-sm leading-5 text-[#4d5552]">{checkoutEnabled ? compact ? 'Pay ₹799 to confirm your spot in the jam.' : 'Your profile is saved. Pay ₹799 to confirm your spot in the jam, or pay later from your dashboard.' : 'Your profile is saved. You can enter the dashboard and complete payment when checkout is available.'}</p>
    {paymentState?.state && paymentState.state !== 'not_initiated' && <p role="status" className="mt-3 rounded-xl border border-[#adb6ac] bg-white/70 px-3 py-2 text-sm font-semibold">{paymentState.canPay ? 'Ready for checkout' : paymentState.state === 'successful' ? 'Payment confirmed' : ['processing', 'pending'].includes(paymentState.state) ? 'Payment processing' : ['verification_pending', 'unknown'].includes(paymentState.state) ? 'Verification delayed — check status or contact support' : 'Checking payment status'}{paymentState.orderId && <span className="mt-0.5 block break-all text-xs font-normal text-[#59645e]">Reference: {paymentState.orderId}</span>}</p>}
    <div className="mt-4 flex flex-wrap gap-2">{checkoutEnabled && <button type="button" onClick={pay} disabled={busy || paymentState?.canPay === false} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-[#111317] bg-[#111317] px-5 text-sm font-bold text-white transition hover:bg-[#303334] disabled:opacity-50">{busy ? 'Please wait…' : 'Pay ₹799'} <ArrowRight className="h-4 w-4" /></button>}{!compact && <button type="button" onClick={() => navigateTo('#projects')} className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-transparent px-5 text-sm font-bold text-[#111317] transition hover:bg-[#f2f0e8]">Pay later</button>}</div>
    {checkoutEnabled && <form onSubmit={redeem} className="mt-4 border-t border-[#d7d4c9] pt-4"><label htmlFor={compact ? 'coupon-compact' : 'coupon-full'} className="block text-xs font-bold">Have a coupon?</label><div className="mt-2 flex gap-2"><input id={compact ? 'coupon-compact' : 'coupon-full'} type="text" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} maxLength={80} autoComplete="off" placeholder="Enter code" className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-[#171717] bg-white px-3 text-sm text-[#111317] outline-none placeholder:text-[#7a837f] focus-visible:ring-2 focus-visible:ring-[#0b807b]" /><button type="submit" disabled={busy || !couponCode.trim()} className="min-h-11 shrink-0 rounded-xl border-2 border-[#171717] bg-white px-4 text-sm font-bold text-[#111317] transition hover:bg-[#f2f0e8] disabled:opacity-50">Apply</button></div></form>}
    <button type="button" onClick={check} disabled={busy} className="mt-3 text-xs font-bold text-[#386c69] underline underline-offset-4 disabled:opacity-50">Already paid? Check status</button>
    {message && <p role="status" className="mt-3 rounded-xl bg-[#f1eee7] px-3 py-2 text-sm text-[#313a37]">{message}</p>}
  </section>;
}
