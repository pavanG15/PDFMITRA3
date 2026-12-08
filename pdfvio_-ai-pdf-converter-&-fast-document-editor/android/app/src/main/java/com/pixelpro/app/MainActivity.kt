package com.pixelpro.app

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.view.View
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.google.mlkit.vision.documentscanner.GmsDocumentScanner
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions.RESULT_FORMAT_JPEG
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions.RESULT_FORMAT_PDF
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions.SCANNER_MODE_FULL
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Main Activity hosting the WebView and integrating the native Google Play Services ML Kit Document Scanner
 * as well as direct PDF file saving, sharing handlers, and Google Play In-App Billing for removing ads.
 */
class MainActivity : AppCompatActivity(), PurchasesUpdatedListener {

    companion object {
        private const val TAG = "PixelProMainActivity"
        private const val MAX_SCAN_PAGES = 5
    }

    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private lateinit var documentScanner: GmsDocumentScanner
    private lateinit var scannerLauncher: ActivityResultLauncher<IntentSenderRequest>
    private lateinit var billingClient: BillingClient
    private var removeAdsProductDetails: ProductDetails? = null
    private var rewardedAd: RewardedAd? = null
    private var isRewardedAdLoading: Boolean = false
    private val REWARDED_AD_UNIT_ID = "ca-app-pub-3940256099942544/5224354917"

    // Thread-safe URL tracker to avoid WebViewMethodCalledOnWrongThreadViolation
    @Volatile
    var currentWebUrl: String = ""

    private data class ChunkedDownloadSession(
        val fileName: String,
        val mimeType: String,
        val totalChunks: Int,
        val chunks: Array<String?>
    )

    private val chunkedDownloads = ConcurrentHashMap<String, ChunkedDownloadSession>()

