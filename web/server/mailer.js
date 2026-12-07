import tls from 'node:tls';
import { formatCentsBr } from './dateCurrency.js';

function encodeMimeHeaderUtf8(str) {
  const clean = String(str || '').replace(/[\r\n]+/g, ' ').trim();
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

export function buildChargeEmailHtml({
  fromName,
  toName,
  familyName,
  chargeTitle,
  amountCents,
  message,
  pixKey,
  appUrl,
}) {
  const formattedAmount = formatCentsBr(amountCents);
  const safeMsg = String(message || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');

  const pixBlock = pixKey
    ? `
      <div style="margin-top:18px;padding:14px 16px;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#0F766E;letter-spacing:0.5px;">
          Chave PIX para pagamento
        </div>
        <div style="font-size:16px;font-weight:800;color:#064E3B;margin-top:4px;word-break:break-all;">
          ${String(pixKey).replace(/</g, '&lt;')}
        </div>
      </div>`
    : '';

  const buttonBlock = appUrl
    ? `
      <div style="margin-top:22px;text-align:center;">
        <a href="${appUrl}" style="display:inline-block;padding:12px 24px;background:#11C76F;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;border-radius:10px;">
          Abrir BolsoFácil e informar pagamento
        </a>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#F3F6F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E5EAF0;">
    <div style="background:linear-gradient(135deg,#094E3F 0%,#0F766E 55%,#11C76F 100%);padding:24px;color:#FFFFFF;">
      <div style="font-size:12px;font-weight:700;opacity:0.9;">BolsoFácil • Grupo ${String(familyName).replace(/</g, '&lt;')}</div>
      <div style="font-size:22px;font-weight:800;margin-top:4px;">Lembrete de divisão</div>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 12px;font-size:15px;">Olá, <strong>${String(toName).replace(/</g, '&lt;')}</strong>!</p>
      <p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:1.5;">
        <strong>${String(fromName).replace(/</g, '&lt;')}</strong> enviou um lembrete referente a <strong>${String(chargeTitle).replace(/</g, '&lt;')}</strong>:
      </p>
      <div style="padding:16px;background:#F8FAFC;border:1px solid #E5EAF0;border-radius:14px;text-align:center;">
        <div style="font-size:12px;color:#64748B;font-weight:600;">Valor da sua parte</div>
        <div style="font-size:28px;font-weight:800;color:#11C76F;margin-top:4px;">${formattedAmount}</div>
      </div>
      <div style="margin-top:16px;font-size:14px;color:#334155;line-height:1.55;padding:12px 14px;background:#F8FAFC;border-left:3px solid #11C76F;border-radius:6px;">
        ${safeMsg}
      </div>
      ${pixBlock}
      ${buttonBlock}
    </div>
  </div>
</body>
</html>`;
}

function sendViaSmtps({ host, port = 465, user, pass, fromName, toEmail, subject, textBody, htmlBody }) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host,
        port: Number(port) || 465,
        servername: host,
      },
      () => {}
    );

    let buffer = '';
    let step = 0;
    let finished = false;

    const timer = setTimeout(() => {
      if (!finished) {
        finished = true;
        socket.destroy();
        reject(new Error('Tempo limite esgotado ao conectar no servidor de e-mail SMTP.'));
      }
    }, 14000);

    function fail(err) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.destroy();
      reject(err);
    }

    function succeed() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.end();
      resolve({ ok: true, transport: 'SMTPS' });
    }

    function sendLine(line) {
      socket.write(`${line}\r\n`);
    }

    const boundary = `bf_bound_${Date.now().toString(36)}`;
    const mimeMessage = [
      `From: ${encodeMimeHeaderUtf8(fromName || 'BolsoFácil')} <${user}>`,
      `To: <${toEmail}>`,
      `Subject: ${encodeMimeHeaderUtf8(subject)}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(textBody, 'utf8').toString('base64'),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(htmlBody, 'utf8').toString('base64'),
      '',
      `--${boundary}--`,
      '.',
    ].join('\r\n');

    socket.on('error', (err) => fail(err));

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line || line.length < 3) continue;
        // Multi-line response continues if 4th char is '-'
        if (line[3] === '-') continue;
        const code = Number(line.slice(0, 3));

        if (code >= 400) {
          return fail(new Error(`Erro SMTP (${code}): ${line}`));
        }

        if (step === 0 && code === 220) {
          step = 1;
          sendLine('EHLO bolsofacil.app');
        } else if (step === 1 && code === 250) {
          step = 2;
          sendLine('AUTH LOGIN');
        } else if (step === 2 && code === 334) {
          step = 3;
          sendLine(Buffer.from(user, 'utf8').toString('base64'));
        } else if (step === 3 && code === 334) {
          step = 4;
          sendLine(Buffer.from(pass, 'utf8').toString('base64'));
        } else if (step === 4 && code === 235) {
          step = 5;
          sendLine(`MAIL FROM:<${user}>`);
        } else if (step === 5 && code === 250) {
          step = 6;
          sendLine(`RCPT TO:<${toEmail}>`);
        } else if (step === 6 && (code === 250 || code === 251)) {
          step = 7;
          sendLine('DATA');
        } else if (step === 7 && code === 354) {
          step = 8;
          sendLine(mimeMessage);
        } else if (step === 8 && code === 250) {
          step = 9;
          sendLine('QUIT');
          return succeed();
        }
      }
    });
  });
}

const DEFAULT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyJWI8m4YArFDPZrVBFVR-ZCh7W-mDarTBjA6Zwxiaibp6rc34rAlnv36psVtIXyRSw/exec';

export function resolveMailSettings(storeState) {
  const saved = storeState?.mailSettings || {};
  const rawScriptUrl =
    saved.googleScriptUrl !== undefined && saved.googleScriptUrl !== ''
      ? saved.googleScriptUrl
      : process.env.GOOGLE_SCRIPT_EMAIL_URL || DEFAULT_GOOGLE_SCRIPT_URL;
  const googleScriptUrl = String(rawScriptUrl || '').trim();
  const googleScriptSecret = String(
    saved.googleScriptSecret || process.env.GOOGLE_SCRIPT_EMAIL_SECRET || 'bolsofacil-mail'
  ).trim();

  const resendApiKey = String(saved.resendApiKey || process.env.RESEND_API_KEY || '').trim();
  const resendFrom = String(
    saved.resendFrom || process.env.RESEND_FROM || 'BolsoFácil <onboarding@resend.dev>'
  ).trim();

  const smtpHost = String(saved.smtpHost || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(saved.smtpPort || process.env.SMTP_PORT || 465);
  const smtpUser = String(saved.smtpUser || process.env.SMTP_USER || '').trim();
  const smtpPass = String(saved.smtpPass || process.env.SMTP_PASS || '')
    .replace(/\s+/g, '')
    .trim();

  const isConfigured = Boolean(googleScriptUrl || (smtpUser && smtpPass) || resendApiKey);
  const mode = googleScriptUrl
    ? 'GOOGLE_SCRIPT'
    : resendApiKey
      ? 'RESEND_API'
      : smtpUser && smtpPass
        ? 'GMAIL_SMTP'
        : 'CLIENT_FALLBACK';

  return {
    isConfigured,
    mode,
    googleScriptUrl,
    googleScriptSecret,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPass,
    resendApiKey,
    resendFrom,
  };
}

export async function sendChargeEmail({
  storeState,
  toEmail,
  toName,
  fromName,
  familyName,
  chargeTitle,
  amountCents,
  message,
  pixKey,
  appUrl,
}) {
  const cfg = resolveMailSettings(storeState);
  const subject = `BolsoFácil (${familyName}): ${chargeTitle} — ${formatCentsBr(amountCents)}`;
  const textBody = `${message}${pixKey ? `\n\nChave PIX: ${pixKey}` : ''}${
    appUrl ? `\n\nAcesse o BolsoFácil: ${appUrl}` : ''
  }`;
  const htmlBody = buildChargeEmailHtml({
    fromName,
    toName,
    familyName,
    chargeTitle,
    amountCents,
    message,
    pixKey,
    appUrl,
  });

  if (cfg.mode === 'GOOGLE_SCRIPT') {
    const res = await fetch(cfg.googleScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({
        secret: cfg.googleScriptSecret,
        to: toEmail,
        subject,
        text: textBody,
        html: htmlBody,
        senderName: `BolsoFácil (${fromName})`,
      }),
    });
    const rawText = await res.text().catch(() => '');
    if (
      res.url?.includes('accounts.google.com') ||
      rawText.includes('ServiceLogin') ||
      rawText.includes('Não foi possível abrir o arquivo')
    ) {
      throw new Error(
        'O App da Web no Google Apps Script precisa estar com acesso "Qualquer pessoa" (Gerenciar implantações -> Editar -> Quem pode acessar: Qualquer pessoa).'
      );
    }
    if (!res.ok) {
      throw new Error(`Falha no Google Apps Script (${res.status}): ${rawText.slice(0, 140)}`);
    }
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(
        'Resposta inesperada do Google Apps Script. Verifique se "Quem pode acessar" está como "Qualquer pessoa".'
      );
    }
    if (parsed && parsed.ok === false) {
      throw new Error(parsed.error || 'Erro retornado pelo Google Apps Script.');
    }
    return { sent: true, mode: 'GOOGLE_SCRIPT' };
  }

  if (cfg.mode === 'GMAIL_SMTP') {
    await sendViaSmtps({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      user: cfg.smtpUser,
      pass: cfg.smtpPass,
      fromName: `${fromName} via BolsoFácil`,
      toEmail,
      subject,
      textBody,
      htmlBody,
    });
    return { sent: true, mode: 'GMAIL_SMTP' };
  }

  if (cfg.mode === 'RESEND_API') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.resendFrom,
        to: [toEmail],
        subject,
        text: textBody,
        html: htmlBody,
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`Falha ao enviar via Resend (${res.status}): ${errTxt}`);
    }
    return { sent: true, mode: 'RESEND_API' };
  }

  return { sent: false, mode: 'CLIENT_FALLBACK' };
}
