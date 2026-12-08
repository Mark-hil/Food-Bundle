import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface PaymentRequest {
  action?: "initialize" | "verify";
  email?: string;
  amount?: number;
  orderId?: string;
  reference?: string;
}

const ALLOWED_ORIGINS = [
  "https://www.food-bundle.com",
  "https://food-bundle.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
];

function resolveSafeOrigin(req: Request): string {
  const reqOrigin = req.headers.get("origin") || "";
  if (ALLOWED_ORIGINS.includes(reqOrigin)) {
    return reqOrigin;
  }
  return "https://www.food-bundle.com";
}

function getSupabaseAdmin() {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !supabaseServiceKey) return null;
  return createClient(supabaseUrl, supabaseServiceKey);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const paystackSecretKey = Deno.env.get("PAYSTACK_SECRET_KEY");

    if (!paystackSecretKey) {
      throw new Error("Paystack secret key not configured");
    }

    const body: PaymentRequest = await req.json();
    const supabaseAdmin = getSupabaseAdmin();

    if (!supabaseAdmin) {
      return new Response(
        JSON.stringify({ error: "Server configuration error" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (body.action === "verify") {
      if (!body.reference) {
        return new Response(
          JSON.stringify({ error: "Missing payment reference" }),
          {
            status: 400,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          }
        );
      }

      const verifyResponse = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(body.reference)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${paystackSecretKey}`,
            "Content-Type": "application/json",
          },
        }
      );

      const verifyData = await verifyResponse.json();
      const txData = verifyData?.data;
      const isPaystackPaid =
        verifyResponse.ok &&
        verifyData?.status === true &&
        txData?.status === "success";

      if (!isPaystackPaid) {
        return new Response(
          JSON.stringify({
            verified: false,
            status: txData?.status || "failed",
            reference: txData?.reference || body.reference,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const metaOrderId = txData?.metadata?.orderId ? String(txData.metadata.orderId) : null;
      const reqOrderId = body.orderId ? String(body.orderId) : null;

      if (reqOrderId && metaOrderId && reqOrderId !== metaOrderId) {
        return new Response(
          JSON.stringify({
            verified: false,
            error: "Payment reference belongs to a different order",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const resolvedOrderId = metaOrderId || reqOrderId;
      const verifiedReference = String(txData?.reference || body.reference);
      const currency = String(txData?.currency || "").toUpperCase();
      const paidAmount = Number(txData?.amount || 0) / 100;

      if (!resolvedOrderId || currency !== "GHS") {
        return new Response(
          JSON.stringify({
            verified: false,
            error: "Invalid order metadata or currency",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      // Prevent reference replay across orders
      const [{ data: existingTx }, { data: existingGuestRef }] = await Promise.all([
        supabaseAdmin
          .from("transactions")
          .select("order_id")
          .eq("payment_reference", verifiedReference)
          .maybeSingle(),
        supabaseAdmin
          .from("guest_orders")
          .select("id")
          .eq("payment_reference", verifiedReference)
          .maybeSingle(),
      ]);

      if (
        (existingTx && existingTx.order_id !== resolvedOrderId) ||
        (existingGuestRef && existingGuestRef.id !== resolvedOrderId)
      ) {
        return new Response(
          JSON.stringify({
            verified: false,
            error: "Payment reference has already been used for another order",
          }),
          {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      // Look up authoritative order amount and status
      const [{ data: regOrder }, { data: guestOrder }] = await Promise.all([
        supabaseAdmin
          .from("orders")
          .select("id, total_amount, status")
          .eq("id", resolvedOrderId)
          .maybeSingle(),
        supabaseAdmin
          .from("guest_orders")
          .select("id, total_amount, status")
          .eq("id", resolvedOrderId)
          .maybeSingle(),
      ]);

      const dbOrder = regOrder || guestOrder;
      const isRegistered = Boolean(regOrder);

      if (!dbOrder) {
        return new Response(
          JSON.stringify({ verified: false, error: "Order not found" }),
          {
            status: 404,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      if (dbOrder.status === "cancelled") {
        return new Response(
          JSON.stringify({ verified: false, error: "Order was cancelled" }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      const dbTotal = Number(dbOrder.total_amount || 0);
      if (paidAmount + 0.5 < dbTotal) {
        return new Response(
          JSON.stringify({
            verified: false,
            error: "Paid amount is less than order total",
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      // Authoritative server-side confirmation using service_role once Paystack confirms payment
      if (dbOrder.status === "pending") {
        let confirmedOrderRow: { id: string } | null = null;
        if (isRegistered) {
          const [{ data: updatedOrd }] = await Promise.all([
            supabaseAdmin
              .from("orders")
              .update({ status: "confirmed" })
              .eq("id", resolvedOrderId)
              .eq("status", "pending")
              .select("id")
              .maybeSingle(),
            supabaseAdmin
              .from("transactions")
              .update({ status: "success", payment_reference: verifiedReference })
              .eq("order_id", resolvedOrderId)
              .eq("status", "pending"),
          ]);
          confirmedOrderRow = updatedOrd;
        } else {
          const { data: updatedGuest } = await supabaseAdmin
            .from("guest_orders")
            .update({
              status: "confirmed",
              payment_status: "success",
              payment_reference: verifiedReference,
            })
            .eq("id", resolvedOrderId)
            .eq("status", "pending")
            .select("id")
            .maybeSingle();
          confirmedOrderRow = updatedGuest;
        }

        const supabaseUrl = Deno.env.get("SUPABASE_URL");
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
        if (confirmedOrderRow && supabaseUrl && supabaseServiceKey) {
          try {
            await fetch(`${supabaseUrl}/functions/v1/send-sms`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${supabaseServiceKey}`,
              },
              body: JSON.stringify({
                type: "UPDATE",
                table: isRegistered ? "orders" : "guest_orders",
                old_record: { status: "pending" },
                record: {
                  id: confirmedOrderRow.id,
                  status: "confirmed",
                },
              }),
              signal: AbortSignal.timeout(4000),
            });
          } catch (smsErr) {
            console.warn("Confirmation SMS trigger notice:", smsErr);
          }
        }
      }

      return new Response(
        JSON.stringify({
          verified: true,
          status: txData?.status || "success",
          reference: verifiedReference,
          amount: paidAmount,
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    const { email, orderId } = body;

    if (!email || !orderId) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    // Strictly read authoritative total_amount and pending status from DB
    const [{ data: regOrder }, { data: guestOrder }] = await Promise.all([
      supabaseAdmin
        .from("orders")
        .select("id, total_amount, status")
        .eq("id", orderId)
        .maybeSingle(),
      supabaseAdmin
        .from("guest_orders")
        .select("id, total_amount, status")
        .eq("id", orderId)
        .maybeSingle(),
    ]);

    const dbOrder = regOrder || guestOrder;
    if (!dbOrder) {
      return new Response(
        JSON.stringify({ error: "Order not found" }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (dbOrder.status !== "pending") {
      return new Response(
        JSON.stringify({ error: `Order cannot be paid (status: ${dbOrder.status})` }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const authoritativeAmount = Number(dbOrder.total_amount ?? 0);
    if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
      return new Response(
        JSON.stringify({ error: "Invalid authoritative order amount" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const amountInKobo = Math.round(authoritativeAmount * 100);
    const reference = `ORDER-${orderId}-${Date.now()}`;
    const safeOrigin = resolveSafeOrigin(req);

    const paystackResponse = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${paystackSecretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          amount: amountInKobo,
          currency: "GHS",
          channels: ["mobile_money", "card"],
          reference,
          callback_url: `${safeOrigin}/payment/success?order=${orderId}`,
          metadata: {
            orderId,
          },
        }),
      }
    );

    const paystackData = await paystackResponse.json();

    if (!paystackResponse.ok) {
      throw new Error(paystackData.message || "Payment initialization failed");
    }

    return new Response(
      JSON.stringify({
        authorization_url: paystackData.data.authorization_url,
        access_code: paystackData.data.access_code,
        reference: paystackData.data.reference,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (error) {
    console.error("Payment error:", error);

    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Payment processing failed",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  }
});
