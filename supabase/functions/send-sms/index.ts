import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ARKESEL_API_KEY = Deno.env.get("ARKESEL_API_KEY");
const SENDER_ID = Deno.env.get("ARKESEL_SENDER_ID") || "FoodBundle";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const WEBHOOK_SECRET = Deno.env.get("WEBHOOK_SECRET");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
};

// Best-effort per-isolate rate limiter to curb burst SMS spam (cooldown 60s per key, max 10/hour)
const recentSmsMap = new Map<string, { lastSent: number; count: number; windowStart: number }>();

function checkSmsRateLimit(key: string, cooldownMs = 60_000, maxPerHour = 10): boolean {
  const now = Date.now();
  const entry = recentSmsMap.get(key);
  if (!entry || now - entry.windowStart > 3_600_000) {
    recentSmsMap.set(key, { lastSent: now, count: 1, windowStart: now });
    return true;
  }
  if (now - entry.lastSent < cooldownMs || entry.count >= maxPerHour) {
    return false;
  }
  entry.lastSent = now;
  entry.count += 1;
  return true;
}

function formatGhanaPhone(rawPhone: string): string {
  let formatted = rawPhone.replace(/[^0-9+]/g, "");
  if (formatted.startsWith("0")) {
    formatted = "233" + formatted.slice(1);
  } else if (formatted.startsWith("+")) {
    formatted = formatted.slice(1);
  }
  return formatted;
}

function isValidPhoneDigits(rawPhone: string): boolean {
  const digits = rawPhone.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 13;
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return null;
  return auth.slice(7).trim() || null;
}

function isInternalAuthorized(req: Request): boolean {
  const token = getBearerToken(req);
  if (SUPABASE_SERVICE_ROLE_KEY && token && token === SUPABASE_SERVICE_ROLE_KEY) {
    return true;
  }
  const hookSecret = req.headers.get("x-webhook-secret") || "";
  if (WEBHOOK_SECRET && hookSecret && hookSecret === WEBHOOK_SECRET) {
    return true;
  }
  return false;
}

