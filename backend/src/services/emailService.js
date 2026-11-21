import nodemailer from 'nodemailer';

// Configure the transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.mailtrap.io',
  port: process.env.SMTP_PORT || 2525,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Generic function to send emails
 */
const sendEmail = async ({ to, subject, html }) => {
  try {
    const info = await transporter.sendMail({
      from: `"Netflix Clone Support" <${process.env.EMAIL_FROM || 'noreply@netflixclone.com'}>`,
      to,
      subject,
      html,
    });
    console.log(`Email sent: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false; // Handle retries or logs in production
  }
};

/**
 * Professionally designed Welcome Email
 */
export const sendWelcomeEmail = async (email, userName = 'Movie Fan') => {
  const subject = 'Welcome to Your Netflix Clone!';
  const html = `
    <div style="font-family: Arial, sans-serif; background-color: #141414; color: #ffffff; padding: 40px; text-align: center;">
      <h1 style="color: #e50914;">Welcome, ${userName}!</h1>
      <p style="font-size: 16px; margin: 20px 0;">We're thrilled to have you. Get ready to stream thousands of movies and TV shows instantly.</p>
      <a href="${process.env.CLIENT_URL}/login" style="background-color: #e50914; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block;">Start Watching Now</a>
      <p style="font-size: 12px; color: #8c8c8c; margin-top: 30px;">If you didn't create this account, please ignore this email.</p>
    </div>
  `;
  
  // Fire and forget (don't `await` in the controller so the API responds faster)
  sendEmail({ to: email, subject, html });
};

/**
 * Suspicious / New Device Login Alert
 */
export const sendNewDeviceAlert = async (email, deviceData) => {
  const subject = 'New Login Alert on Your Account';
  const html = `
    <div style="font-family: Arial, sans-serif; background-color: #141414; color: #ffffff; padding: 40px; border: 1px solid #333;">
      <h2 style="color: #e50914;">New login detected</h2>
      <p>We noticed a new login to your account from a device we don't recognize. If this was you, no further action is needed.</p>
      <div style="background-color: #222; padding: 15px; margin: 20px 0; border-radius: 5px;">
        <p><strong>Device:</strong> ${deviceData.browser} on ${deviceData.os}</p>
        <p><strong>IP Address:</strong> ${deviceData.ipAddress}</p>
        <p><strong>Time:</strong> ${new Date().toLocaleString()}</p>
      </div>
      <p>If this wasn't you, please secure your account immediately by logging out of all devices and changing your password.</p>
      <a href="${process.env.CLIENT_URL}/manage-devices" style="background-color: #ffffff; color: #000000; padding: 10px 20px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block;">Manage Devices</a>
    </div>
  `;

  sendEmail({ to: email, subject, html });
};