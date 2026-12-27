package app.lifolio.journal;

import java.io.*;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.Base64;

public class SignUpdate {
    public static void main(String[] args) throws Exception {
        File output = new File(args[0]);
        File apk = new File(output, "Lifolio.apk");
        char[] password = Files.readString(new File(output, "signing.pass").toPath()).trim().toCharArray();
        KeyStore store = KeyStore.getInstance(new File(output, "lifolio-test.jks"), password);
        PrivateKey key = (PrivateKey)store.getKey("lifolio", password);
        PublicKey publicKey = store.getCertificate("lifolio").getPublicKey();
        Base64.Encoder encode = Base64.getEncoder();
        String body = "lifolio-1:" + args[1] + ":" + args[2] + ":" + encode.encodeToString(UpdateInfo.hash(apk));
        Signature signer = Signature.getInstance("SHA256withRSA");
        signer.initSign(key);
        signer.update(body.getBytes(StandardCharsets.US_ASCII));
        String signed = body + ":" + encode.encodeToString(signer.sign());
        UpdateInfo info = UpdateInfo.verify(signed, publicKey);
        info.checkPackage(apk);
        if (info.canLoad(info.nativeVersion, info.revision) ||
                info.canLoad(info.nativeVersion + 1, info.revision - 1) ||
                info.canLoad(info.nativeVersion - 1, info.revision - 1) ||
                !info.canLoad(info.nativeVersion, info.revision - 1))
            throw new AssertionError("Version filtering failed");
        try {
            UpdateInfo.verify(signed.replaceFirst(":[0-9]+:", ":0:"), publicKey);
            throw new AssertionError("Accepted modified update metadata");
        } catch (SignatureException expected) {}
        try {
            info.checkPackage(new File(output, "Lifolio.apk.idsig"));
            throw new AssertionError("Accepted mismatched package");
        } catch (SignatureException expected) {}
        Files.writeString(new File(output,"update.txt").toPath(), signed, StandardCharsets.US_ASCII);
        System.out.println("Verified update signature, package, tamper rejection and version checks.");
    }
}
