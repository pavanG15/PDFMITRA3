package com.pixelpro.app

import android.webkit.JavascriptInterface

/**
 * JavaScript interface exposed to the WebView under the name "AndroidBridge" (and "AndroidScanner").
 * 
 * Bridges JavaScript calls directly to the native Google Play Services ML Kit Document Scanner API
 * and native file downloading / sharing capabilities.
 */
class WebAppInterface(private val activity: MainActivity) {

    /**
     * Called from Web App when user clicks "Scan Page" or Camera FAB.
     * Launches the native Google ML Kit Document Scanner flow without opening HTML5 camera.
     */
    @JavascriptInterface
    fun openDocumentScanner() {
        activity.runOnUiThread {
            activity.startDocumentScan() // Calls GmsDocumentScanning intent
        }
    }

    /**
     * Backward-compatible alias for starting native Google ML Kit Document Scanner.
     */
    @JavascriptInterface
    fun startDocumentScan() {
        activity.runOnUiThread {
            activity.startDocumentScan() // Calls GmsDocumentScanning intent
        }
    }

    /**
     * Backward-compatible alias for window.AndroidScanner.startScan()
     */
    @JavascriptInterface
    fun startScan() {
        activity.runOnUiThread {
            activity.startDocumentScan()
        }
    }

    /**
     * Dedicated native camera capture method for Aadhaar / ID Card.
     * Launches the native camera directly and returns Base64 data URL via window.onIdCardPhotoCaptured(side, dataUrl).
     * This is strictly separated from the Google ML Kit Document Scanner flow.
     */
    @JavascriptInterface
    fun openIdCardCamera(side: String) {
        activity.runOnUiThread {
            activity.openIdCardCamera(side)
        }
    }

    /**
     * Allows Web App to check if native document scanner capability is available.
     */
    @JavascriptInterface
    fun isNativeScannerAvailable(): Boolean {
        return true
    }

    /**
     * Called by Download FAB / Export System to save compiled document directly to device Downloads folder.
     */
    @JavascriptInterface
    fun downloadFile(base64Data: String, fileName: String) {
        activity.runOnUiThread {
            activity.saveFileToDownloads(base64Data, fileName, null)
        }
    }

    /**
     * 3-argument overload called by Web App when MIME type is explicitly provided.
     */
    @JavascriptInterface
    fun downloadFile(base64Data: String, fileName: String, mimeType: String) {
        activity.runOnUiThread {
            activity.saveFileToDownloads(base64Data, fileName, mimeType)
        }
    }

    /**
     * Initiates a chunked download transfer for large PDF/ZIP files (>= 1.5MB Base64).
     */
    @JavascriptInterface
    fun startChunkedDownload(transferId: String, fileName: String, mimeType: String, totalChunks: Int) {
        activity.startChunkedDownload(transferId, fileName, mimeType, totalChunks)
    }

    /**
     * Appends one 512KB Base64 chunk to an active chunked download transfer.
     */
    @JavascriptInterface
    fun appendDownloadChunk(transferId: String, chunkIndex: Int, base64Chunk: String) {
        activity.appendDownloadChunk(transferId, chunkIndex, base64Chunk)
    }

    /**
     * Finalizes a chunked download transfer, decodes bytes, saves to Downloads, and notifies WebView.
     */
    @JavascriptInterface
    fun finishChunkedDownload(transferId: String) {
        activity.finishChunkedDownload(transferId)
    }

    /**
     * Called to share file via native Android sharing sheet.
     */
    @JavascriptInterface
    fun shareFile(base64Data: String, fileName: String) {
        activity.runOnUiThread {
            activity.saveAndShareFile(base64Data, fileName)
        }
    }

    /**
     * Opens the saved file from storage using default viewer app.
     */
    @JavascriptInterface
    fun openSavedFile(savedPath: String, mimeType: String) {
        activity.runOnUiThread {
            activity.openSavedFile(savedPath, mimeType)
        }
    }

    /**
     * Re-shares a previously saved file from storage.
     */
    @JavascriptInterface
    fun shareSavedFile(savedPath: String, mimeType: String) {
        activity.runOnUiThread {
            activity.shareSavedFile(savedPath, mimeType)
        }
    }

    /**
     * Google Play In-App Billing: Launches Google Play purchase sheet for product ID ("remove_ads").
     */
    @JavascriptInterface
    fun buyRemoveAds() {
        activity.runOnUiThread {
            activity.launchGooglePlayBilling("remove_ads")
        }
    }

    @JavascriptInterface
    fun buyRemoveAds(productId: String) {
        activity.runOnUiThread {
            val targetId = if (productId.isNullOrBlank()) "remove_ads" else productId
            activity.launchGooglePlayBilling(targetId)
        }
    }

    @JavascriptInterface
    fun isPremium(): Boolean {
        return activity.isPremiumUser()
    }

    @JavascriptInterface
    fun isRewardedAdActive(): Boolean {
        return activity.isRewardedAdActive()
    }

    @JavascriptInterface
    fun watchRewardedAd() {
        activity.runOnUiThread {
            activity.showRewardedAd()
        }
    }

    @JavascriptInterface
    fun getPrice(): String {
        return activity.getRemoveAdsPrice("remove_ads")
    }

    @JavascriptInterface
    fun getPrice(productId: String): String {
        val targetId = if (productId.isNullOrBlank()) "remove_ads" else productId
        return activity.getRemoveAdsPrice(targetId)
    }

    @JavascriptInterface
    fun hideBannerAd() {
        activity.runOnUiThread {
            activity.hideAdMobAds()
        }
    }

    @JavascriptInterface
    fun hideDownloadSuccessAd() {
        activity.runOnUiThread {
            activity.hideAdMobAds()
        }
    }

    @JavascriptInterface
    fun getCurrentUrl(): String {
        return activity.currentWebUrl
    }
}
