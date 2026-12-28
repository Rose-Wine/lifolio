package app.lifolio.journal;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.view.WindowInsets;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import java.io.*;
import java.util.*;
import java.time.LocalDate;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://lifolio.onrender.com";
    private WebView web;
    private Updates updates;
    private JournalFiles journalFiles;
    private ValueCallback<Uri[]> chooser;
    private String pending;
    private LocalDate start;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xff394833);
        web = new WebView(this);
        updates = new Updates(this);
        frame.addView(web, new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets pad=insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left,pad.top,pad.right,pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=callback;
                try {startActivityForResult(params.createIntent(),2);}
                catch(android.content.ActivityNotFoundException e){chooser=null;callback.onReceiveValue(null);}
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                return !local(request.getUrl()) || !"/".equals(request.getUrl().getPath());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                Uri uri=request.getUrl();
                String path=uri.getPath();
                if(local(uri)&&path!=null&&!path.contains("..")&&!path.contains("\\")){
                    if(path.startsWith("/api/")&&!request.isForMainFrame())return null;
                    if(path.equals("/"))path="/index.html";
                    if(path.matches("/(assets/)?[a-zA-Z0-9_.-]+")){
                        try {
                            InputStream file=updates.open(path.substring(1));
                            String mime=URLConnectionType.forPath(path);
                            Map<String,String> headers=new HashMap<>();
                            headers.put("Cache-Control","no-store");
                            headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
                            headers.put("X-Content-Type-Options","nosniff");
                            return new WebResourceResponse(mime,null,200,"OK",headers,file);
                        } catch(IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(new StepsBridge(),"LifolioSteps");
        web.addJavascriptInterface(updates,"LifolioUpdates");
        journalFiles=new JournalFiles(this,web);
        web.addJavascriptInterface(journalFiles,"LifolioFiles");
        updates.start(()->web.loadUrl(ORIGIN+"/"));
    }

    private static boolean local(Uri uri){
        return "https".equals(uri.getScheme()) && "lifolio.onrender.com".equals(uri.getAuthority());
    }
    private static class URLConnectionType {
        static String forPath(String path){
            if(path.endsWith(".js"))return "application/javascript";
            if(path.endsWith(".css"))return "text/css";
            if(path.endsWith(".woff2"))return "font/woff2";
            if(path.endsWith(".woff"))return "font/woff";
            if(path.endsWith(".svg"))return "image/svg+xml";
            if(path.endsWith(".webmanifest"))return "application/manifest+json";
            if(path.endsWith(".png"))return "image/png";
            return "text/html";
        }
    }

    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==JournalFiles.SAVE)journalFiles.finishSave(result==RESULT_OK&&data!=null?data.getData():null);
        if(code==2&&chooser!=null){
            Uri[] files=WebChromeClient.FileChooserParams.parseResult(result,data);
            if(files!=null)for(Uri file:files){
                if(!"content".equals(file.getScheme())){files=null;break;}
            }
            chooser.onReceiveValue(files);
            chooser=null;
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');if(d){d.querySelector('button').click();return true}return false})()",handled->{
            if("true".equals(handled))return;
            if(web.canGoBack())web.goBack();else moveTaskToBack(true);
        });
    }
    @Override protected void onResume(){
        super.onResume();
        web.onResume();
        updates.check();
        web.evaluateJavascript("window.dispatchEvent(new Event('lifolio:resume'))",null);
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused && updates!=null)updates.check();
    }
    @Override protected void onPause(){
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }
    @Override protected void onDestroy(){
        web.removeJavascriptInterface("LifolioSteps");
        web.removeJavascriptInterface("LifolioUpdates");
        web.removeJavascriptInterface("LifolioFiles");
        journalFiles.clear();
        updates.close();
        ((ViewGroup)web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }

    public final class StepsBridge {
        @JavascriptInterface public boolean builtIn(){
            return android.os.ext.SdkExtensions.getExtensionVersion(android.os.Build.VERSION_CODES.UPSIDE_DOWN_CAKE)>=20;
        }
        @JavascriptInterface public void read(String token,boolean ask,String date){
            runOnUiThread(()->{
                if(isDestroyed()||token==null||!token.matches("[0-9a-f-]{36}"))return;
                pending=token;
                LocalDate now=LocalDate.now();
                try {start=LocalDate.parse(date);}
                catch(Exception e){start=now;}
                if(start.isBefore(now.minusDays(27)))start=now.minusDays(27);
                if(start.isAfter(now))start=now;
                if(checkSelfPermission(HealthSteps.PERMISSION)==PackageManager.PERMISSION_GRANTED){
                    HealthSteps.query(MainActivity.this,token,start);
                }else if(ask){
                    requestPermissions(new String[]{HealthSteps.PERMISSION},1);
                }else send(token,null,"Allow step access in Health Connect to resume imports.");
            });
        }
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
        super.onRequestPermissionsResult(code,permissions,grants);
        if(code!=1||pending==null)return;
        if(grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)HealthSteps.query(this,pending,start);
        else send(pending,null,"Step access is off. Allow Steps in Health Connect or enter a total manually.");
    }

    void send(String token,JSONObject totals,String error){
        if(isDestroyed())return;
        try{
            JSONObject detail=new JSONObject().put("token",token).put("totals",totals).put("error",error);
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('lifolio:steps',{detail:"+detail+"}))",null);
        }catch(org.json.JSONException e){throw new IllegalStateException(e);}
    }
}
