const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const SITE_URL = process.env.SITE_URL || process.env.VITE_APP_URL || 'https://shopeto.org';

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: corsHeaders, body: 'ok' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const orgName = typeof body.orgName === 'string' ? body.orgName : 'an organisation';
    if (!email) {
      return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: 'email is required' }) };
    }

    const resendKey = process.env.RESEND_API_KEY || process.env.RESEND_API_KEY_SHOPETO;
    if (resendKey) {
      const fromAddress = process.env.REPORT_FROM_EMAIL ?? 'reports@shopeto.org';
      const appUrl = SITE_URL.replace(/\/$/, '');
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [email],
          subject: `You are invited to ${orgName} on Shopeto`,
          html: `<p>You have been invited to join <strong>${orgName}</strong> on Shopeto.</p>
<p>Create an account with this email at <a href="${appUrl}">${appUrl}</a>. After you sign in you will be added automatically.</p>`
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
