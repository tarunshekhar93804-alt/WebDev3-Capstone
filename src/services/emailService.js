const nodemailer = require('nodemailer');

let cachedTestAccount = null;

/**
 * Builds a Nodemailer transporter.
 * Uses configured SMTP (Gmail / SendGrid) when env vars are set,
 * otherwise falls back to an Ethereal test account for instant local testing.
 */
async function getTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  // Fallback to Ethereal test inbox (no credentials required)
  if (!cachedTestAccount) {
    cachedTestAccount = await nodemailer.createTestAccount();
    console.log(`[Email] Using Ethereal test account: ${cachedTestAccount.user}`);
  }

  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: cachedTestAccount.user,
      pass: cachedTestAccount.pass
    }
  });
}

/**
 * Sends a booking confirmation email to the user.
 */
async function sendBookingConfirmationEmail({ to, userName, booking, show }) {
  try {
    const transporter = await getTransporter();
    const formattedDate = new Date(show.showTime).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden;">
        <div style="background: #e11d48; color: #ffffff; padding: 20px;">
          <h2 style="margin: 0;">Booking Confirmed!</h2>
          <p style="margin: 4px 0 0;">BookMyShow Capstone</p>
        </div>
        <div style="padding: 20px; color: #1f2937;">
          <p>Hi <strong>${userName}</strong>,</p>
          <p>Your tickets are confirmed. Here are your booking details:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Booking Code</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${booking.bookingCode}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Show</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${show.title} (${show.category})</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Venue</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${show.venue}, ${show.city}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Show Time</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${formattedDate}</td></tr>
            <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Seats</strong></td><td style="padding: 8px; border-bottom: 1px solid #eee;">${booking.seats.join(', ')}</td></tr>
            <tr><td style="padding: 8px;"><strong>Total Paid</strong></td><td style="padding: 8px;"><strong>₹${booking.totalAmount}</strong></td></tr>
          </table>
          <p style="font-size: 13px; color: #6b7280;">Please present your booking code at the venue entrance.</p>
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"BookMyShow Capstone" <no-reply@bookmyshow.local>',
      to,
      subject: `Booking Confirmed: ${show.title} (${booking.bookingCode})`,
      html
    });

    const previewUrl = nodemailer.getTestMessageUrl(info) || '';
    if (previewUrl) {
      console.log(`[Email] Confirmation preview URL: ${previewUrl}`);
    } else {
      console.log(`[Email] Confirmation sent to ${to} (Message ID: ${info.messageId})`);
    }

    return { sent: true, previewUrl };
  } catch (error) {
    console.error(`[Email] Failed to send confirmation: ${error.message}`);
    return { sent: false, previewUrl: '' };
  }
}

module.exports = { sendBookingConfirmationEmail };
