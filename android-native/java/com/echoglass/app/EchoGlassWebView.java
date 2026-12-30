package com.echoglass.app;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.getcapacitor.CapacitorWebView;

/**
 * Keeps Chromium's WebView visibility reported as VISIBLE while Background Play
 * is enabled so YouTube IFrame and HTML5 audio continue running after pressing
 * Home or locking the screen.
 */
public class EchoGlassWebView extends CapacitorWebView {

    public EchoGlassWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        if (visibility != View.VISIBLE && EchoGlassBridge.isBackgroundPlayEnabled(getContext())) {
            super.onWindowVisibilityChanged(View.VISIBLE);
            return;
        }
        super.onWindowVisibilityChanged(visibility);
    }
}
