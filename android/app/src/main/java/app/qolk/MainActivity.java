package app.qolk;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> picking;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F1115);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(i, 1);
                } catch (Exception e) {
                    picking = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(this, "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != 1 || picking == null) return;
        picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picking = null;
    }

    @JavascriptInterface
    public void save(String name, String mime, String base64) {
        String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_");
        String message;
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    out.write(bytes);
                }
                message = "Сохранено в Загрузки: " + safe;
            } else {
                File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), safe);
                try (OutputStream out = new FileOutputStream(f)) {
                    out.write(bytes);
                }
                message = "Сохранено: " + f.getAbsolutePath();
            }
        } catch (Exception e) {
            message = "Не удалось сохранить файл";
        }
        final String text = message;
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack && window.goBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
}
