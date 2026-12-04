package com.thegreatparthicle.chatsense;

import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import com.thegreatparthicle.chatsense.plugins.SharedFilePlugin;

public class MainActivity extends BridgeActivity {
    private final SharedFileIntentRouting sharedFileIntentRouting = new SharedFileIntentRouting();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SharedFilePlugin.class);
        super.onCreate(savedInstanceState);
        applyAppearance();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() == null ? null : getBridge().getWebView();
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }

                setEnabled(false);
                try {
                    getOnBackPressedDispatcher().onBackPressed();
                } finally {
                    setEnabled(true);
                }
            }
        });
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyAppearance();
    }

    @SuppressWarnings("deprecation") // Legacy WebView and bars use platform appearance APIs before Android 13 and 15.
    private void applyAppearance() {
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        if (getBridge() != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            && Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            // Older WebViews use Force Dark to opt into the document's authored dark color scheme.
            getBridge().getWebView().getSettings().setForceDark(night ? WebSettings.FORCE_DARK_ON : WebSettings.FORCE_DARK_OFF);
        }
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(!night);
        bars.setAppearanceLightNavigationBars(!night);
        int background = ContextCompat.getColor(this, R.color.quiet_chamber_background);
        getWindow().getDecorView().setBackgroundColor(background);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            getWindow().setStatusBarColor(background);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getWindow().setNavigationBarColor(background);
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        forwardSharedIntent(intent);
    }

    private void forwardSharedIntent(Intent intent) {
        if (intent == null || getBridge() == null || !shouldForwardSharedIntent(intent)) {
            return;
        }

        PluginHandle handle = getBridge().getPlugin("SharedFile");
        if (handle == null || !(handle.getInstance() instanceof SharedFilePlugin)) {
            return;
        }

        ((SharedFilePlugin) handle.getInstance()).handleSharedIntent(intent);
    }

    private boolean shouldForwardSharedIntent(Intent intent) {
        return sharedFileIntentRouting.shouldForward(
            intent,
            intent.getAction(),
            streamUriString(intent),
            dataUriString(intent)
        );
    }

    @SuppressWarnings("deprecation")
    private String streamUriString(Intent intent) {
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        return uri == null ? null : uri.toString();
    }

    private String dataUriString(Intent intent) {
        Uri uri = intent.getData();
        return uri == null ? null : uri.toString();
    }
}
