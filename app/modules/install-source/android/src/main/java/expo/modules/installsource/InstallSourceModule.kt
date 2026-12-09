package expo.modules.installsource

import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Which app installed this one: "com.android.vending" for Google Play, a package installer for an
 * APK opened from the browser, null for adb. App.tsx offers APK updates only when it isn't Play.
 */
class InstallSourceModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InstallSource")

    Function("installer") {
      val context = appContext.reactContext ?: return@Function null
      val pm = context.packageManager
      val pkg = context.packageName
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          pm.getInstallSourceInfo(pkg).installingPackageName
        } else {
          @Suppress("DEPRECATION")
          pm.getInstallerPackageName(pkg)
        }
      } catch (e: Exception) {
        null
      }
    }
  }
}
