import os from 'node:os';
import path from 'node:path';

/** Test isolation uses CODEHEALER_HOME. Normal installs use ~/.codehealer. */
export function configDir() {
  const override = process.env.CODEHEALER_HOME;
  if (override && override.trim()) {
    return path.resolve(override.trim());
  }
  return path.join(os.homedir(), '.codehealer');
}
