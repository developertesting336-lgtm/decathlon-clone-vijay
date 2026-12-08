import nodemailer from "nodemailer";

/**
 * Clean and format SMTP credentials from environment
 */
const getTransporter = (overridePort = null) => {
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(overridePort || process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER;
  // Remove any whitespace from Gmail app password if present
  const pass = process.env.SMTP_PASS ? process.env.SMTP_PASS.replace(/\s+/g, "") : "";

  return nodemailer.createTransport({
    host,
    port,
    family: 4,
    secure: port === 465, // true for 465, false for 587
    pool: !process.env.VERCEL,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    auth: {
      user,
      pass,
    },
    // Useful options for Gmail SMTP reliability
    tls: {
      servername: host,
      rejectUnauthorized: process.env.SMTP_ALLOW_SELF_SIGNED !== "true",
    },
  });
};

let transporterInstance = null;

export const getMailTransporter = () => {
  if (!transporterInstance) {
    transporterInstance = getTransporter();
  }
  return transporterInstance;
};

/**
 * Send an email using Nodemailer and Gmail SMTP
 * @param {Object} options
 * @param {string} options.to - Recipient email address
 * @param {string} options.subject - Email subject line
 * @param {string} options.text - Plain text content
 * @param {string} [options.html] - HTML content
 * @param {string} [options.replyTo] - Reply-To email address
 * @returns {Promise<Object>} Nodemailer sendMail info
 */
export const sendEmail = async ({
  to,
  subject,
  text,
  html,
  replyTo,
}) => {
  const fromAddress = process.env.SMTP_USER || "noreply@decathlon.com";
  const fromName = process.env.EMAIL_FROM_NAME || "Decathlon Support";

  // 1. Brevo HTTPS API (works on Render free tier where SMTP ports 465/587 are blocked)
  if (process.env.BREVO_API_KEY) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "api-key": process.env.BREVO_API_KEY.trim(),
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromAddress },
        to: [{ email: to }],
        replyTo: { email: replyTo || fromAddress },
        subject,
        htmlContent: html || `<p>${text || ""}</p>`,
        textContent: text || "",
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      const err = new Error(`Brevo API error (${res.status}): ${errBody}`);
      err.code = "EBREVO";
      throw err;
    }
    return await res.json();
  }

  // 2. Resend HTTPS API
  if (process.env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || `${fromName} <onboarding@resend.dev>`,
        to: [to],
        reply_to: replyTo || fromAddress,
        subject,
        html: html || `<p>${text || ""}</p>`,
        text: text || "",
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      const err = new Error(`Resend API error (${res.status}): ${errBody}`);
      err.code = "ERESEND";
      throw err;
    }
    return await res.json();
  }

  // 3. Nodemailer SMTP fallback (local development / paid hosts with open SMTP)
  const transporter = getMailTransporter();

  const mailOptions = {
    from: `"${fromName}" <${fromAddress}>`,
    to,
    subject,
    text,
    html,
    replyTo: replyTo || fromAddress,
  };

  try {
    return await transporter.sendMail(mailOptions);
  } catch (err) {
    const currentPort = Number(process.env.SMTP_PORT) || 587;
    const isNetworkErr = ["ETIMEDOUT", "ECONNECTION", "ESOCKET", "ECONNREFUSED"].includes(
      err?.code,
    );
    if (currentPort === 587 && isNetworkErr) {
      const sslTransporter = getTransporter(465);
      return await sslTransporter.sendMail(mailOptions);
    }
    throw err;
  }
};

export default {
  sendEmail,
  getMailTransporter,
};
