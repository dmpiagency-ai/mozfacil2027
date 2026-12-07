/**
 * MOZFÁCIL — MOTO SEGURO MF SMS Dispatch Route (`/api/moto-seguro-sms`)
 *
 * Uses server-side SMS credentials (`SMS_GATEWAY_WEBHOOK_URL` or Twilio `TWILIO_*`)
 * strictly from `process.env`. Never hardcodes credentials and never fabricates delivery
 * success when external SMS gateway is not configured.
 */
export default async function motoSeguroSmsHandler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, status: 'failed', errorMessage: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    res.status(401).json({
      sent: false,
      status: 'failed',
      errorMessage: 'Autenticação obrigatória para despacho de SMS.',
    });
    return;
  }

  const { tripId, tripCode, recipientRole, message, targetPhoneE164 } = req.body || {};
  if (!tripId || !tripCode || !recipientRole || !message) {
    res.status(400).json({
      sent: false,
      status: 'failed',
      errorMessage: 'Dados incompletos para envio de SMS.',
    });
    return;
  }

  const webhookUrl = (process.env.SMS_GATEWAY_WEBHOOK_URL || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_SMS_FROM || '').trim();

  if (webhookUrl && targetPhoneE164) {
    try {
      const gwResp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.SMS_GATEWAY_TOKEN
            ? { Authorization: `Bearer ${process.env.SMS_GATEWAY_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({
          to: targetPhoneE164,
          message,
          tripId,
          tripCode,
          recipientRole,
        }),
      });
      if (!gwResp.ok) {
        res.status(200).json({
          sent: false,
          gatewayConfigured: true,
          status: 'failed',
          provider: 'sms_webhook',
          errorMessage: `Fornecedor SMS devolveu erro HTTP ${gwResp.status}.`,
        });
        return;
      }
      res.status(200).json({
        sent: true,
        gatewayConfigured: true,
        status: 'sent',
        provider: 'sms_webhook',
      });
      return;
    } catch (err) {
      res.status(200).json({
        sent: false,
        gatewayConfigured: true,
        status: 'failed',
        provider: 'sms_webhook',
        errorMessage: err instanceof Error ? err.message : 'Falha de rede no envio de SMS.',
      });
      return;
    }
  }

  if (twilioSid && twilioToken && twilioFrom && targetPhoneE164) {
    try {
      const form = new URLSearchParams();
      form.append('To', targetPhoneE164);
      form.append('From', twilioFrom);
      form.append('Body', message);
      const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const twResp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      if (!twResp.ok) {
        res.status(200).json({
          sent: false,
          gatewayConfigured: true,
          status: 'failed',
          provider: 'twilio_sms',
          errorMessage: `Twilio devolveu estado HTTP ${twResp.status}.`,
        });
        return;
      }
      res.status(200).json({
        sent: true,
        gatewayConfigured: true,
        status: 'sent',
        provider: 'twilio_sms',
      });
      return;
    } catch (err) {
      res.status(200).json({
        sent: false,
        gatewayConfigured: true,
        status: 'failed',
        provider: 'twilio_sms',
        errorMessage: err instanceof Error ? err.message : 'Falha na ligação Twilio.',
      });
      return;
    }
  }

  res.status(200).json({
    sent: false,
    gatewayConfigured: false,
    status: 'unavailable',
    provider: 'unconfigured',
    errorMessage:
      'Canal SMS externo ainda não configurado no servidor; o passageiro pode consultar o PIN com segurança na sua Área do Passageiro autenticada.',
  });
}
