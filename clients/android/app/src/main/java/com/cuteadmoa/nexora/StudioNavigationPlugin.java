package com.cuteadmoa.nexora;

import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Native navigation guard; no JavaScript-callable native methods. */
@CapacitorPlugin(name = "StudioNavigation")
public class StudioNavigationPlugin extends Plugin {
    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (url == null || url.getUserInfo() != null) return true;
        boolean secure = "https".equalsIgnoreCase(url.getScheme());
        boolean standardPort = url.getPort() == -1 || url.getPort() == 443;
        if (secure && standardPort && "studio.cuteadmoa.site".equalsIgnoreCase(url.getHost())) {
            return false;
        }
        // Capacitor serves only this bundled error view at the local origin.
        return !url.toString().equals(getBridge().getErrorUrl());
    }
}