async function getAuthenticatedUser(req: Request, supabaseAdmin: ReturnType<typeof createClient>) {
  const token = getBearerToken(req);
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(
        JSON.stringify({ error: "Server configuration error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const payload = await req.json();

    // Direct Parent / Guardian Payment Link SMS (Authenticated Students OR freshly created pending Guest Orders)
    if (payload.type === "SPONSOR_PAYMENT_REQUEST") {
      const requestedGuestOrderId = payload.guest_order_id
        ? String(payload.guest_order_id).trim()
        : "";

      const user = requestedGuestOrderId ? null : await getAuthenticatedUser(req, supabaseAdmin);
      if (!requestedGuestOrderId && !user) {
        return new Response(
          JSON.stringify({ error: "Authentication required" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const guardianPhone = String(payload.guardian_phone || "").trim();
      if (!guardianPhone || !isValidPhoneDigits(guardianPhone) || guardianPhone.length > 20) {
        return new Response(
          JSON.stringify({ error: "Please enter a valid parent/guardian phone number." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!ARKESEL_API_KEY) {
        return new Response(
          JSON.stringify({ error: "ARKESEL_API_KEY not configured in Supabase secrets" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const formattedGuardian = formatGhanaPhone(guardianPhone);
      const rateKey = requestedGuestOrderId
        ? `guest_sponsor:${requestedGuestOrderId}`
        : `sponsor:${user!.id}:${formattedGuardian}`;

      if (!checkSmsRateLimit(rateKey, 45_000, requestedGuestOrderId ? 3 : 5)) {
        return new Response(
          JSON.stringify({ error: "Please wait a moment before sending another SMS to this number." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      let studentName = "Your ward";
      let bundleName = "Food Pack";
      let amountText = "";
      let targetSponsorUrl = "https://www.food-bundle.com/bundles";
      let shortOrderCode = "NEW";

      if (requestedGuestOrderId) {
        const { data: dbGuest, error: guestErr } = await supabaseAdmin
          .from("guest_orders")
          .select("id, full_name, status, total_amount, created_at, bundle:bundles(name)")
          .eq("id", requestedGuestOrderId)
          .maybeSingle();

        if (guestErr || !dbGuest) {
          return new Response(
            JSON.stringify({ error: "Order not found." }),
            { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const ageMs = Date.now() - Date.parse(dbGuest.created_at);
        if (dbGuest.status !== "pending" || !Number.isFinite(ageMs) || ageMs > 15 * 60 * 1000) {
          return new Response(
            JSON.stringify({ error: "This guest sponsor link window has expired or the order is no longer pending." }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const joinedBundle = Array.isArray(dbGuest.bundle) ? dbGuest.bundle[0] : dbGuest.bundle;
        studentName = String(dbGuest.full_name || "Your ward").trim().slice(0, 60) || "Your ward";
        bundleName = String(joinedBundle?.name || "Food Pack").trim();
        amountText = `GHS ${Number(dbGuest.total_amount || 0).toFixed(2)}`;
        shortOrderCode = dbGuest.id.slice(0, 8).toUpperCase();
        targetSponsorUrl = `https://www.food-bundle.com/guest-payment?order=${dbGuest.id}&sponsor=true`;
      } else {
        // Extract optional order_id or bundle_id directly or from legacy payment_url query params
        const legacyUrl = String(payload.payment_url || "");
        const legacyOrderMatch = legacyUrl.match(/[?&]order=([0-9a-fA-F-]{36})/);
        const legacyBundleMatch = legacyUrl.match(/[?&]bundle=([0-9a-fA-F-]{36})/);

        const requestedOrderId = payload.order_id
          ? String(payload.order_id).trim()
          : (legacyOrderMatch ? legacyOrderMatch[1] : "");
        const requestedBundleId = payload.bundle_id
          ? String(payload.bundle_id).trim()
          : (legacyBundleMatch ? legacyBundleMatch[1] : "");

        const { data: studentProfile } = await supabaseAdmin
          .from("profiles")
          .select("full_name")
          .eq("id", user!.id)
          .maybeSingle();

        if (studentProfile?.full_name) {
          studentName = String(studentProfile.full_name).trim().slice(0, 60) || "Your ward";
        }

        if (requestedOrderId) {
          const { data: dbOrder, error: ordErr } = await supabaseAdmin
            .from("orders")
            .select("id, student_id, total_amount, bundle:bundles(name)")
            .eq("id", requestedOrderId)
            .maybeSingle();

          if (ordErr || !dbOrder) {
            return new Response(
              JSON.stringify({ error: "Order not found." }),
              { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          if (dbOrder.student_id !== user!.id) {
            return new Response(
              JSON.stringify({ error: "You can only send sponsor links for your own orders." }),
              { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          const joinedBundle = Array.isArray(dbOrder.bundle) ? dbOrder.bundle[0] : dbOrder.bundle;
          bundleName = String(joinedBundle?.name || "Food Pack").trim();
          amountText = `GHS ${Number(dbOrder.total_amount || 0).toFixed(2)}`;
          shortOrderCode = dbOrder.id.slice(0, 8).toUpperCase();
          targetSponsorUrl = `https://www.food-bundle.com/payment?order=${dbOrder.id}&sponsor=true`;
        } else if (requestedBundleId) {
          const { data: dbBundle, error: bundleErr } = await supabaseAdmin
            .from("bundles")
            .select("id, name, price")
            .eq("id", requestedBundleId)
            .maybeSingle();

          if (bundleErr || !dbBundle) {
            return new Response(
              JSON.stringify({ error: "Bundle not found." }),
              { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
            );
          }

          bundleName = String(dbBundle.name || "Food Pack").trim();
          amountText = `GHS ${Number(dbBundle.price || 0).toFixed(2)}`;
          targetSponsorUrl = `https://www.food-bundle.com/guest-checkout?bundle=${dbBundle.id}`;
        }
      }

      // IMPORTANT DISCOVERY:
      // Arkesel's Ghanaian telco filter blocks the standalone word "bundle" (including inside "food-bundle.com")
      // because of MTN "data bundle" scam filters, whereas "FoodBundle" (one word) and short links
      // (tinyurl.com / is.gd) pass 100% and remain clickable in the parent's SMS inbox!
      let clickableShortUrl = "";
      try {
        const tinyRes = await fetch(
          `https://tinyurl.com/api-create.php?url=${encodeURIComponent(targetSponsorUrl)}`
        );
        if (tinyRes.ok) {
          const tinyText = (await tinyRes.text()).trim();
          if (tinyText.startsWith("http")) {
            clickableShortUrl = tinyText;
          }
        }
      } catch (e) {
        console.warn("TinyURL shortener fallback:", e);
      }

      if (!clickableShortUrl) {
        try {
          const isGdRes = await fetch(
            `https://is.gd/create.php?format=simple&url=${encodeURIComponent(targetSponsorUrl)}`
          );
          if (isGdRes.ok) {
            const isGdText = (await isGdRes.text()).trim();
            if (isGdText.startsWith("http")) {
              clickableShortUrl = isGdText;
            }
          }
        } catch (e) {
          console.warn("is.gd shortener fallback:", e);
        }
      }

      // Sanitize studentName and bundleName so neither ever contains standalone "bundle" (replace with "Pack")
      const safeStudentName = studentName.replace(/\bbundles?\b/gi, "Pack");
      const safePackName = bundleName.replace(/\bbundles?\b/gi, "Pack");
      const finalLinkInSms = clickableShortUrl || `Order Code #${shortOrderCode}`;
      const detailSummary = amountText ? `${safePackName}, ${amountText}` : safePackName;

      const smsMessage = `Hi! ${safeStudentName} has scheduled a FoodBundle campus meal package (${detailSummary}) for hostel delivery. View items & pay here: ${finalLinkInSms}`;

      const smsResp = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
        method: "POST",
        headers: {
          "api-key": ARKESEL_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: SENDER_ID,
          message: smsMessage,
          recipients: [formattedGuardian],
        }),
      });

      const smsResult = await smsResp.json();
      console.log("Arkesel response (Guardian Sponsor SMS):", smsResult);

      if (!smsResp.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            error: smsResult?.message || "SMS gateway rejected the message.",
            details: smsResult,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: "Guardian SMS sent with clickable payment link",
          short_url: clickableShortUrl,
          target_url: targetSponsorUrl,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (payload.table && payload.table !== "orders" && payload.table !== "guest_orders") {
      return new Response(
        JSON.stringify({ skipped: true, reason: "Not an orders or guest_orders payload" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { type, record, old_record } = payload;
    if (!record || !record.id || (type !== "INSERT" && type !== "UPDATE")) {
      return new Response(
        JSON.stringify({ skipped: true, reason: "Missing or unsupported order event" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const orderId = String(record.id);
    const isGuestTable = payload.table === "guest_orders";

    // Look up authoritative order row from DB (never trust client phone/status/pin)
    let dbOrder: {
      id: string;
      status: string;
      created_at: string;
      pickup_pin: string | null;
      delivery_phone?: string | null;
      phone?: string | null;
      student_id?: string | null;
    } | null = null;

    if (isGuestTable) {
      const { data } = await supabaseAdmin
        .from("guest_orders")
        .select("id, status, created_at, pickup_pin, phone")
        .eq("id", orderId)
        .maybeSingle();
      dbOrder = data;
    } else {
      const { data } = await supabaseAdmin
        .from("orders")
        .select("id, status, created_at, pickup_pin, delivery_phone, student_id")
        .eq("id", orderId)
        .maybeSingle();
      dbOrder = data;
    }

    if (!dbOrder) {
      return new Response(
        JSON.stringify({ error: "Order not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const internalCaller = isInternalAuthorized(req);

    if (type === "INSERT") {
      // Guest and student order creation SMS is allowed for newly created pending orders (<= 15 mins old)
      const ageMs = Date.now() - Date.parse(dbOrder.created_at);
      if (!internalCaller && (dbOrder.status !== "pending" || !Number.isFinite(ageMs) || ageMs > 15 * 60 * 1000)) {
        return new Response(
          JSON.stringify({ error: "Order confirmation window expired or invalid state" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (!checkSmsRateLimit(`insert:${dbOrder.id}`, 60_000, 2)) {
        return new Response(
          JSON.stringify({ skipped: true, reason: "Duplicate insert SMS suppressed" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else if (type === "UPDATE") {
      // Status update SMS requires internal service_role/webhook secret OR authenticated staff role
      if (!internalCaller) {
        const user = await getAuthenticatedUser(req, supabaseAdmin);
        if (!user) {
          return new Response(
            JSON.stringify({ error: "Unauthorized" }),
            { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const { data: callerProfile } = await supabaseAdmin
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        const isStaff = callerProfile?.role && ["admin", "super_admin", "driver"].includes(callerProfile.role);
        if (!isStaff) {
          return new Response(
            JSON.stringify({ error: "Staff privileges required for status SMS updates" }),
            { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
      }

      if (record.status && dbOrder.status !== record.status) {
        return new Response(
          JSON.stringify({ error: "Order status does not match database state" }),
          { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    let phone: string | null = dbOrder.delivery_phone || dbOrder.phone || null;

    // Fallback: look up student's profile phone if not directly on the order record
    if (!phone && dbOrder.student_id) {
      try {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("phone")
          .eq("id", dbOrder.student_id)
          .maybeSingle();
        if (profile?.phone) {
          phone = profile.phone;
        }
      } catch (lookupErr) {
        console.warn("Could not look up profile phone:", lookupErr);
      }
    }

    if (!phone || !isValidPhoneDigits(phone)) {
      console.log("No valid phone number associated with this order.");
      return new Response(
        JSON.stringify({ skipped: true, reason: "No phone number to send to" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const formattedPhone = formatGhanaPhone(phone);
    const shortId = dbOrder.id.slice(0, 8).toUpperCase();
    const effectiveStatus = dbOrder.status;
    let message = "";

    if (type === "INSERT") {
      message = `Hi! Your FoodBundle order #${shortId} has been received and is pending payment confirmation.`;
    } else if (type === "UPDATE") {
      if (!old_record || effectiveStatus !== old_record?.status) {
        if (effectiveStatus === "confirmed") {
          const pinNote = dbOrder.pickup_pin ? ` Your Pickup PIN is ${dbOrder.pickup_pin}.` : "";
          message = `Your FoodBundle order #${shortId} has been confirmed!${pinNote} We will start preparing it shortly.`;
        } else if (effectiveStatus === "preparing") {
          message = `Great news! We have started preparing your FoodBundle order #${shortId}.`;
        } else if (effectiveStatus === "ready") {
          message = `Your FoodBundle order #${shortId} is packed and ready for dispatch!`;
        } else if (effectiveStatus === "out_for_delivery") {
          const pinText = dbOrder.pickup_pin ? ` Please have your 4-digit Pickup PIN ready: ${dbOrder.pickup_pin}` : "";
          message = `Your FoodBundle order #${shortId} is OUT FOR DELIVERY! The rider is on their way.${pinText}`;
        } else if (effectiveStatus === "delivered") {
          message = `Your FoodBundle order #${shortId} has been delivered. Thank you for choosing FoodBundle!`;
        }
      }
    }

    if (!message) {
      return new Response(
        JSON.stringify({ skipped: true, reason: "No relevant status change" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!ARKESEL_API_KEY) {
      console.error("ARKESEL_API_KEY is missing from environment variables.");
      return new Response(
        JSON.stringify({ error: "ARKESEL_API_KEY not configured in Supabase secrets" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Send via Arkesel V2 API to Customer
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: {
        "api-key": ARKESEL_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: SENDER_ID,
        message,
        recipients: [formattedPhone],
      }),
    });

    const result = await response.json();
    console.log("Arkesel response (Customer):", result);

    if (!response.ok) {
      throw new Error(`Arkesel API error (Customer): ${JSON.stringify(result)}`);
    }

    // --- ADMIN NOTIFICATION SECTION ---
    if (type === "INSERT" || (type === "UPDATE" && effectiveStatus === "confirmed")) {
      const ADMIN_PHONE = Deno.env.get("ADMIN_PHONE");
      if (ADMIN_PHONE) {
        const formattedAdminPhone = formatGhanaPhone(ADMIN_PHONE);
        const adminMessage =
          type === "INSERT"
            ? `New FoodBundle Order #${shortId} placed! Check the admin dashboard.`
            : `FoodBundle Order #${shortId} is now PAID & CONFIRMED! Ready for packing.`;

        try {
          const adminResponse = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
            method: "POST",
            headers: {
              "api-key": ARKESEL_API_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              sender: SENDER_ID,
              message: adminMessage,
              recipients: [formattedAdminPhone],
            }),
          });
          const adminResult = await adminResponse.json();
          console.log("Arkesel response (Admin):", adminResult);
        } catch (adminError) {
          console.error("Failed to send admin SMS:", adminError);
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, message: "SMS processing complete" }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error("Error processing SMS:", error);
    return new Response(
      JSON.stringify({ error: error?.message || "SMS error" }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
