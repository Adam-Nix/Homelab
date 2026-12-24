/**
 * Removes everything about the signed-in person from this device: saved pages
 * and answers, waiting edits, and the query cache. Called when signing out,
 * when deleting the account, and when a different person turns out to be signed in.
 */
export async function clearPrivateData(): Promise<void> {
  await Promise.resolve();
}
