export const otpLifetimeSeconds = 120;

/** Inline styles and a fluid table also work when an inbox discards the style block. */
export function signInEmail(code: string) {
  if (!/^\d{6}$/.test(code)) throw new Error("Expected a six-digit sign-in code");
  const minutes = otpLifetimeSeconds / 60;
  const subject = "Your Byoo sign-in code";
  const text = `Enter ${code} in Byoo to finish signing in. This code expires in ${minutes} minutes.\n\nIf you didn’t request this email, you can ignore it.`;
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
  <title>${subject}</title>
  <style>
    @media (max-width:480px){.outer{padding:20px 12px!important}.inset{padding-left:22px!important;padding-right:22px!important}.headline{font-size:34px!important}.digits{font-size:36px!important;letter-spacing:4px!important}}
    @media (prefers-color-scheme:dark){.canvas{background:#121513!important}.sheet{background:#1b1f1c!important;border-color:#393e39!important}.ink{color:#f4f3f0!important}.muted{color:#b2b7b0!important}.rule{border-color:#474b47!important}.brand{color:#f6f5f1!important}.ticket{background:#30352f!important}}
  </style>
</head>
<body class="canvas" style="margin:0;background:#f6f5f1;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
  <div aria-hidden="true" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">Enter your six-digit code in Byoo. It expires in ${minutes} minutes.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="outer" align="center" style="padding:42px 16px">
    <!--[if mso]><table role="presentation" width="520"><tr><td><![endif]-->
    <table role="presentation" class="sheet" align="center" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:520px;background:#fff;border:1px solid #dadbe2;border-radius:8px">
      <tr><td class="inset" style="padding:28px 36px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td class="brand" style="font-size:33px;line-height:38px;font-weight:700;letter-spacing:-2px;color:#171918">byoo</td>
          <td class="muted" align="right" style="font:12px/18px 'Courier New',monospace;color:#555c55">Account access</td>
        </tr></table>
      </td></tr>
      <tr><td class="inset" style="padding:24px 36px 0"><div class="rule" style="border-top:1px solid #d9d9d1;font-size:1px;line-height:1px">&nbsp;</div></td></tr>
      <tr><td class="inset" style="padding:30px 36px 22px">
        <h1 class="ink headline" style="margin:0 0 12px;font-size:40px;line-height:1.1;font-weight:700;letter-spacing:-1.8px;color:#171918">Your sign-in code</h1>
        <p class="muted" style="margin:0;font-size:16px;line-height:24px;color:#555c55">Enter these six digits in Byoo to finish signing in.</p>
      </td></tr>
      <tr><td class="inset" style="padding:0 36px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td class="ticket" bgcolor="#242824" style="border-radius:5px;border-left:4px solid #b6b0ef;background:#242824;padding:23px 22px;color:#fff">
            <p class="digits" dir="ltr" style="margin:0;font:bold 44px/1.2 'Courier New',monospace;letter-spacing:6px;color:#fff;white-space:nowrap">${code}</p>
            <p style="margin:9px 0 0;font-size:14px;line-height:20px;color:#dedfd6">Expires in ${minutes} minutes</p>
          </td>
        </tr></table>
      </td></tr>
      <tr><td class="inset" style="padding:22px 36px 30px"><p class="muted" style="margin:0;font-size:14px;line-height:22px;color:#555c55">If you didn’t request this email, you can ignore it.</p></td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr></table>
</body></html>`;
  return { subject, text, html };
}
