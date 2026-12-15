const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const SITE_URL = process.env.SITE_URL || process.env.VITE_APP_URL || 'https://shopeto.org';

const renderHtml = (body) => {
  const { to, payload } = body;
  const { orgName, dateFrom, dateTo, generatedAt } = payload;
  const openAppUrl = SITE_URL.replace(/\/$/, '');

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charSet="utf-8" />
    <title>Your Shopeto report</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body style="margin: 0; font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8fafc; padding: 24px;">
    <div style="max-width: 480px; margin: 0 auto;">
      <div style="background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 28px;">
        <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: #64748b;">Shopeto</p>
        <h1 style="font-size: 22px; font-weight: 700; margin: 0 0 16px 0;">Your report is ready</h1>
        <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.5; color: #475569;">
          This is a summary of the report for <strong>${orgName}</strong> for the period you selected. Open the app to view the full report or export it as PDF.
        </p>
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; color: #334155;">
          <tr><td style="padding: 6px 0; border-bottom: 1px solid #f1f5f9;">Period</td><td style="padding: 6px 0; border-bottom: 1px solid #f1f5f9; text-align: right;"><strong>${dateFrom}</strong> to <strong>${dateTo}</strong></td></tr>
          <tr><td style="padding: 6px 0; border-bottom: 1px solid #f1f5f9;">Generated</td><td style="padding: 6px 0; border-bottom: 1px solid #f1f5f9; text-align: right;">${generatedAt}</td></tr>
          <tr><td style="padding: 6px 0;">Sent to</td><td style="padding: 6px 0; text-align: right;">${to}</td></tr>
        </table>
        <a href="${openAppUrl}" style="display: inline-block; padding: 14px 28px; font-size: 14px; font-weight: 600; color: #ffffff; background: #0d9488; border-radius: 9999px; text-decoration: none;">Open Shopeto</a>
      </div>
    </div>
  </body>
</html>`;
};

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: 'ok' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    if (!body?.to || typeof body.to !== 'string') {
      return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: 'to is required' }) };
    }

    const resendKey = process.env.RESEND_API_KEY || process.env.RESEND_API_KEY_SHOPETO;
    if (resendKey) {
      const fromAddress = process.env.REPORT_FROM_EMAIL ?? 'reports@shopeto.org';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [body.to],
          subject: 'Shopeto report',
          html: renderHtml(body)
        })
      });
      if (!resendRes.ok) {
        const text = await resendRes.text();
        return {
          statusCode: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: 'Failed to send email', providerResponse: text })
        };
      }
    }

    return {
      statusCode: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true })
    };
  } catch (e) {
    return {
      statusCode: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: String(e) })
    };
  }
};
