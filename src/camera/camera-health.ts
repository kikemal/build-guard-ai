const failureCounts = new Map<string, number>();
const offlineCameras = new Set<string>();

/**
 * Records a camera frame extraction failure and returns whether it should go offline.
 * @param cameraId - Camera id
 * @returns true when the camera crossed the offline threshold
 */
export function recordCameraFailure(cameraId: string): boolean {
  const next = (failureCounts.get(cameraId) ?? 0) + 1;
  failureCounts.set(cameraId, next);
  if (next >= 3) {
    offlineCameras.add(cameraId);
    return true;
  }
  return false;
}

/**
 * Clears failure streak after a successful capture.
 * @param cameraId - Camera id
 */
export function recordCameraSuccess(cameraId: string): void {
  failureCounts.set(cameraId, 0);
  offlineCameras.delete(cameraId);
}

/**
 * Returns whether a camera is currently marked offline.
 * @param cameraId - Camera id
 */
export function isCameraOffline(cameraId: string): boolean {
  return offlineCameras.has(cameraId);
}

/**
 * Retries an async operation with exponential backoff.
 * @param fn - Async function
 * @param attempts - Max attempts
 * @returns Result
 */
export async function withBackoff<T>(
  fn: () => Promise<T>,
  attempts = 3
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const delay = 1000 * 2 ** i;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

/**
 * Test helper to reset in-memory camera health state.
 */
export function resetCameraHealth(): void {
  failureCounts.clear();
  offlineCameras.clear();
}
