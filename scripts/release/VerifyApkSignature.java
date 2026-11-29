import com.android.apksig.ApkVerifier;
import java.io.File;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashSet;

class VerifyApkSignature {
    public static void main(String[] args) throws Exception {
        var result = new ApkVerifier.Builder(new File(args[0])).build().verify();
        if (!result.isVerified()) {
            throw new IllegalArgumentException("APK signature did not verify: " + result.getAllErrors());
        }
        var digests = new LinkedHashSet<String>();
        var sha256 = MessageDigest.getInstance("SHA-256");
        for (var certificate : result.getSignerCertificates()) {
            digests.add(HexFormat.of().formatHex(sha256.digest(certificate.getEncoded())));
        }
        if (digests.size() != 1) {
            throw new IllegalArgumentException("Expected one distinct verified APK signer, got " + digests.size());
        }
        System.out.println(digests.iterator().next());
    }
}
