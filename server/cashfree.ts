import crypto from 'crypto';

const SANDBOX_BASE_URL = 'https://sandbox.cashfree.com/pg';
const API_VERSION = '2025-01-01';

function cleanEnv(val?: string): string {
  if (!val) return '';
  return val.trim().replace(/^["']|["']$/g, '');
}

export interface CashfreeConfigStatus {
  configured: boolean;
  hasAppId: boolean;
  hasSecretKey: boolean;
  isSandboxPrefixSafe: boolean;
  message?: string;
}

export function getCashfreeSandboxStatus(): CashfreeConfigStatus {
  const appId = cleanEnv(process.env.CASHFREE_SANDBOX_APP_ID);
  const secretKey = cleanEnv(process.env.CASHFREE_SANDBOX_SECRET_KEY);
  const hasAppId = appId.length > 6;
  const hasSecretKey = secretKey.length > 6;
  const isSandboxPrefixSafe = !hasAppId || appId.toUpperCase().startsWith('TEST');

  if (hasAppId && !isSandboxPrefixSafe) {
    return {
      configured: false,
      hasAppId,
      hasSecretKey,
      isSandboxPrefixSafe: false,
      message: 'Blocked for safety: only Cashfree Sandbox credentials (starting with TEST) are permitted in this prototype.',
    };
  }

  return {
    configured: hasAppId && hasSecretKey && isSandboxPrefixSafe,
    hasAppId,
    hasSecretKey,
    isSandboxPrefixSafe,
  };
}

function getHeaders(): Record<string, string> {
  const appId = cleanEnv(process.env.CASHFREE_SANDBOX_APP_ID);
  const secretKey = cleanEnv(process.env.CASHFREE_SANDBOX_SECRET_KEY);
  if (!appId || !secretKey) {
    throw new Error('CASHFREE_SANDBOX_APP_ID and CASHFREE_SANDBOX_SECRET_KEY are not set in Settings > Secrets.');
  }
  if (!appId.toUpperCase().startsWith('TEST')) {
    throw new Error('Only Cashfree Sandbox (TEST) App IDs are allowed in this prototype.');
  }
  return {
    'Content-Type': 'application/json',
    'x-api-version': API_VERSION,
    'x-client-id': appId,
    'x-client-secret': secretKey,
  };
}

export async function createSandboxOrder(params: {
  orderAmount: number;
  customerId?: string;
  customerPhone?: string;
  orderNote?: string;
}): Promise<Record<string, unknown>> {
  const orderId = `CF_HUB_TEST_${Date.now()}`;
  const res = await fetch(`${SANDBOX_BASE_URL}/orders`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify({
      order_id: orderId,
      order_amount: Number(params.orderAmount.toFixed(2)),
      order_currency: 'INR',
      order_note: params.orderNote || 'Synthetic test order from Cashfree Merchant Intelligence Hub',
      customer_details: {
        customer_id: params.customerId || 'demo_cust_001',
        customer_phone: params.customerPhone || '9999999999',
        customer_email: 'sandbox-demo@example.com',
      },
      order_meta: {
        return_url: `${process.env.APP_URL || 'https://example.com'}/?order_id={order_id}`,
      },
    }),
  });

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const msg = typeof data.message === 'string' ? data.message : `Cashfree Sandbox error (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export async function getSandboxOrderDetails(orderId: string): Promise<{
  order: Record<string, unknown>;
  payments: Array<Record<string, unknown>>;
}> {
  const safeOrderId = encodeURIComponent(orderId.trim());
  const headers = getHeaders();

  const [orderRes, paymentsRes] = await Promise.all([
    fetch(`${SANDBOX_BASE_URL}/orders/${safeOrderId}`, { headers }),
    fetch(`${SANDBOX_BASE_URL}/orders/${safeOrderId}/payments`, { headers }),
  ]);

  const orderData = (await orderRes.json()) as Record<string, unknown>;
  if (!orderRes.ok) {
    const msg = typeof orderData.message === 'string' ? orderData.message : `Order lookup failed (HTTP ${orderRes.status})`;
    throw new Error(msg);
  }

  let paymentsData: Array<Record<string, unknown>> = [];
  if (paymentsRes.ok) {
    const parsed = await paymentsRes.json();
    if (Array.isArray(parsed)) paymentsData = parsed;
  }

  return { order: orderData, payments: paymentsData };
}

export function verifyCashfreeWebhookSignature(
  rawBody: string,
  timestamp: string,
  signature: string
): boolean {
  const secretKey = cleanEnv(process.env.CASHFREE_SANDBOX_SECRET_KEY);
  if (!secretKey || !timestamp || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secretKey)
    .update(timestamp + rawBody)
    .digest('base64');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
