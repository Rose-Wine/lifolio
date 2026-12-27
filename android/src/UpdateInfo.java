package app.lifolio.journal;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.Base64;
import java.util.zip.ZipFile;

// The signature covers both version numbers and the exact bytes of the package.
final class UpdateInfo {
    final int nativeVersion;
    final long revision;
    final byte[] digest;
    final String encoded;
    static final int LIMIT = 32 * 1024 * 1024;

    private UpdateInfo(int version, long revision, byte[] digest, String encoded) {
        this.nativeVersion = version;
        this.revision = revision;
        this.digest = digest;
        this.encoded = encoded;
    }

    static UpdateInfo verify(String text, PublicKey key) throws GeneralSecurityException {
        String[] parts = text.split(":", -1);
        if (parts.length != 5 || !parts[0].equals("lifolio-1"))
            throw new SignatureException("Invalid update format");
        Signature verifier = Signature.getInstance("SHA256withRSA");
        verifier.initVerify(key);
        verifier.update(text.substring(0, text.lastIndexOf(':')).getBytes(StandardCharsets.US_ASCII));
        if (!verifier.verify(Base64.getDecoder().decode(parts[4])))
            throw new SignatureException("Untrusted update");
        return new UpdateInfo(Integer.parseInt(parts[1]), Long.parseLong(parts[2]),
                Base64.getDecoder().decode(parts[3]), text);
    }

    static byte[] hash(File file) throws Exception {
        if (file.length() > LIMIT) throw new IOException("Update too large");
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[32768];
            int length;
            while ((length = in.read(buffer)) != -1) md.update(buffer, 0, length);
        }
        return md.digest();
    }

    boolean canLoad(int installed, long current) {
        return nativeVersion == installed && revision > current;
    }

    void checkPackage(File file) throws Exception {
        if (!MessageDigest.isEqual(digest, hash(file))) throw new SignatureException("Incomplete update");
        try (ZipFile zip = new ZipFile(file)) {
            if (zip.getEntry("assets/index.html") == null || zip.getEntry("assets/theme.js") == null)
                throw new IOException("Missing journal assets");
        }
    }
}
