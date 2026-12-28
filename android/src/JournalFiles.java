package app.lifolio.journal;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.*;
import java.time.LocalDate;

public final class JournalFiles {
    static final int SAVE = 3;
    private final Activity activity;
    private final WebView web;
    private File temp;
    private String token;
    private boolean choosing;

    JournalFiles(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
    }

    @JavascriptInterface public void printDiary() {
        activity.runOnUiThread(() -> {
            if (activity.isDestroyed()) return;
            PrintManager printer = activity.getSystemService(PrintManager.class);
            if (printer == null) { notice("Printing is unavailable on this device."); return; }
            String title = "Lifolio diary";
            printer.print(title, web.createPrintDocumentAdapter(title),
                    new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
        });
    }

    // Stage only encrypted backup bytes. The Android picker selects the destination.
    @JavascriptInterface public synchronized boolean begin(String id) {
        if (choosing || id == null || !id.matches("[0-9a-f-]{36}")) return false;
        clear();
        try {
            temp = File.createTempFile("journal-", ".tmp", activity.getCacheDir());
            token = id;
            return true;
        } catch (IOException e) { return false; }
    }

    @JavascriptInterface public synchronized boolean append(String id, String chunk) {
        if (choosing || token == null || !token.equals(id) || chunk.length() > 45000) return false;
        try (OutputStream stream = new FileOutputStream(temp, true)) {
            stream.write(Base64.decode(chunk, Base64.NO_WRAP));
            return true;
        } catch (IOException | IllegalArgumentException e) { clear(); return false; }
    }

    @JavascriptInterface public synchronized void save(String id) {
        if (choosing || token == null || !token.equals(id)) return;
        choosing = true;
        activity.runOnUiThread(() -> {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
                    .putExtra(Intent.EXTRA_TITLE, "Lifolio-" + LocalDate.now() + ".lifolio");
            try { activity.startActivityForResult(intent, SAVE); }
            catch (android.content.ActivityNotFoundException e) { clear(); notice("No file picker available."); }
        });
    }

    synchronized void finishSave(Uri uri) {
        if (!choosing || temp == null || uri == null || !"content".equals(uri.getScheme())) {
            clear();
            return;
        }
        File source = temp;
        temp = null;
        clear();
        new Thread(() -> {
            try (InputStream input = new FileInputStream(source);
                 OutputStream output = activity.getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException();
                input.transferTo(output);
            } catch (IOException | SecurityException e) {
                notice("Backup could not be saved. Try another location.");
                return;
            } finally { source.delete(); }
            notice("Lifolio backup saved.");
        }).start();
    }

    private void notice(String text) {
        activity.runOnUiThread(() -> Toast.makeText(activity, text, Toast.LENGTH_LONG).show());
    }

    synchronized void clear() {
        if (temp != null) temp.delete();
        temp = null;
        token = null;
        choosing = false;
    }
}
