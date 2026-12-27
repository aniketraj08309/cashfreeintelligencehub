import type { MerchantSegment, TransactionRecord } from '../types';

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | undefined>>): void {
  const escape = (val: string | number | boolean | undefined) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const FORBIDDEN_COLUMN_REGEX = /(card_?num|pan|cvv|cvc|otp|upi_?pin|secret|password|auth_?code)/i;

const VALID_METHODS: TransactionRecord['paymentMethod'][] = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Wallet',
  'Pay Later',
];

const VALID_SEGMENTS: MerchantSegment[] = [
  'D2C and ecommerce',
  'Fashion and lifestyle',
  'Food and beverage',
  'Education',
  'SaaS',
  'Travel',
  'Subscription businesses',
  'Other',
];

export function parseTransactionsCsv(raw: string): {
  records: Array<{
    orderId: string;
    transactionId: string;
    timestamp: string;
    paymentMethod: TransactionRecord['paymentMethod'];
    amount: number;
    status: TransactionRecord['status'];
    failureReason: string;
    merchantSegment: MerchantSegment;
  }>;
  error?: string;
  strippedSensitiveColumns: string[];
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { records: [], error: 'CSV must include a header row and at least one transaction row.', strippedSensitiveColumns: [] };
  }

  const splitCsvLine = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const strippedSensitiveColumns = headers.filter((h) => FORBIDDEN_COLUMN_REGEX.test(h));

  const idxOf = (names: string[]) => headers.findIndex((h) => names.includes(h));
  const iOrder = idxOf(['order_id', 'orderid', 'order']);
  const iTxn = idxOf(['transaction_id', 'txn_id', 'cf_payment_id', 'transactionid']);
  const iDate = idxOf(['date', 'timestamp', 'datetime', 'occurred_at', 'created_at']);
  const iMethod = idxOf(['payment_method', 'method', 'instrument']);
  const iAmount = idxOf(['amount', 'order_amount', 'payment_amount']);
  const iStatus = idxOf(['status', 'payment_status', 'txn_status']);
  const iReason = idxOf(['failure_reason', 'reason', 'error_reason', 'error_code']);
  const iSeg = idxOf(['merchant_segment', 'segment', 'category']);

  if (iStatus === -1 || iAmount === -1) {
    return {
      records: [],
      error: 'CSV requires at least "amount" and "status" columns (recommended: order_id, transaction_id, timestamp, payment_method, amount, status, failure_reason, merchant_segment).',
      strippedSensitiveColumns,
    };
  }

  const records = lines.slice(1, 501).map((line, i) => {
    const cols = splitCsvLine(line);
    const rawMethod = (cols[iMethod] || 'UPI').toLowerCase();
    const matchedMethod =
      VALID_METHODS.find((m) => m.toLowerCase() === rawMethod) ||
      (rawMethod.includes('credit')
        ? 'Credit Card'
        : rawMethod.includes('debit')
        ? 'Debit Card'
        : rawMethod.includes('net') || rawMethod.includes('bank')
        ? 'Net Banking'
        : rawMethod.includes('wallet')
        ? 'Wallet'
        : rawMethod.includes('later') || rawMethod.includes('bnpl')
        ? 'Pay Later'
        : 'UPI');

    const rawStatus = (cols[iStatus] || '').toLowerCase();
    const status: TransactionRecord['status'] = rawStatus.includes('pend') || rawStatus.includes('active')
      ? 'Pending'
      : rawStatus.includes('fail') || rawStatus.includes('drop') || rawStatus.includes('declin')
      ? 'Failure'
      : 'Success';

    const amountNum = Number((cols[iAmount] || '0').replace(/[^0-9.]/g, ''));
    const rawSeg = (cols[iSeg] || '').toLowerCase();
    const merchantSegment = VALID_SEGMENTS.find((s) => s.toLowerCase() === rawSeg) || 'D2C and ecommerce';

    return {
      orderId: cols[iOrder] || `ORD-CSV-${Date.now()}-${i + 1}`,
      transactionId: cols[iTxn] || `TXN-CSV-${i + 1}`,
      timestamp: cols[iDate] || new Date().toISOString(),
      paymentMethod: matchedMethod,
      amount: Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 100,
      status,
      failureReason: status === 'Success' ? '' : cols[iReason] || (status === 'Pending' ? 'AWAITING_BANK_CONFIRMATION' : 'UNKNOWN_FAILURE'),
      merchantSegment,
    };
  });

  return { records, strippedSensitiveColumns };
}

export async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}
