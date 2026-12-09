/**
 * Android: which app installed this one (see InstallSourceModule.kt). iOS has no such module:
 * `undefined` there.
 */
import { requireOptionalNativeModule } from 'expo';

const InstallSource = requireOptionalNativeModule<{ installer(): string | null }>('InstallSource');

export function installerPackage(): string | null | undefined {
  try {
    return InstallSource ? InstallSource.installer() : undefined;
  } catch {
    return undefined;
  }
}
