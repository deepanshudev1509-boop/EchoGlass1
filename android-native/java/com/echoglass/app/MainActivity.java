package com.echoglass.app;

import android.annotation.SuppressLint;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

/**
 * Custom Capacitor MainActivity that wires the EchoGlassNative JS bridge, serves
 * offline downloaded songs from app-private storage, and keeps WebView audio &
 * timers alive while music plays in the background.
 */
public class MainActivity extends BridgeActivity {

    private EchoGlassBridge nativeBridge;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureWebView();
        registerBackNavigationHandler();
    }

    private void registerBackNavigationHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                    return;
                }
                WebView webView = bridge.getWebView();
                try {
                    webView.evaluateJavascript(
                        "(function(){return window.__echoGlassBackPressed ? window.__echoGlassBackPressed() : false;})()",
                        result -> {
                            if ("true".equals(result)) {
                                return;
                            }
                            if (MediaPlaybackService.isCurrentlyPlaying()) {
                                moveTaskToBack(true);
                            } else {
                                finish();
                            }
                        }
                    );
                } catch (Exception ignored) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        if (this.bridge == null) return;
        WebView webView = this.bridge.getWebView();
        if (webView == null) return;

        WebSettings settings = webView.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse offline = EchoGlassBridge.maybeServeOfflineAudio(
                    MainActivity.this,
                    request
                );
                if (offline != null) return offline;
                return super.shouldInterceptRequest(view, request);
            }
        });

        if (nativeBridge == null) {
            nativeBridge = new EchoGlassBridge(this, webView);
            webView.addJavascriptInterface(nativeBridge, "EchoGlassNative");
        } else {
            EchoGlassBridge.attach(this, webView);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            EchoGlassBridge.attach(this, this.bridge.getWebView());
            this.bridge.getWebView().onResume();
            this.bridge.getWebView().resumeTimers();
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        keepWebViewAliveIfEnabled();
    }

    @Override
    public void onStop() {
        super.onStop();
        keepWebViewAliveIfEnabled();
    }

    private void keepWebViewAliveIfEnabled() {
        if (!EchoGlassBridge.isBackgroundPlayEnabled(this)) return;
        if (this.bridge == null || this.bridge.getWebView() == null) return;
        WebView webView = this.bridge.getWebView();
        try {
            webView.onResume();
            webView.resumeTimers();
            if (MediaPlaybackService.isCurrentlyPlaying()) {
                EchoGlassBridge.dispatchCommandToWeb("ensurePlay", -1);
            }
        } catch (Exception ignored) {
            // Ignore transient lifecycle errors
        }
    }
}
