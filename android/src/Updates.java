package app.lifolio.journal;

import android.app.AlertDialog;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.concurrent.*;
import java.util.zip.*;

public final class Updates {
    private static final String CHANNEL =
            "https://github.com/Rose-Wine/lifolio/releases/download/android-updates/";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final ExecutorService downloads = Executors.newSingleThreadExecutor();
    private final MainActivity activity;
    private final SharedPreferences state;
    private final File directory;
    private volatile ZipFile active;
    private volatile boolean closed;
    private volatile long trial;
    private PublicKey key;
    private int installed;
    private long bundled;
    private long lastCheck = -1;
    private boolean prompted;
    private boolean pendingOffer;
    private boolean ready;

    Updates(MainActivity activity) {
        this.activity = activity;
        directory = activity.getNoBackupFilesDir();
        state = activity.getSharedPreferences("updates", Context.MODE_PRIVATE);
    }

    private File file(long revision) {
        return new File(directory, "interface-" + revision + ".zip");
    }

    void start(Runnable launch) {
        worker.execute(() -> {
            try {
                var info = activity.getPackageManager().getPackageInfo(activity.getPackageName(),
                        PackageManager.GET_SIGNING_CERTIFICATES);
                installed = (int)info.getLongVersionCode();
                byte[] cert = info.signingInfo.getApkContentsSigners()[0].toByteArray();
                key = CertificateFactory.getInstance("X.509")
                        .generateCertificate(new ByteArrayInputStream(cert)).getPublicKey();
                try (InputStream in = activity.getAssets().open("revision.txt")) {
                    bundled = Long.parseLong(new String(in.readAllBytes(), StandardCharsets.US_ASCII));
                }
                String cached = state.getString("cached", null);
                if (cached != null) {
                    UpdateInfo update = UpdateInfo.verify(cached, key);
                    if (update.canLoad(installed, bundled) && state.getLong("trial", 0) != update.revision) {
                        update.checkPackage(file(update.revision));
                        if (state.getLong("good", 0) != update.revision) {
                            trial = update.revision;
                            state.edit().putLong("trial", trial).commit();
                        }
                        active = new ZipFile(file(update.revision));
                    } else {
                        state.edit().remove("cached").remove("trial").apply();
                    }
                }
            } catch (Exception unavailable) {
                state.edit().remove("cached").remove("trial").apply();
            }
            activity.runOnUiThread(() -> {
                if (closed) return;
                ready = true;
                launch.run();
                check();
            });
        });
    }

    @JavascriptInterface public void rendered() {
        long revision = trial;
        if (revision == 0 || closed) return;
        state.edit().putLong("good", revision).remove("trial").apply();
        trial = 0;
    }

    InputStream open(String name) throws IOException {
        ZipFile zip = active;
        if (zip == null) return activity.getAssets().open(name);
        try {
            ZipEntry entry = zip.getEntry("assets/" + name);
            if (entry == null) throw new FileNotFoundException(name);
            return zip.getInputStream(entry);
        } catch (IllegalStateException e) {
            throw new IOException(e);
        }
    }

    void check() {
        if (pendingOffer) offer();
        long now = SystemClock.elapsedRealtime();
        if (!ready || closed || key == null || (lastCheck >= 0 && now - lastCheck < 900000)) return;
        lastCheck = now;
        downloads.execute(() -> {
            try {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                download("update.txt", bytes, 4096);
                UpdateInfo next = UpdateInfo.verify(bytes.toString("US-ASCII"), key);
                long highest = Math.max(bundled, state.getLong("highest", 0));
                if (next.nativeVersion > installed && next.revision > highest) {
                    activity.runOnUiThread(this::offer);
                    return;
                }
                if (!next.canLoad(installed, highest)) return;
                File temp = File.createTempFile("download-", ".tmp", directory);
                try {
                    try (OutputStream out = new FileOutputStream(temp)) {
                        download("Lifolio.apk", out, UpdateInfo.LIMIT);
                    }
                    next.checkPackage(temp);
                    // Only web assets are read. Android code is never loaded from the cache.
                    Files.move(temp.toPath(), file(next.revision).toPath(), StandardCopyOption.ATOMIC_MOVE);
                    state.edit().putString("cached", next.encoded).putLong("highest", next.revision).commit();
                    File[] old = directory.listFiles(f -> f.getName().matches("interface-[0-9]+\\.zip"));
                    if (old != null) for (File previous : old) {
                        if (!previous.equals(file(next.revision)) &&
                                (active == null || !previous.getPath().equals(active.getName()))) previous.delete();
                    }
                } finally {
                    temp.delete();
                }
            } catch (Exception unavailable) {
                // Network failures, partial releases and invalid signatures leave the current UI intact.
            }
        });
    }

    private static void download(String asset, OutputStream out, int limit) throws IOException {
        HttpURLConnection connection = (HttpURLConnection)new URL(CHANNEL + asset).openConnection();
        connection.setConnectTimeout(6000);
        connection.setReadTimeout(15000);
        connection.setUseCaches(false);
        try {
            if (connection.getResponseCode() != 200 || !"https".equals(connection.getURL().getProtocol()))
                throw new IOException("Update unavailable");
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[32768];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    if ((limit -= read) < 0) throw new IOException("Oversize download");
                    out.write(buffer, 0, read);
                }
            }
        } finally {
            connection.disconnect();
        }
    }

    private void offer() {
        if (closed || prompted || activity.isFinishing()) return;
        pendingOffer = true;
        if (!activity.hasWindowFocus()) return;
        pendingOffer = false;
        prompted = true;
        new AlertDialog.Builder(activity)
            .setTitle("Lifolio update available")
            .setMessage("A new Android version is ready. Download it from GitHub, then open the APK to update Lifolio.")
            .setNegativeButton("Later", null)
            .setPositiveButton("Download update", (dialog, which) -> {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(CHANNEL + "Lifolio.apk")));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(activity, "Open GitHub in your browser to download Lifolio.", Toast.LENGTH_LONG).show();
                }
            }).show();
    }

    void close() {
        closed = true;
        worker.execute(() -> {
            try { if (active != null) active.close(); } catch (IOException ignored) {}
        });
    }
}
