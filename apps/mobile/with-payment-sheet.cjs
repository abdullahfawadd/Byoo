const { withProjectBuildGradle } = require('expo/config-plugins');

// PaymentSheet doesn't use Issuing's private Google TapAndPay SDK.
// Keep lint enabled and limit the exclusion to the Stripe library's lint classpath.
module.exports = config => withProjectBuildGradle(config, mod => {
  const marker = '// Byoo PaymentSheet';
  if (!mod.modResults.contents.includes(marker)) {
    mod.modResults.contents += `
${marker}
subprojects { child ->
  if (child.name == 'stripe_stripe-react-native') {
    child.configurations.configureEach {
      if (name.endsWith('LintChecksClasspath')) {
        exclude group: 'com.google.android.gms', module: 'play-services-tapandpay'
      }
    }
  }
}
`;
  }
  return mod;
});
