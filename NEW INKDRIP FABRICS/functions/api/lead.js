/**
 * Cloudflare Pages Function
 * Route: POST /api/lead
 *
 * Receives enquiry / review form submissions from the site and forwards
 * them straight to Telegram using the Bot API. The bot token and chat id
 * are read from environment variables set in the Cloudflare Pages
 * dashboard (Settings → Environment variables) — they are NEVER exposed
 * to the browser, unlike a token embedded in front-end JS would be.
 *
 * Required environment variables (set in Cloudflare Pages, and locally
 * in .dev.vars for `wrangler pages dev`):
 *   TELEGRAM_BOT_TOKEN
 *   TELEGRAM_CHAT_ID
 */

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildMessage(data) {
  const now = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  if (data.type === "review") {
    const stars = "★".repeat(Number(data.rating) || 5) + "☆".repeat(5 - (Number(data.rating) || 5));
    return (
      `⭐ <b>New Review — Inkdrip Fabrics</b>\n\n` +
      `<b>Name:</b> ${escapeHtml(data.name)}\n` +
      `<b>City:</b> ${escapeHtml(data.city)}\n` +
      `<b>Rating:</b> ${stars}\n` +
      `<b>Review:</b>\n${escapeHtml(data.review)}\n\n` +
      `🕒 ${now} IST`
    );
  }

  // default: wholesale enquiry
  return (
    `📩 <b>New Wholesale Enquiry — Inkdrip Fabrics</b>\n\n` +
    `<b>Name:</b> ${escapeHtml(data.name)}\n` +
    `<b>Phone / WhatsApp:</b> ${escapeHtml(data.phone)}\n` +
    `<b>City:</b> ${escapeHtml(data.city)}\n` +
    `<b>Product Interested:</b> ${escapeHtml(data.product)}\n` +
    `<b>Quantity (metres):</b> ${escapeHtml(data.quantity)}\n` +
    `<b>Message:</b>\n${escapeHtml(data.message) || "—"}\n\n` +
    `🕒 ${now} IST`
  );
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  try {
    const token = env.TELEGRAM_BOT_TOKEN;
    const chatId = env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
      return new Response(
        JSON.stringify({ ok: false, error: "Server not configured. Missing Telegram env vars." }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const data = await request.json();

    // Basic honeypot spam check
    if (data.website) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    if (!data.name || (data.type === "review" ? !data.review : !data.phone)) {
      return new Response(JSON.stringify({ ok: false, error: "Missing required fields." }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const text = buildMessage(data);

    const tgResp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });

    if (!tgResp.ok) {
      const errText = await tgResp.text();
      return new Response(JSON.stringify({ ok: false, error: "Telegram delivery failed", detail: errText }), {
        status: 502,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: "Unexpected server error" }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}