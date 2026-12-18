package expo.modules.permissionchecker

import android.app.AppOpsManager
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream

/**
 * READ-ONLY permission scanner.
 * It only reads PackageManager / AppOps / Settings values. It never grants, revokes or edits anything;
 * the only "action" is opening the system's own App-info screen so the USER can change things.
 */
class PermissionCheckerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw CodedException("NO_CONTEXT", "React context is not available", null)

  override fun definition() = ModuleDefinition {
    Name("PermissionChecker")

    // AsyncFunction runs off the main thread, so a long scan never freezes the UI.
    AsyncFunction("getInstalledApps") {
      scanInstalledApps()
    }

    Function("openAppSettings") { packageName: String ->
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
        data = Uri.fromParts("package", packageName, null)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      true
    }
  }

  private fun scanInstalledApps(): List<Map<String, Any>> {
    val ctx = context
    val pm = ctx.packageManager

    val packages: List<PackageInfo> = if (Build.VERSION.SDK_INT >= 33) {
      pm.getInstalledPackages(PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)
    }

    val accessibility = enabledComponentPackages(ctx, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
    val listeners = enabledComponentPackages(ctx, "enabled_notification_listeners")
    val admins = deviceAdminPackages(ctx)
    val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager

    val result = ArrayList<Map<String, Any>>()
    for (info in packages) {
      val app = info.applicationInfo ?: continue
      if (info.packageName == ctx.packageName) continue
      val isSystem = (app.flags and ApplicationInfo.FLAG_SYSTEM) != 0
      val isUpdatedSystem = (app.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
      if (isSystem && !isUpdatedSystem) continue // skip built-in system apps

      // Granted permissions only (requestedPermissionsFlags & REQUESTED_PERMISSION_GRANTED)
      val granted = ArrayList<String>()
      val requested = info.requestedPermissions
      val flags = info.requestedPermissionsFlags
      if (requested != null && flags != null) {
        for (i in requested.indices) {
          if (i < flags.size && (flags[i] and PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0) {
            granted.add(requested[i])
          }
        }
      }

      // Special access that is not a normal runtime permission
      val special = ArrayList<String>()
      if (accessibility.contains(info.packageName)) special.add("accessibility")
      if (listeners.contains(info.packageName)) special.add("notificationListener")
      if (admins.contains(info.packageName)) special.add("deviceAdmin")
      if (requested?.contains("android.permission.SYSTEM_ALERT_WINDOW") == true &&
        canDrawOverlay(appOps, info.packageName, app.uid, granted)) {
        special.add("overlay")
      }

      result.add(
        mapOf(
          "appName" to (pm.getApplicationLabel(app)?.toString() ?: info.packageName),
          "packageName" to info.packageName,
          "icon" to iconBase64(pm, info.packageName),
          "permissions" to granted,
          "special" to special
        )
      )
    }
    return result
  }

  /** "Display over other apps": AppOps decides; MODE_DEFAULT falls back to the permission flag. */
  private fun canDrawOverlay(appOps: AppOpsManager, pkg: String, uid: Int, granted: List<String>): Boolean {
    return try {
      @Suppress("DEPRECATION")
      val mode = appOps.checkOpNoThrow("android:system_alert_window", uid, pkg)
      when (mode) {
        AppOpsManager.MODE_ALLOWED -> true
        AppOpsManager.MODE_DEFAULT -> granted.contains("android.permission.SYSTEM_ALERT_WINDOW")
        else -> false
      }
    } catch (e: Exception) {
      false
    }
  }

  /** Package names found in a ':'-separated list of flattened component names. */
  private fun enabledComponentPackages(ctx: Context, settingKey: String): Set<String> {
    val raw = try { Settings.Secure.getString(ctx.contentResolver, settingKey) } catch (e: Exception) { null }
    if (raw.isNullOrBlank()) return emptySet()
    return raw.split(':').mapNotNull { android.content.ComponentName.unflattenFromString(it)?.packageName }.toSet()
  }

  private fun deviceAdminPackages(ctx: Context): Set<String> {
    return try {
      val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
      dpm.activeAdmins?.map { it.packageName }?.toSet() ?: emptySet()
    } catch (e: Exception) {
      emptySet()
    }
  }

  /** App icon scaled to 96px and encoded as base64 PNG, so a long list stays light. */
  private fun iconBase64(pm: PackageManager, pkg: String): String {
    return try {
      val drawable = pm.getApplicationIcon(pkg)
      val size = 96
      val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(bitmap)
      drawable.setBounds(0, 0, size, size)
      drawable.draw(canvas)
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      bitmap.recycle()
      Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      ""
    }
  }
}
