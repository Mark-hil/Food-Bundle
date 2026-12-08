import { supabase } from './supabase';

export interface OrderSmsRecord {
  id: string;
  status?: string;
  delivery_phone?: string | null;
  phone?: string | null;
  student_id?: string | null;
  pickup_pin?: string | null;
}

/**
 * Triggers the `send-sms` Supabase Edge Function in the background.
 * Non-blocking: any SMS error is caught and logged so it never interrupts
 * checkout, payment verification, or order status updates.
 */
export async function notifyOrderSms(params: {
  type: 'INSERT' | 'UPDATE';
  isGuest?: boolean;
  record: OrderSmsRecord;
  oldStatus?: string;
}): Promise<void> {
  try {
    await supabase.functions.invoke('send-sms', {
      body: {
        type: params.type,
        table: params.isGuest ? 'guest_orders' : 'orders',
        record: params.record,
        old_record: params.oldStatus ? { status: params.oldStatus } : undefined,
      },
    });
  } catch (err) {
    console.warn('SMS notification skipped or failed:', err);
  }
}

/**
 * Sends a direct SMS to a Parent / Guardian's phone number with the student's
 * Food Bundle payment link via the `send-sms` Supabase Edge Function (Arkesel).
 */
export async function sendGuardianSponsorSms(params: {
  guardianPhone: string;
  orderId?: string;
  guestOrderId?: string;
  bundleId?: string;
  studentName?: string;
  bundleName?: string;
  amount?: number;
  paymentUrl?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('send-sms', {
      body: {
        type: 'SPONSOR_PAYMENT_REQUEST',
        guardian_phone: params.guardianPhone,
        order_id: params.orderId,
        guest_order_id: params.guestOrderId,
        bundle_id: params.bundleId,
        student_name: params.studentName,
        bundle_name: params.bundleName,
        amount: params.amount,
        payment_url: params.paymentUrl,
      },
    });

    if (error) {
      return { success: false, error: error.message || 'Failed to send SMS to guardian' };
    }
    if (data?.error) {
      return { success: false, error: data.error };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to send SMS to guardian' };
  }
}

/**
 * Formats a Ghanaian phone number to international digits (e.g. 233244123456)
 * for direct WhatsApp number routing (`https://api.whatsapp.com/send?phone=233...`).
 */
export function formatGhanaWhatsAppPhone(rawPhone: string): string {
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    digits = '233' + digits.slice(1);
  } else if (digits.length === 9) {
    digits = '233' + digits;
  }
  return digits;
}
