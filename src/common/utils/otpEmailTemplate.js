function otpEmailTemplate(otp) {
  return `
  <div style="font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background-color: #f9f9f9; color: #333; border: 1px solid #e0e0e0; border-radius: 8px;">
    <p>Hi,</p>

    <p>We received a request to verify your email address. Please use the following One-Time Password (OTP) to complete the process:</p>

    <div style="margin: 20px 0; text-align: center;">
      <span style="display: inline-block; padding: 14px 28px; font-size: 24px; font-weight: bold; letter-spacing: 6px; color: #fff; background-color: #007bff; border-radius: 8px;">
        ${otp}
      </span>
    </div>

    <p>This OTP is valid for <strong>10 minutes</strong>. Do not share it with anyone for security reasons.</p>

    <p style="margin-top: 30px;">If you did not request this, please ignore this email.</p>

    <p style="margin-top: 30px;">Best regards,<br><strong>Your Company Team</strong></p>

    <div style="margin-top: 30px; font-size: 12px; color: #777; text-align: center;">
      <p>This is an automated message. Please do not reply directly to this email.</p>
    </div>
  </div>
  `;
}

module.exports = otpEmailTemplate;
