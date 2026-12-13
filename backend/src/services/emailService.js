import nodemailer from 'nodemailer';

const APP_NAME = 'AdiCinemas';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Create reusable SMTP transporter
const createTransporter = () => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

// Retry wrapper with exponential backoff (1s -> 2s -> 4s)
const sendWithRetry = async (mailOptions, maxRetries = 3) => {
  const transporter = createTransporter();

  if (!transporter) {
    console.warn(`[EmailService] SMTP credentials missing in .env. Skipped email to: ${mailOptions.to}`);
    return { success: false, skipped: true };
  }

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const info = await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"${APP_NAME}" <${process.env.SMTP_USER}>`,
        ...mailOptions,
      });
      console.log(`[EmailService] Sent "${mailOptions.subject}" to ${mailOptions.to} (ID: ${info.messageId})`);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error(`[EmailService] Attempt ${attempt}/${maxRetries} failed for ${mailOptions.to}:`, error.message);
      if (attempt === maxRetries) {
        return { success: false, error: error.message };
      }
      await sleep(1000 * Math.pow(2, attempt - 1));
    }
  }
};

// Shared responsive HTML layout
const wrapHtmlTemplate = ({ title, preheader, bodyHtml, ctaText, ctaUrl }) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#09090b;font-family:Arial,Helvetica,sans-serif;color:#f4f4f5;">
  <span style="display:none;max-height:0;overflow:hidden;">${preheader}</span>
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#09090b;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#18181b;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px;border-bottom:1px solid #27272a;background-color:#111113;">
              <span style="font-size:22px;font-weight:900;letter-spacing:-0.5px;color:#e50914;">${APP_NAME.toUpperCase()}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;line-height:1.6;font-size:15px;color:#d4d4d8;">
              <h2 style="margin:0 0 16px 0;font-size:20px;color:#ffffff;">${title}</h2>
              ${bodyHtml}
              ${
                ctaText && ctaUrl
                  ? `<div style="margin-top:28px;">
                      <a href="${ctaUrl}" style="display:inline-block;padding:12px 24px;background-color:#e50914;color:#ffffff;text-decoration:none;font-weight:bold;border-radius:8px;font-size:14px;">
                        ${ctaText}
                      </a>
                    </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #27272a;font-size:12px;color:#71717a;">
              You received this automated security & account notification from ${APP_NAME}.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

// 1. Welcome Email (with duplicate prevention via user.welcomeEmailSent)
export const sendWelcomeEmail = async (user) => {
  if (!user || !user.email) return { success: false };

  if (user.welcomeEmailSent) {
    return { success: true, skipped: true, reason: 'Welcome email already sent' };
  }

  const displayName = user.name || 'Member';
  const html = wrapHtmlTemplate({
    title: `Welcome to ${APP_NAME}, ${displayName}!`,
    preheader: `Your ${APP_NAME} streaming account is ready.`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 14px 0;">
        Welcome to <strong>${APP_NAME}</strong>! Your account is active and ready for streaming across your devices.
      </p>
      <p style="margin:0;">
        Create Regular or Kids profiles, pick up right where you paused on any device, and explore personalized recommendations tailored to your mood.
      </p>
    `,
    ctaText: 'Start Watching Now',
    ctaUrl: FRONTEND_URL,
  });

  const result = await sendWithRetry({
    to: user.email,
    subject: `Welcome to ${APP_NAME}, ${displayName}!`,
    html,
  });

  if (result.success && typeof user.save === 'function') {
    user.welcomeEmailSent = true;
    await user.save();
  }

  return result;
};

// 2. New-Device / Suspicious Login Alert Email
export const sendNewDeviceAlertEmail = async (user, sessionInfo) => {
  if (!user || !user.email) return { success: false };

  const displayName = user.name || 'Member';
  const timeFormatted = new Date(sessionInfo.loginAt || Date.now()).toUTCString();

  const html = wrapHtmlTemplate({
    title: 'New Sign-In Detected on Your Account',
    preheader: `New login from ${sessionInfo.browser} on ${sessionInfo.os}`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 16px 0;">
        We noticed a sign-in to your <strong>${APP_NAME}</strong> account from a new device or unusual activity pattern:
      </p>
      <table width="100%" cellpadding="10" cellspacing="0" style="background-color:#09090b;border:1px solid #27272a;border-radius:10px;font-size:13px;color:#e4e4e7;">
        <tr><td style="color:#a1a1aa;width:130px;">Device & Browser</td><td><strong>${sessionInfo.deviceType} • ${sessionInfo.browser} on ${sessionInfo.os}</strong></td></tr>
        <tr><td style="color:#a1a1aa;">Approx. Location</td><td>${sessionInfo.approxLocation || 'Unknown Location'}</td></tr>
        <tr><td style="color:#a1a1aa;">IP Address</td><td>${sessionInfo.ipAddress || 'Unknown'}</td></tr>
        <tr><td style="color:#a1a1aa;">Time (UTC)</td><td>${timeFormatted}</td></tr>
        ${
          sessionInfo.suspiciousReason
            ? `<tr><td style="color:#f87171;">Alert Trigger</td><td style="color:#fca5a5;">${sessionInfo.suspiciousReason}</td></tr>`
            : ''
        }
      </table>
      <p style="margin:16px 0 0 0;">
        If this was you, no action is needed. If you do not recognize this sign-in, revoke the session immediately and change your password.
      </p>
    `,
    ctaText: 'Manage Devices & Sessions',
    ctaUrl: `${FRONTEND_URL}/settings/sessions`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `Security Alert: New sign-in to ${APP_NAME}`,
    html,
  });
};

// 3. Password Changed Confirmation Email
export const sendPasswordChangedEmail = async (user, details = {}) => {
  if (!user || !user.email) return { success: false };

  const displayName = user.name || 'Member';
  const timeFormatted = new Date().toUTCString();

  const html = wrapHtmlTemplate({
    title: 'Your Password Was Changed',
    preheader: `Your ${APP_NAME} account password was recently updated.`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 14px 0;">
        This email confirms that the password for your <strong>${APP_NAME}</strong> account was changed on <strong>${timeFormatted}</strong>.
      </p>
      ${
        details.ipAddress
          ? `<p style="margin:0 0 14px 0;font-size:13px;color:#a1a1aa;">Request IP: ${details.ipAddress} (${details.approxLocation || 'Unknown Location'})</p>`
          : ''
      }
      <p style="margin:0;">
        If you did not make this change, review your active devices immediately and reset your password.
      </p>
    `,
    ctaText: 'Review Active Devices',
    ctaUrl: `${FRONTEND_URL}/settings/sessions`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `${APP_NAME}: Password Changed Confirmation`,
    html,
  });
};

// 4. Subscription Activated / Changed + Payment Receipt
export const sendSubscriptionActivatedEmail = async (user, { plan, subscription, transaction }) => {
  if (!user || !user.email || !plan) return { success: false };

  const displayName = user.name || 'Member';
  const renewDate = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toDateString()
    : 'Next Month';

  const html = wrapHtmlTemplate({
    title: `Your ${plan.name} Plan Is Active`,
    preheader: `${plan.name} (${plan.maxQuality}, ${plan.maxConcurrentDevices} screens) is now active.`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 16px 0;">
        Thank you for subscribing to <strong>${APP_NAME} ${plan.name}</strong>! Your payment has been verified and your membership is active.
      </p>
      <table width="100%" cellpadding="10" cellspacing="0" style="background-color:#09090b;border:1px solid #27272a;border-radius:10px;font-size:13px;color:#e4e4e7;">
        <tr><td style="color:#a1a1aa;width:140px;">Plan</td><td><strong>${plan.name} (₹${plan.priceInr}/month)</strong></td></tr>
        <tr><td style="color:#a1a1aa;">Streaming Quality</td><td>${plan.maxQuality}</td></tr>
        <tr><td style="color:#a1a1aa;">Simultaneous Screens</td><td>${plan.maxConcurrentDevices}</td></tr>
        <tr><td style="color:#a1a1aa;">Next Renewal Date</td><td>${renewDate}</td></tr>
        ${
          transaction?.receiptNumber
            ? `<tr><td style="color:#a1a1aa;">Receipt Number</td><td>${transaction.receiptNumber}</td></tr>`
            : ''
        }
      </table>
    `,
    ctaText: 'View Billing Dashboard',
    ctaUrl: `${FRONTEND_URL}/billing`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `${APP_NAME}: ${plan.name} Subscription Activated (Receipt ${transaction?.receiptNumber || ''})`,
    html,
  });
};

// 5. Payment Receipt Email
export const sendPaymentReceiptEmail = async (user, { plan, transaction }) => {
  if (!user || !user.email || !transaction) return { success: false };

  const displayName = user.name || 'Member';
  const html = wrapHtmlTemplate({
    title: 'Payment Receipt',
    preheader: `Receipt ${transaction.receiptNumber} for ₹${transaction.amountInr}`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 16px 0;">Here is your payment receipt for your ${APP_NAME} subscription.</p>
      <table width="100%" cellpadding="10" cellspacing="0" style="background-color:#09090b;border:1px solid #27272a;border-radius:10px;font-size:13px;color:#e4e4e7;">
        <tr><td style="color:#a1a1aa;width:140px;">Receipt #</td><td><strong>${transaction.receiptNumber}</strong></td></tr>
        <tr><td style="color:#a1a1aa;">Plan</td><td>${plan?.name || transaction.planCode}</td></tr>
        <tr><td style="color:#a1a1aa;">Amount Paid</td><td>₹${transaction.amountInr} ${transaction.currency}</td></tr>
        <tr><td style="color:#a1a1aa;">Payment ID</td><td>${transaction.paymentId || transaction.orderId}</td></tr>
      </table>
    `,
    ctaText: 'View Payment History',
    ctaUrl: `${FRONTEND_URL}/billing`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `${APP_NAME} Receipt: ₹${transaction.amountInr} (${transaction.receiptNumber})`,
    html,
  });
};

// 6. Payment Failed Email
export const sendPaymentFailedEmail = async (user, { plan, reason }) => {
  if (!user || !user.email) return { success: false };

  const displayName = user.name || 'Member';
  const html = wrapHtmlTemplate({
    title: 'Payment Failed — Action Needed',
    preheader: `We could not verify your payment for ${plan?.name || 'your plan'}.`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 14px 0;">
        Your recent payment attempt for <strong>${plan?.name || 'your subscription'}</strong> did not succeed.
      </p>
      <p style="margin:0 0 14px 0;color:#fca5a5;font-size:13px;">
        Reason: ${reason || 'Payment authorization declined in Test Mode'}
      </p>
      <p style="margin:0;">Please retry your payment in the Billing Dashboard to avoid interruption.</p>
    `,
    ctaText: 'Retry Payment',
    ctaUrl: `${FRONTEND_URL}/billing`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `${APP_NAME}: Payment Failed for ${plan?.name || 'Subscription'}`,
    html,
  });
};

// 7. Subscription Canceled Email
export const sendSubscriptionCanceledEmail = async (user, { plan, subscription }) => {
  if (!user || !user.email) return { success: false };

  const displayName = user.name || 'Member';
  const endDate = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toDateString()
    : 'immediately';

  const html = wrapHtmlTemplate({
    title: 'Subscription Cancellation Confirmed',
    preheader: `Your ${plan?.name || 'AdiCinemas'} plan cancellation is confirmed.`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 14px 0;">
        Your <strong>${plan?.name || 'AdiCinemas'}</strong> subscription has been canceled${
          subscription?.cancelAtPeriodEnd ? ` and will remain active until <strong>${endDate}</strong>` : ''
        }.
      </p>
      <p style="margin:0;">You can renew or switch plans anytime from your Billing Dashboard.</p>
    `,
    ctaText: 'Manage Billing',
    ctaUrl: `${FRONTEND_URL}/billing`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `${APP_NAME}: Subscription Cancellation Confirmed`,
    html,
  });
};

// 8. Upcoming Renewal Reminder Email
export const sendRenewalReminderEmail = async (user, { plan, subscription }) => {
  if (!user || !user.email || !plan) return { success: false };

  const displayName = user.name || 'Member';
  const renewDate = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toDateString()
    : 'soon';

  const html = wrapHtmlTemplate({
    title: 'Upcoming Subscription Renewal',
    preheader: `Your ${plan.name} plan renews on ${renewDate}.`,
    bodyHtml: `
      <p style="margin:0 0 14px 0;">Hi <strong>${displayName}</strong>,</p>
      <p style="margin:0 0 14px 0;">
        This is a reminder that your <strong>${APP_NAME} ${plan.name}</strong> plan (₹${plan.priceInr}/month) is scheduled to renew on <strong>${renewDate}</strong>.
      </p>
    `,
    ctaText: 'Manage Subscription',
    ctaUrl: `${FRONTEND_URL}/billing`,
  });

  return sendWithRetry({
    to: user.email,
    subject: `${APP_NAME}: Upcoming Renewal on ${renewDate}`,
    html,
  });
};