    // File chooser callback for <input type="file"> inside WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val intentData = result.data
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, intentData)
            filePathCallback?.onReceiveValue(uris)
        } else {
            filePathCallback?.onReceiveValue(null)
        }
        filePathCallback = null
    }

    // Dedicated native camera launcher for Aadhaar / ID Card capture
    private var pendingIdCardSide: String? = null
    private var idCardPhotoUri: Uri? = null
    private val idCardCameraLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val side = pendingIdCardSide
        val photoUri = idCardPhotoUri
        if (result.resultCode == Activity.RESULT_OK && photoUri != null && side != null) {
            handleIdCardPhotoSuccess(side, photoUri)
        } else {
            Log.d(TAG, "ID card camera capture cancelled or failed")
        }
        idCardPhotoUri = null
        pendingIdCardSide = null
    }

    // Runtime Camera Permission Launcher
    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (isGranted) {
            Log.d(TAG, "Camera permission granted by user")
        } else {
            Log.w(TAG, "Camera permission denied by user")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Handle splash screen API for Android 12+
        installSplashScreen()
        super.onCreate(savedInstanceState)

        // Initialize ML Kit Document Scanner launcher and client
        initDocumentScanner()

        // Initialize Google Play Billing Client
        initBillingClient()

        // Preload Google AdMob Rewarded Video Ad for 6-Hour Pass
        loadRewardedAd()

        // Check runtime Camera permission for in-app ID card capture
        if (androidx.core.content.ContextCompat.checkSelfPermission(
                this,
                android.Manifest.permission.CAMERA
            ) != android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            cameraPermissionLauncher.launch(android.Manifest.permission.CAMERA)
        }

        // Setup layout and WebView programmatically for zero XML dependency
        setupContentView()

        // Configure WebView settings and bridge
        setupWebView()

        // Handle Back button to navigate WebView history if possible
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        // Load the Web Application URL
        val targetUrl = getString(R.string.web_app_url)
        webView.loadUrl(targetUrl)
    }

    /**
     * Initializes the Google Play Services ML Kit Document Scanner client & ActivityResultLauncher.
     */
    private fun initDocumentScanner() {
        // Register the launcher for the IntentSender flow
        scannerLauncher = registerForActivityResult(
            ActivityResultContracts.StartIntentSenderForResult()
        ) { result: ActivityResult ->
            when (result.resultCode) {
                Activity.RESULT_OK -> {
                    val scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.data)
                    handleScanSuccess(scanResult)
                }
                Activity.RESULT_CANCELED -> {
                    Log.d(TAG, "Document scanning was cancelled by the user")
                }
                else -> {
                    Log.e(TAG, "Document scan failed with code: ${result.resultCode}")
                    Toast.makeText(this, "Document scanning failed", Toast.LENGTH_SHORT).show()
                }
            }
        }

        // Configure ML Kit Document Scanner: 5-page limit, PDF + JPEG, full scanner mode
        val options = GmsDocumentScannerOptions.Builder()
            .setPageLimit(MAX_SCAN_PAGES)
            .setResultFormats(RESULT_FORMAT_JPEG, RESULT_FORMAT_PDF)
            .setScannerMode(SCANNER_MODE_FULL)
            .setGalleryImportAllowed(true)
            .build()

        documentScanner = GmsDocumentScanning.getClient(options)
    }

    /**
     * Launches the official Google Play Services ML Kit Document Scanner UI.
     * Called directly by WebAppInterface.startDocumentScan() when the user clicks the Camera FAB.
     */
    fun startDocumentScan() {
        documentScanner.getStartScanIntent(this)
            .addOnSuccessListener { intentSender ->
                val request = IntentSenderRequest.Builder(intentSender).build()
                scannerLauncher.launch(request)
            }
            .addOnFailureListener { exception ->
                Log.e(TAG, "Failed to start Google ML Kit Document Scanner", exception)
                Toast.makeText(
                    this,
                    "Error launching scanner: ${exception.localizedMessage}",
                    Toast.LENGTH_SHORT
                ).show()
            }
    }

    /**
     * Dedicated native camera capture for Aadhaar / ID Card.
     * Launches the native camera directly and returns Base64 data URL via window.onIdCardPhotoCaptured(side, dataUrl).
     * This is strictly separated from the Google ML Kit Document Scanner flow.
     */
    fun openIdCardCamera(side: String) {
        try {
            // First verify camera permission
            if (androidx.core.content.ContextCompat.checkSelfPermission(
                    this,
                    android.Manifest.permission.CAMERA
                ) != android.content.pm.PackageManager.PERMISSION_GRANTED
            ) {
                cameraPermissionLauncher.launch(android.Manifest.permission.CAMERA)
            }

            pendingIdCardSide = side
            val tempFile = File.createTempFile("id_card_${side}_", ".jpg", cacheDir)
            val uri = FileProvider.getUriForFile(
                this,
                "${applicationContext.packageName}.fileprovider",
                tempFile
            )
            idCardPhotoUri = uri
            val cameraIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            idCardCameraLauncher.launch(cameraIntent)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to launch native ID card camera", e)
            Toast.makeText(this, "Camera error: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
        }
    }

    private fun handleIdCardPhotoSuccess(side: String, photoUri: Uri) {
        try {
            val bytes = contentResolver.openInputStream(photoUri)?.use { it.readBytes() }
            if (bytes != null && bytes.isNotEmpty()) {
                val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                val dataUrl = "data:image/jpeg;base64,$base64"
                runOnUiThread {
                    webView.evaluateJavascript(
                        "if (typeof window.onIdCardPhotoCaptured === 'function') { window.onIdCardPhotoCaptured('$side', '$dataUrl'); }",
                        null
                    )
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error reading captured ID card photo", e)
        }
    }

    fun requestCameraPermission() {
        if (androidx.core.content.ContextCompat.checkSelfPermission(
                this,
                android.Manifest.permission.CAMERA
            ) != android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            cameraPermissionLauncher.launch(android.Manifest.permission.CAMERA)
        }
    }

    /**
     * Handles the successful scan result from ML Kit and sends the scanned PDF or Image Uri
     * back to the WebView via window.onScanComplete('${pdfUri}').
     */
    private fun handleScanSuccess(scanResult: GmsDocumentScanningResult?) {
        if (scanResult == null) {
            Log.w(TAG, "GmsDocumentScanningResult was null")
            return
        }

        val pdfUri: Uri? = scanResult.pdf?.uri
        val pages = scanResult.pages
        val jpegUris: List<Uri> = pages?.map { it.imageUri } ?: emptyList()

        Log.d(TAG, "ML Kit scan completed! Pages: ${jpegUris.size}, PDF: $pdfUri")

        val primaryUri = pdfUri?.toString() ?: jpegUris.firstOrNull()?.toString()

        if (primaryUri != null) {
            val payloadObj = JSONObject()
            payloadObj.put("pdfUri", pdfUri?.toString())
            val imagesArray = JSONArray()
            jpegUris.forEach { imagesArray.put(it.toString()) }
            payloadObj.put("pages", imagesArray)

            val jsonString = payloadObj.toString().replace("'", "\\'")

            runOnUiThread {
                webView.evaluateJavascript("window.onScanComplete('${primaryUri}');", null)

                if (jpegUris.size > 1) {
                    webView.evaluateJavascript("window.onScanBatchComplete('${jsonString}');", null)
                }
            }
        }
    }

    /**
     * Saves the base64-encoded PDF or image file into Android Downloads folder.
     * Called when user clicks the Download FAB in the Web App.
     */
    fun saveFileToDownloads(base64Data: String, fileName: String, overrideMimeType: String? = null) {
        try {
            val cleanBase64 = if (base64Data.contains(",")) {
                base64Data.substringAfter(",")
            } else {
                base64Data
            }
            val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
            val isPdf = fileName.endsWith(".pdf", ignoreCase = true)
            val isZip = fileName.endsWith(".zip", ignoreCase = true)
            val isPng = fileName.endsWith(".png", ignoreCase = true)
            val mimeType = if (!overrideMimeType.isNullOrBlank()) {
                overrideMimeType
            } else {
                when {
                    isPdf -> "application/pdf"
                    isZip -> "application/zip"
                    isPng -> "image/png"
                    else -> "image/jpeg"
                }
            }

            // Also save a copy in cache directory for instant opening and sharing via FileProvider
            try {
                val cacheFile = File(cacheDir, fileName)
                cacheFile.writeBytes(bytes)
            } catch (ce: Exception) {
                Log.w(TAG, "Cache file copy warning", ce)
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val contentValues = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
                    put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/PixelPro_Scans")
                }
                val resolver = contentResolver
                val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, contentValues)
                if (uri != null) {
                    resolver.openOutputStream(uri)?.use { stream ->
                        stream.write(bytes)
                        stream.flush()
                    }
                }
            } else {
                @Suppress("DEPRECATION")
                val downloadsDir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "PixelPro_Scans")
                if (!downloadsDir.exists()) downloadsDir.mkdirs()
                val targetFile = File(downloadsDir, fileName)
                targetFile.writeBytes(bytes)
            }

            val displayPath = "Internal Storage > Downloads > PixelPro_Scans / $fileName"
            val sanitizedPath = displayPath.replace("'", "\\'")
            val sanitizedName = fileName.replace("'", "\\'")

            runOnUiThread {
                Toast.makeText(this, "Saved to Downloads: $fileName", Toast.LENGTH_LONG).show()
                webView.evaluateJavascript(
                    "if (typeof window.onFileSaved === 'function') { window.onFileSaved('$sanitizedPath', '$sanitizedName', '$mimeType'); } if (typeof window.onFileDownloadComplete === 'function') { window.onFileDownloadComplete(true, '$sanitizedName'); }",
                    null
                )
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error saving file to downloads", e)
            val errMsg = (e.localizedMessage ?: "Save error").replace("'", "\\'")
            runOnUiThread {
                Toast.makeText(this, "Save error: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
                webView.evaluateJavascript(
                    "if (typeof window.onFileDownloadComplete === 'function') { window.onFileDownloadComplete(false, '$errMsg'); }",
                    null
                )
            }
        }
    }

    fun startChunkedDownload(transferId: String, fileName: String, mimeType: String, totalChunks: Int) {
        try {
            val safeTotal = if (totalChunks > 0) totalChunks else 1
            chunkedDownloads[transferId] = ChunkedDownloadSession(
                fileName = fileName,
                mimeType = mimeType,
                totalChunks = safeTotal,
                chunks = arrayOfNulls(safeTotal)
            )
        } catch (e: Exception) {
            Log.e(TAG, "startChunkedDownload failed", e)
        }
    }

    fun appendDownloadChunk(transferId: String, chunkIndex: Int, base64Chunk: String) {
        try {
            val session = chunkedDownloads[transferId] ?: return
            if (chunkIndex in 0 until session.totalChunks) {
                session.chunks[chunkIndex] = base64Chunk
            }
        } catch (e: Exception) {
            Log.e(TAG, "appendDownloadChunk failed", e)
        }
    }

    fun finishChunkedDownload(transferId: String) {
        val session = chunkedDownloads.remove(transferId)
        if (session == null) {
            runOnUiThread {
                webView.evaluateJavascript(
                    "if (typeof window.onFileDownloadComplete === 'function') { window.onFileDownloadComplete(false, 'Transfer session missing'); }",
                    null
                )
            }
            return
        }

        Thread {
            try {
                val sb = StringBuilder()
                for (chunk in session.chunks) {
                    if (chunk != null) sb.append(chunk)
                }
                val combinedBase64 = sb.toString()
                saveFileToDownloads(combinedBase64, session.fileName, session.mimeType)
            } catch (e: Exception) {
                Log.e(TAG, "finishChunkedDownload failed", e)
                val errMsg = (e.localizedMessage ?: "Chunked save error").replace("'", "\\'")
                runOnUiThread {
                    webView.evaluateJavascript(
                        "if (typeof window.onFileDownloadComplete === 'function') { window.onFileDownloadComplete(false, '$errMsg'); }",
                        null
                    )
                }
            }
        }.start()
    }

    /**
     * Saves file to cache and launches native Android share sheet.
     */
    fun saveAndShareFile(base64Data: String, fileName: String) {
        try {
            val cleanBase64 = if (base64Data.contains(",")) {
                base64Data.substringAfter(",")
            } else {
                base64Data
            }
            val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)

            val cacheFile = File(cacheDir, fileName)
            cacheFile.writeBytes(bytes)

            val fileUri: Uri = FileProvider.getUriForFile(
                this,
                "${applicationContext.packageName}.fileprovider",
                cacheFile
            )

            val isPdf = fileName.endsWith(".pdf", ignoreCase = true)
            val isZip = fileName.endsWith(".zip", ignoreCase = true)
            val isPng = fileName.endsWith(".png", ignoreCase = true)
            val mimeType = when {
                isPdf -> "application/pdf"
                isZip -> "application/zip"
                isPng -> "image/png"
                else -> "image/jpeg"
            }

            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType
                putExtra(Intent.EXTRA_STREAM, fileUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(shareIntent, "Share Document"))
        } catch (e: Exception) {
            Log.e(TAG, "Failed to share file", e)
            saveFileToDownloads(base64Data, fileName)
        }
    }

    /**
     * Opens the saved file from cache/storage using default viewer app.
     */
    fun openSavedFile(savedPath: String, mimeType: String) {
        try {
            val cleanFileName = savedPath.substringAfterLast("/").substringAfterLast(">").trim()
            val cacheFile = File(cacheDir, cleanFileName)
            if (cacheFile.exists()) {
                val fileUri = FileProvider.getUriForFile(this, "${applicationContext.packageName}.fileprovider", cacheFile)
                val intent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(fileUri, mimeType)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(Intent.createChooser(intent, "Open $cleanFileName"))
            } else {
                val intent = Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(intent)
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error opening saved file", e)
            Toast.makeText(this, "Unable to open file: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
        }
    }

    /**
     * Shares a previously saved file from cache/storage.
     */
    fun shareSavedFile(savedPath: String, mimeType: String) {
        try {
            val cleanFileName = savedPath.substringAfterLast("/").substringAfterLast(">").trim()
            val cacheFile = File(cacheDir, cleanFileName)
            if (cacheFile.exists()) {
                val fileUri = FileProvider.getUriForFile(this, "${applicationContext.packageName}.fileprovider", cacheFile)
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mimeType
                    putExtra(Intent.EXTRA_STREAM, fileUri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                startActivity(Intent.createChooser(shareIntent, "Share $cleanFileName"))
            } else {
                Toast.makeText(this, "File available in Downloads: $cleanFileName", Toast.LENGTH_SHORT).show()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error sharing saved file", e)
            Toast.makeText(this, "Unable to share file: ${e.localizedMessage}", Toast.LENGTH_SHORT).show()
        }
    }

    /**
     * Sets up the root layout containing WebView and indeterminate ProgressBar.
     */
    private fun setupContentView() {
        val rootLayout = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                8
            ).apply {
                visibility = View.GONE
            }
            isIndeterminate = false
            max = 100
        }

        rootLayout.addView(webView)
        rootLayout.addView(progressBar)
        setContentView(rootLayout)
    }

    /**
     * Configures the WebView settings, clients, and registers WebAppInterface.
     */
    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE

        // Register JavaScript interfaces for Billing, Document Scanning, ID Card Camera, and File Operations
        val billingInterface = AndroidBillingInterface()
        val bridge = WebAppInterface(this)
        webView.addJavascriptInterface(billingInterface, "AndroidBilling")
        webView.addJavascriptInterface(bridge, "AndroidBridge")
        webView.addJavascriptInterface(bridge, "AndroidScanner")
        webView.addJavascriptInterface(bridge, "Android")

        // Handle downloads triggered via standard browser link
        webView.setDownloadListener { url, _, contentDisposition, mimetype, _ ->
            try {
                if (url.startsWith("blob:") || url.startsWith("data:")) {
                    Toast.makeText(this, "Downloading file...", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Log.e(TAG, "Download listener error", e)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                currentWebUrl = url ?: ""
                progressBar.visibility = View.VISIBLE
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                currentWebUrl = url ?: ""
                progressBar.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    progressBar.visibility = View.GONE
                    Log.e(TAG, "WebView error loading ${request.url}: ${error?.description}")
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    request.grant(request.resources)
                }
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress < 100) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        type = "*/*"
                        addCategory(Intent.CATEGORY_OPENABLE)
                    }
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    fileChooserLauncher.launch(intent)
                    return true
                } catch (e: Exception) {
                    Log.e(TAG, "Cannot launch file chooser", e)
                    this@MainActivity.filePathCallback = null
                    return false
                }
            }
        }
    }

    /**
     * Google Play Billing Product ID constant matching Google Play Console one-time product
     */
    val PRODUCT_ID_REMOVE_ADS = "remove_ads"

    private val PREFS_BILLING = "pixelpro_billing_prefs"
    private val PREF_KEY_PREMIUM = "is_lifetime_premium"
    private val PREF_KEY_REWARD_EXPIRY = "rewarded_ad_expiry"

    private fun initBillingClient() {
        billingClient = BillingClient.newBuilder(this)
            .setListener(this)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    .build()
            )
            .build()
        startBillingConnection()
    }

    private fun startBillingConnection(onConnected: (() -> Unit)? = null) {
        billingClient.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(billingResult: BillingResult) {
                if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                    Log.d(TAG, "Google Play Billing setup finished successfully")
                    queryProductDetails()
                    queryExistingPurchases()
                    onConnected?.invoke()
                } else {
                    Log.w(TAG, "Google Play Billing setup failed code: ${billingResult.responseCode}, ${billingResult.debugMessage}")
                }
            }

            override fun onBillingServiceDisconnected() {
                Log.w(TAG, "Google Play Billing service disconnected. Reconnecting...")
            }
        })
    }

    private fun queryProductDetails(onComplete: (() -> Unit)? = null) {
        if (!::billingClient.isInitialized || !billingClient.isReady) {
            onComplete?.invoke()
            return
        }
        val productList = listOf(
            QueryProductDetailsParams.Product.newBuilder()
                .setProductId(PRODUCT_ID_REMOVE_ADS)
                .setProductType(BillingClient.ProductType.INAPP)
                .build()
        )
        val params = QueryProductDetailsParams.newBuilder()
            .setProductList(productList)
            .build()

        billingClient.queryProductDetailsAsync(params) { billingResult, productDetailsList ->
            if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                removeAdsProductDetails = productDetailsList.firstOrNull { it.productId == PRODUCT_ID_REMOVE_ADS }
                val formattedPrice = removeAdsProductDetails?.oneTimePurchaseOfferDetails?.formattedPrice
                Log.d(TAG, "ProductDetails loaded: ${removeAdsProductDetails?.productId}, price=$formattedPrice")
                if (!formattedPrice.isNullOrBlank()) {
                    runOnUiThread {
                        webView.evaluateJavascript(
                            "if (typeof window.onPremiumPrice === 'function') { window.onPremiumPrice('$formattedPrice'); }",
                            null
                        )
                    }
                }
            } else {
                Log.w(TAG, "queryProductDetails error: ${billingResult.debugMessage}")
            }
            onComplete?.invoke()
        }
    }

    private fun queryExistingPurchases() {
        if (!::billingClient.isInitialized || !billingClient.isReady) return
        val params = QueryPurchasesParams.newBuilder()
            .setProductType(BillingClient.ProductType.INAPP)
            .build()

        billingClient.queryPurchasesAsync(params) { billingResult, purchasesList ->
            if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                var hasActiveLifetimePurchase = false
                for (purchase in purchasesList) {
                    if (purchase.products.contains(PRODUCT_ID_REMOVE_ADS) &&
                        purchase.purchaseState == Purchase.PurchaseState.PURCHASED) {
                        if (!purchase.isAcknowledged) {
                            handlePurchase(purchase)
                        } else {
                            hasActiveLifetimePurchase = true
                        }
                    }
                }
                if (hasActiveLifetimePurchase) {
                    unlockPremiumAndHideAds()
                }
            }
        }
    }

    fun isPremiumUser(): Boolean {
        val prefs = getSharedPreferences(PREFS_BILLING, MODE_PRIVATE)
        return prefs.getBoolean(PREF_KEY_PREMIUM, false)
    }

    fun isRewardedAdActive(): Boolean {
        val prefs = getSharedPreferences(PREFS_BILLING, MODE_PRIVATE)
        val expiry = prefs.getLong(PREF_KEY_REWARD_EXPIRY, 0L)
        return expiry > System.currentTimeMillis()
    }

    fun getRemoveAdsPrice(productId: String = PRODUCT_ID_REMOVE_ADS): String {
        return removeAdsProductDetails?.oneTimePurchaseOfferDetails?.formattedPrice ?: ""
    }

    /**
     * Launches the official Google Play Billing flow.
     * Ensures NO mock/fallback unlock occurs: clicking the button only opens Google Play.
     */
    fun launchGooglePlayBilling(productId: String = PRODUCT_ID_REMOVE_ADS) {
        val targetId = if (productId.isBlank()) PRODUCT_ID_REMOVE_ADS else productId
        Log.d(TAG, "launchGooglePlayBilling requested for product ID: $targetId")

        runOnUiThread {
            if (!::billingClient.isInitialized) {
                initBillingClient()
                Toast.makeText(this, "Connecting to Google Play...", Toast.LENGTH_SHORT).show()
                return@runOnUiThread
            }

            if (!billingClient.isReady) {
                startBillingConnection {
                    runOnUiThread {
                        launchGooglePlayBilling(targetId)
                    }
                }
                return@runOnUiThread
            }

            val details = removeAdsProductDetails
            if (details == null) {
                queryProductDetails {
                    runOnUiThread {
                        val freshDetails = removeAdsProductDetails
                        if (freshDetails != null) {
                            val flowParams = BillingFlowParams.newBuilder()
                                .setProductDetailsParamsList(
                                    listOf(
                                        BillingFlowParams.ProductDetailsParams.newBuilder()
                                            .setProductDetails(freshDetails)
                                            .build()
                                    )
                                )
                                .build()
                            val result = billingClient.launchBillingFlow(this, flowParams)
                            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                                Log.e(TAG, "launchBillingFlow failed: ${result.debugMessage}")
                                Toast.makeText(this, "Could not open Google Play: ${result.debugMessage}", Toast.LENGTH_SHORT).show()
                            }
                        } else {
                            Toast.makeText(this, "Product '$targetId' not found in Google Play Console", Toast.LENGTH_LONG).show()
                        }
                    }
                }
                return@runOnUiThread
            }

            val flowParams = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(
                    listOf(
                        BillingFlowParams.ProductDetailsParams.newBuilder()
                            .setProductDetails(details)
                            .build()
                    )
                )
                .build()

            val result = billingClient.launchBillingFlow(this, flowParams)
            if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                Log.e(TAG, "launchBillingFlow failed: ${result.debugMessage}")
                Toast.makeText(this, "Could not open Google Play: ${result.debugMessage}", Toast.LENGTH_SHORT).show()
            }
            // CRITICAL: DO NOT UNLOCK PREMIUM HERE! Premium is unlocked ONLY on valid purchase confirmation in onPurchasesUpdated.
        }
    }

    /**
     * Triggered by Google Play Billing when purchase flow completes or updates.
     * Unlocks Premium and hides AdMob ads ONLY when responseCode is OK with PurchaseState.PURCHASED and valid acknowledgment.
     */
    override fun onPurchasesUpdated(billingResult: BillingResult, purchases: List<Purchase>?) {
        Log.d(TAG, "onPurchasesUpdated: code=${billingResult.responseCode}, msg=${billingResult.debugMessage}")
        when (billingResult.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                if (!purchases.isNullOrEmpty()) {
                    for (purchase in purchases) {
                        handlePurchase(purchase)
                    }
                } else {
                    Log.w(TAG, "onPurchasesUpdated: OK response but purchases list is empty")
                }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> {
                Log.d(TAG, "User canceled Google Play purchase flow")
            }
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> {
                Log.d(TAG, "Item already owned by user, verifying and acknowledging...")
                queryExistingPurchases()
            }
            else -> {
                Log.e(TAG, "Purchase failed: ${billingResult.responseCode} - ${billingResult.debugMessage}")
                Toast.makeText(this, "Purchase failed: ${billingResult.debugMessage}", Toast.LENGTH_SHORT).show()
            }
        }
    }

    /**
     * Verifies purchase state is PURCHASED and acknowledges one-time purchase with Google Play.
     */
    private fun handlePurchase(purchase: Purchase) {
        if (purchase.products.contains(PRODUCT_ID_REMOVE_ADS) &&
            purchase.purchaseState == Purchase.PurchaseState.PURCHASED) {

            if (!purchase.isAcknowledged) {
                val acknowledgePurchaseParams = AcknowledgePurchaseParams.newBuilder()
                    .setPurchaseToken(purchase.purchaseToken)
                    .build()
                billingClient.acknowledgePurchase(acknowledgePurchaseParams) { ackResult ->
                    if (ackResult.responseCode == BillingClient.BillingResponseCode.OK) {
                        Log.d(TAG, "Purchase acknowledged successfully for orderId: ${purchase.orderId}")
                        unlockPremiumAndHideAds()
                    } else {
                        Log.e(TAG, "Failed to acknowledge purchase: ${ackResult.debugMessage}")
                    }
                }
            } else {
                // Already acknowledged
                Log.d(TAG, "Purchase was already acknowledged: ${purchase.orderId}")
                unlockPremiumAndHideAds()
            }
        } else {
            Log.d(TAG, "handlePurchase skipped: purchaseState=${purchase.purchaseState}, products=${purchase.products}")
        }
    }

    /**
     * Sets local flag, notifies WebView via window.onPremiumStatus(true), and hides AdMob ads.
     */
    private fun unlockPremiumAndHideAds() {
        Log.d(TAG, "Unlocking lifetime premium in SharedPreferences and notifying WebView...")
        getSharedPreferences(PREFS_BILLING, MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_KEY_PREMIUM, true)
            .apply()

        runOnUiThread {
            webView.evaluateJavascript(
                "if (typeof window.onPremiumStatus === 'function') { window.onPremiumStatus(true); }",
                null
            )
            Toast.makeText(this, "👑 Premium Unlocked! Ads Removed.", Toast.LENGTH_LONG).show()
        }

        hideAdMobAds()
    }

    /**
     * Hides all AdMob banner and interstitial ad instances in both native code and WebView DOM.
     */
    fun hideAdMobAds() {
        runOnUiThread {
            webView.evaluateJavascript(
                """
                (function() {
                    document.documentElement.setAttribute('data-premium', 'true');
                    document.documentElement.setAttribute('data-ad-free', 'true');
                    var adElements = document.querySelectorAll('[data-ad-container], .ad-banner, .google-ad');
                    adElements.forEach(function(el) { el.style.display = 'none'; });
                })();
                """.trimIndent(),
                null
            )
        }
    }

    /**
     * Preloads Google AdMob Rewarded Ad for the 6-Hour Ad-Free pass.
     */
    fun loadRewardedAd() {
        if (rewardedAd != null || isRewardedAdLoading) return
        if (isPremiumUser() || isRewardedAdActive()) return

        isRewardedAdLoading = true
        val adRequest = AdRequest.Builder().build()
        val adUnitId = try {
            getString(R.string.admob_rewarded_ad_unit_id)
        } catch (_: Exception) {
            REWARDED_AD_UNIT_ID
        }

        Log.d(TAG, "Loading AdMob RewardedAd with unit: $adUnitId")
        RewardedAd.load(this, adUnitId, adRequest, object : RewardedAdLoadCallback() {
            override fun onAdLoaded(ad: RewardedAd) {
                rewardedAd = ad
                isRewardedAdLoading = false
                Log.d(TAG, "AdMob RewardedAd loaded successfully!")

                ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                    override fun onAdDismissedFullScreenContent() {
                        Log.d(TAG, "RewardedAd dismissed by user")
                        rewardedAd = null
                        loadRewardedAd()
                    }

                    override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                        Log.e(TAG, "RewardedAd failed to show: ${adError.message}")
                        rewardedAd = null
                        loadRewardedAd()
                    }
                }
            }

            override fun onAdFailedToLoad(loadAdError: LoadAdError) {
                Log.e(TAG, "RewardedAd failed to load: ${loadAdError.message}")
                rewardedAd = null
                isRewardedAdLoading = false
            }
        })
    }

    /**
     * Shows Google AdMob Rewarded Ad and grants 6-hour ad-free pass ONLY after user finishes watching video.
     */
    fun showRewardedAd() {
        runOnUiThread {
            if (isPremiumUser()) {
                Toast.makeText(this, "Lifetime Premium is already active! 👑", Toast.LENGTH_SHORT).show()
                return@runOnUiThread
            }

            val ad = rewardedAd
            if (ad != null) {
                Log.d(TAG, "Showing AdMob RewardedAd...")
                ad.show(this) { rewardItem ->
                    Log.d(TAG, "User watched rewarded ad! Reward: ${rewardItem.type} (${rewardItem.amount})")

                    // Grant 6 Hours Ad-Free Pass
                    val sixHours = System.currentTimeMillis() + (6 * 60 * 60 * 1000L)
                    getSharedPreferences(PREFS_BILLING, MODE_PRIVATE)
                        .edit()
                        .putLong(PREF_KEY_REWARD_EXPIRY, sixHours)
                        .apply()

                    webView.evaluateJavascript(
                        "if (typeof window.onRewardedAdEarned === 'function') { window.onRewardedAdEarned(); } else if (typeof window.onRewardedAdActive === 'function') { window.onRewardedAdActive(true); }",
                        null
                    )
                    Toast.makeText(this, "🎉 6 Hours Ad-Free Pass Activated!", Toast.LENGTH_LONG).show()
                    hideAdMobAds()
                }
            } else {
                Toast.makeText(this, "Loading video ad, please try again in a moment...", Toast.LENGTH_SHORT).show()
                loadRewardedAd()
            }
        }
    }

    /**
     * Dedicated thread-safe JavaScript Interface for Google Play Billing and AdMob Rewarded Ads.
     * Uses volatile currentWebUrl to completely prevent WebViewMethodCalledOnWrongThreadViolation
     * when accessed on the JavaBridge background thread.
     */
    inner class AndroidBillingInterface {

        @JavascriptInterface
        fun buyRemoveAds() {
            Log.d(TAG, "[AndroidBillingInterface] buyRemoveAds called from: $currentWebUrl")
            runOnUiThread {
                launchGooglePlayBilling(PRODUCT_ID_REMOVE_ADS)
            }
        }

        @JavascriptInterface
        fun buyRemoveAds(productId: String?) {
            val targetId = if (productId.isNullOrBlank()) PRODUCT_ID_REMOVE_ADS else productId
            Log.d(TAG, "[AndroidBillingInterface] buyRemoveAds($targetId) called from: $currentWebUrl")
            runOnUiThread {
                launchGooglePlayBilling(targetId)
            }
        }

        @JavascriptInterface
        fun isPremium(): Boolean {
            Log.d(TAG, "[AndroidBillingInterface] isPremium check on: $currentWebUrl")
            return isPremiumUser()
        }

        @JavascriptInterface
        fun isRewardedAdActive(): Boolean {
            Log.d(TAG, "[AndroidBillingInterface] isRewardedAdActive check on: $currentWebUrl")
            return this@MainActivity.isRewardedAdActive()
        }

        @JavascriptInterface
        fun showRewardedAd() {
            Log.d(TAG, "[AndroidBillingInterface] showRewardedAd called from: $currentWebUrl")
            runOnUiThread {
                this@MainActivity.showRewardedAd()
            }
        }

        @JavascriptInterface
        fun watchRewardedAd() {
            Log.d(TAG, "[AndroidBillingInterface] watchRewardedAd called from: $currentWebUrl")
            runOnUiThread {
                this@MainActivity.showRewardedAd()
            }
        }

        @JavascriptInterface
        fun getPrice(): String {
            Log.d(TAG, "[AndroidBillingInterface] getPrice called from: $currentWebUrl")
            return getRemoveAdsPrice(PRODUCT_ID_REMOVE_ADS)
        }

        @JavascriptInterface
        fun getPrice(productId: String?): String {
            val targetId = if (productId.isNullOrBlank()) PRODUCT_ID_REMOVE_ADS else productId
            Log.d(TAG, "[AndroidBillingInterface] getPrice($targetId) called from: $currentWebUrl")
            return getRemoveAdsPrice(targetId)
        }

        @JavascriptInterface
        fun getCurrentUrl(): String {
            return currentWebUrl
        }
    }

    override fun onDestroy() {
        if (::billingClient.isInitialized) {
            billingClient.endConnection()
        }
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("AndroidBilling")
            webView.removeJavascriptInterface("Android")
            webView.removeJavascriptInterface("AndroidBridge")
            webView.removeJavascriptInterface("AndroidScanner")
            webView.destroy()
        }
        super.onDestroy()
    }
}
