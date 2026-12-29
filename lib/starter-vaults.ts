/**
 * The ready-made vaults a new person can start with, so nobody opens an empty
 * app (PDF item 2). Each one is an ordinary share link made in Ocreda:
 *   1. In the account that holds the notes, share them with a new group.
 *   2. Add a line here with the last part of its link (ocreda.com/s/<token>).
 *
 * A vault is named after the account that shared it, and one account makes one
 * vault: keep each starter vault in an account of its own. Notes sent to the
 * group later are offered to everyone who started with it.
 *
 * While the list is empty, the sample notes are offered instead.
 */
export type StarterVault = { token: string; name: string; description: string };

export const STARTER_VAULTS: StarterVault[] = [
  // { token: 'abc123', name: 'Marcus Aurelius', description: 'Roman emperor and Stoic thinker' },
];
