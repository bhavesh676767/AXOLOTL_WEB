export function paymentPriority(status) {
  return { failed: 0, created: 1, authorized: 2, refunded: 3, captured: 4 }[status] ?? -1;
}

export function isUnattemptedOrder(order, orderId, amountPaise) {
  return order?.id === orderId && order?.amount === amountPaise
    && order?.currency === 'INR' && order?.status === 'created' && order?.attempts === 0;
}
