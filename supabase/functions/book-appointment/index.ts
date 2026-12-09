import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const developmentSupabaseUrl = "https://rapfqwugasrfdbkonoda.supabase.co";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function sanitizeRpcDiagnostic(value: unknown): string | null {
  if (typeof value !== "string") return null;

  return value
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:sb_(?:secret|publishable)_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g, "[REDACTED_CREDENTIAL]")
    .replace(/(^|[^A-Z0-9])((?:[A-Z0-9]+[_-])*(?:SERVICE[_-]?ROLE[_-]?KEY|API[_-]?KEY|APIKEY|SECRET[_-]?KEY|ACCESS[_-]?TOKEN|REFRESH[_-]?TOKEN|AUTHORIZATION|URL|PUBLISHABLE[_-]?KEY|ANON[_-]?KEY|TOKEN)\b\s*[=:]\s*)(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[^\s,;]+)/gi, "$1$2[REDACTED]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "[REDACTED_NUMBER]")
    .slice(0, 500);
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function johannesburgDateAndTime() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-ZA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

function appointmentTimeHasPassed(date: string, time: string, now = johannesburgDateAndTime()) {
  return date < now.date || (date === now.date && time <= now.time);
}

async function verifyTurnstile(
  token: string,
  secret: string,
  expectedHostname: string,
  allowTestKeys: boolean,
): Promise<"valid" | "invalid" | "unavailable"> {
  let response: Response;
  try {
    response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    const errorName = error instanceof Error || error instanceof DOMException ? error.name : "";
    const category = errorName === "TimeoutError" || errorName === "AbortError" ? "timeout" : "network";
    console.error("Turnstile verification request failed.", { category });
    return "unavailable";
  }
  console.info("Turnstile Siteverify HTTP response.", { status: response.status });

  let result: { success?: boolean; action?: string; hostname?: string; "error-codes"?: unknown };
  try {
    result = await response.json();
  } catch {
    console.error("Turnstile Siteverify response could not be parsed as JSON.");
    return "unavailable";
  }
  const errorCodes = Array.isArray(result["error-codes"])
    ? result["error-codes"]
      .filter((code): code is string => typeof code === "string" && /^[a-z0-9-]{1,64}$/i.test(code))
      .slice(0, 10)
    : [];
  console.info("Turnstile Siteverify result.", {
    success: typeof result.success === "boolean" ? result.success : null,
    "error-codes": errorCodes,
  });
  if (!response.ok) return "unavailable";

  const hostname = result.hostname?.toLowerCase().replace(/\.$/, "");
  const expected = expectedHostname.toLowerCase().replace(/\.$/, "");
  const isOfficialTestResponse = allowTestKeys
    && expected === "example.com"
    && hostname === "example.com"
    && result.action === undefined;
  return result.success === true && (isOfficialTestResponse || (result.action === "booking" && hostname === expected))
    ? "valid"
    : "invalid";
}

function basicAuthToken(accountSid: string, accountToken: string) {
  const bytes = new TextEncoder().encode(`${accountSid}:${accountToken}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function notifyBarber(
  database: ReturnType<typeof createClient>,
  appointment: Record<string, string>,
  serviceName: string,
) {
  const emailKey = Deno.env.get("RESEND_API_KEY");
  const barberEmail = Deno.env.get("BARBER_EMAIL");
  const twilioSid = Deno.env.get("TWILIO_ACCOUNT_SID");
  const twilioToken = Deno.env.get("TWILIO_AUTH_TOKEN");
  const twilioFrom = Deno.env.get("TWILIO_WHATSAPP_FROM");
  const barberWhatsApp = Deno.env.get("BARBER_WHATSAPP");
  const emailFrom = Deno.env.get("EMAIL_FROM");
  const summary = `${appointment.full_name} requested ${serviceName} for ${appointment.appointment_date} at ${appointment.appointment_time}. Phone: ${appointment.phone}. Email: ${appointment.email}. Notes: ${appointment.notes || "None"}`;
  const jobs: { channel: "email" | "whatsapp"; request: Promise<Response> }[] = [];
  const status: Record<"email" | "whatsapp", "accepted" | "failed" | "not_configured" | "already_attempted"> = {
    email: "not_configured",
    whatsapp: "not_configured",
  };

  if (emailKey && barberEmail && emailFrom) {
    const { data: claimed, error: claimError } = await database.rpc("claim_barber_email_notification", {
      p_appointment_id: appointment.id,
    });
    if (claimError) {
      console.error("Could not claim barber email notification.", {
        appointmentId: appointment.id,
        code: claimError.code,
      });
      status.email = "failed";
    } else if (claimed) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${emailKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": `barber-appointment-${appointment.id}`,
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [barberEmail],
            subject: `New appointment request: ${serviceName}`,
            text: [
              "A new appointment request was received.",
              "",
              `Customer: ${appointment.full_name}`,
              `Phone: ${appointment.phone}`,
              `Service: ${serviceName}`,
              `Date: ${appointment.appointment_date}`,
              `Time: ${appointment.appointment_time}`,
            ].join("\n"),
          }),
          signal: AbortSignal.timeout(10000),
        });
        status.email = response.ok ? "accepted" : "failed";
        const { error: recordError } = await database.rpc("finish_barber_email_notification", {
          p_appointment_id: appointment.id,
          p_status: response.ok ? "sent" : "failed",
          p_error: response.ok ? null : `Resend returned HTTP ${response.status}.`,
        });
        if (recordError) {
          console.error("Could not record barber email notification result.", {
            appointmentId: appointment.id,
            code: recordError.code,
          });
        }
        if (!response.ok) {
          console.error("Barber email notification failed.", {
            appointmentId: appointment.id,
            status: response.status,
          });
        }
      } catch (error) {
        status.email = "failed";
        const { error: recordError } = await database.rpc("finish_barber_email_notification", {
          p_appointment_id: appointment.id,
          p_status: "failed",
          p_error: "Resend request failed before a successful response.",
        });
        if (recordError) {
          console.error("Could not record barber email notification failure.", {
            appointmentId: appointment.id,
            code: recordError.code,
          });
        }
        console.error("Barber email notification request failed.", {
          appointmentId: appointment.id,
          error: error instanceof Error ? error.message : "Unknown fetch error.",
        });
      }
    } else {
      status.email = "already_attempted";
    }
  }

  if (twilioSid && twilioToken && twilioFrom && barberWhatsApp) {
    const form = new URLSearchParams({
      From: twilioFrom.startsWith("whatsapp:") ? twilioFrom : `whatsapp:${twilioFrom}`,
      To: barberWhatsApp.startsWith("whatsapp:") ? barberWhatsApp : `whatsapp:${barberWhatsApp}`,
      Body: `New Cartel booking request\n${summary}`,
    });
    jobs.push({ channel: "whatsapp", request: fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${basicAuthToken(twilioSid, twilioToken)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(10000),
    }) });
  }

  const results = await Promise.allSettled(jobs.map((job) => job.request));
  results.forEach((result, index) => {
    const deliveredToProvider = result.status === "fulfilled" && result.value.ok;
    status[jobs[index].channel] = deliveredToProvider ? "accepted" : "failed";
    if (!deliveredToProvider) {
      console.error("Barber WhatsApp notification failed.", {
        appointmentId: appointment.id,
        error: result.status === "rejected"
          ? result.reason instanceof Error ? result.reason.message : "Unknown fetch error."
          : `Provider returned HTTP ${result.value.status}.`,
      });
    }
  });
  return status;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Invalid request body." }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return reply({ error: "The request body must be a JSON object." }, 400);
  }
  const input = body as Record<string, unknown>;
  // Use only the server-provided project URL; client headers cannot enable this bypass.
  const isDevelopmentProject = Deno.env.get("SUPABASE_URL") === developmentSupabaseUrl;
  const date = input.date;
  if (!validDate(date)) return reply({ error: "Choose a valid appointment date." }, 400);
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  const localNow = johannesburgDateAndTime();
  const today = localNow.date;
  const serviceId = typeof input.serviceId === "string"
    ? input.serviceId
    : typeof input.service === "string"
    ? input.service
    : "";
  if (input.action !== "availability" && input.action !== "book") {
    return reply({ error: "Unsupported request." }, 400);
  }
  if (input.action === "availability" && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(serviceId)) {
    return reply({ error: "Choose a valid service first." }, 400);
  }

  if (input.action === "availability") {
    if (date < today) return reply({ times: [], error: "Choose a future date." });
    if (day === 1) return reply({ times: [], error: "The studio is closed on Mondays." });

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ error: "Booking service is not configured." }, 503);
    const database = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data, error } = await database.rpc("get_available_booking_slots", {
      p_date: date,
      p_service_id: serviceId,
    });
    if (error) {
      if (error.code === "P0002") return reply({ times: [], error: "That service is unavailable." }, 400);
      console.error("Availability RPC failed", {
        code: sanitizeRpcDiagnostic(error.code),
        message: sanitizeRpcDiagnostic(error.message),
        details: sanitizeRpcDiagnostic(error.details),
        hint: sanitizeRpcDiagnostic(error.hint),
      });
      return reply({ error: "Availability is temporarily unavailable." }, 503);
    }
    return reply({ times: (data ?? []).map((row: { slot: string }) => row.slot.slice(0, 5)) });
  }

  if (typeof input.name !== "string"
      || typeof input.phone !== "string"
      || typeof input.email !== "string"
      || (input.notes !== undefined && typeof input.notes !== "string")
      || (!isDevelopmentProject && typeof input.captchaToken !== "string")
      || typeof input.bookingRequestId !== "string"
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.bookingRequestId)) {
    return reply({ error: "Booking details have an invalid format." }, 400);
  }
  const fullName = typeof input.name === "string" ? input.name.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const time = typeof input.time === "string" ? input.time : "";
  const notes = typeof input.notes === "string" ? input.notes.trim() : "";
  const bookingRequestId = input.bookingRequestId;

  if (fullName.length < 2 || fullName.length > 100) return reply({ error: "Enter your full name (2 to 100 characters)." }, 400);
  if (!/^\+?[\d\s().-]{8,24}$/.test(phone) || phone.replace(/\D/g, "").length < 8) return reply({ error: "Enter a valid phone number." }, 400);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Enter a valid email address." }, 400);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(serviceId)) {
    return reply({ error: "Choose an available service." }, 400);
  }
  if (!/^([0-1]\d|2[0-3]):00$/.test(time) || time < "09:00" || time >= "18:00") {
    return reply({ error: "Choose an available hourly start time." }, 400);
  }
  if (appointmentTimeHasPassed(date, time, localNow)) return reply({ error: "Choose a future appointment time." }, 400);
  if (notes.length > 500) return reply({ error: "Notes must be 500 characters or fewer." }, 400);
  if (day === 1) return reply({ error: "The studio is closed on Mondays." }, 400);

  if (!isDevelopmentProject) {
    const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
    const expectedHostname = Deno.env.get("TURNSTILE_EXPECTED_HOSTNAME");
    const allowTestKeys = Deno.env.get("TURNSTILE_ALLOW_TEST_KEYS") === "true";
    const captchaToken = typeof input.captchaToken === "string" ? input.captchaToken.trim() : "";
    if (!turnstileSecret || !expectedHostname) return reply({ error: "Booking verification is not configured." }, 503);
    if (!captchaToken || captchaToken.length > 2048) return reply({ error: "Complete the verification before continuing." }, 400);
    const captchaResult = await verifyTurnstile(captchaToken, turnstileSecret, expectedHostname, allowTestKeys);
    if (captchaResult === "unavailable") return reply({ error: "Booking verification is temporarily unavailable." }, 503);
    if (captchaResult === "invalid") return reply({ error: "Verification failed. Please try again." }, 403);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return reply({ error: "Booking service is not configured." }, 503);
  const database = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: appointment, error: bookingError } = await database.rpc("create_barber_booking", {
    p_full_name: fullName,
    p_phone: phone,
    p_email: email,
    p_service_id: serviceId,
    p_date: date,
    p_time: time,
    p_notes: notes,
    p_request_id: bookingRequestId,
  });

  if (bookingError) {
    if (bookingError.code === "23P01" || bookingError.code === "23505") {
      return reply({ error: "That time overlaps another booking. Please choose another slot." }, 409);
    }
    if (bookingError.code === "P0002") return reply({ error: "That service is unavailable. Please choose another." }, 400);
    if (bookingError.code === "22023") return reply({ error: bookingError.message }, 400);
    console.error("Appointment booking RPC failed", bookingError.code);
    return reply({ error: "We couldn't save your request. Please try again." }, 500);
  }

  if (!appointment || typeof appointment !== "object" || typeof appointment.id !== "string") {
    console.error("Appointment booking RPC returned no appointment.");
    return reply({ error: "We couldn't confirm your saved request. Please contact the barber before retrying." }, 500);
  }

  const notificationAppointment = {
    id: String(appointment.id),
    full_name: String(appointment.full_name),
    phone: String(appointment.phone),
    email: String(appointment.email),
    appointment_date: String(appointment.appointment_date),
    appointment_time: String(appointment.appointment_time).slice(0, 5),
    notes: String(appointment.notes ?? ""),
  };
  let notifications: Awaited<ReturnType<typeof notifyBarber>>;
  try {
    notifications = await notifyBarber(database, notificationAppointment, String(appointment.service_name));
  } catch (error) {
    console.error("Appointment was saved but notification processing failed.", {
      appointmentId: notificationAppointment.id,
      error: error instanceof Error ? error.message : "Unknown notification error.",
    });
    notifications = { email: "failed", whatsapp: "failed" };
  }
  return reply({ ok: true, appointmentId: appointment.id, notifications }, 201);
});