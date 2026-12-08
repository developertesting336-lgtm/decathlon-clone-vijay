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
    pool: false,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user,
      pass,
    },
    tls: {
      servername: host,
      rejectUnauthorized: process.env.SMTP_ALLOW_SELF_SIGNED !== "true",
    },
  });
};

export const getMailTransporter = () => getTransporter();

/**
 * Send an email using Nodemailer SMTP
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

  const mailOptions = {
    from: `"${fromName}" <${fromAddress}>`,
    to,
    subject,
    text,
    html,
    replyTo: replyTo || fromAddress,
  };

  try {
    const transporter = getTransporter();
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
