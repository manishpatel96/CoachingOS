const env = require('../config/env');

/**
 * Transactional email abstraction.
 * In Phase 1 (sandbox mode), emails are NOT falsely marked as externally delivered.
 * Phase 6 wires SMTP / AWS SES / Resend transport behind this interface.
 */
async function sendTransactionalEmail({ to, subject, category = 'system' }) {
  if (!to) {
    return { provider: env.integrations.emailProvider, status: 'skipped', dispatched: false };
  }

  if (env.integrations.emailProvider === 'sandbox') {
    if (!env.isTest) {
      console.info(`[EMAIL SANDBOX QUEUED] category=${category} to=${to} subject="${subject}"`);
    }
    return {
      provider: 'sandbox',
      status: 'queued_sandbox',
      dispatched: false,
    };
  }

  return {
    provider: env.integrations.emailProvider,
    status: 'queued',
    dispatched: false,
  };
}

async function sendAccountInvite({ to, name, roleLabel, instituteName }) {
  return sendTransactionalEmail({
    to,
    subject: `Activate your ${instituteName || 'CoachingOS'} ${roleLabel} account`,
    category: 'account_invite',
    meta: { recipientName: name },
  });
}

async function sendPasswordResetEmail({ to }) {
  return sendTransactionalEmail({
    to,
    subject: 'CoachingOS Password Reset Request',
    category: 'password_reset',
  });
}

function getSandboxMessageStatus() {
  return env.integrations.whatsappProvider === 'sandbox' ? 'queued' : 'sent';
}

module.exports = {
  sendTransactionalEmail,
  sendAccountInvite,
  sendPasswordResetEmail,
  getSandboxMessageStatus,
};
