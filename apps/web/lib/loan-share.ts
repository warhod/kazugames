export interface LoanShareInfo {
  gameTitle: string;
  ownerName: string;
  groupName: string;
}

/**
 * Builds the copyable loan-request message the requester can paste into
 * Signal or any other channel to nudge the other side.
 *
 * @param info  - Game, owner, and group identifiers.
 * @param appUrl - Root URL of the app (e.g. "https://kazugames.vercel.app").
 */
export function buildLoanShareText(info: LoanShareInfo, appUrl: string): string {
  const { gameTitle, ownerName, groupName } = info;
  return (
    `Hey! I requested to borrow "${gameTitle}" from ${ownerName} ` +
    `in the "${groupName}" group on Kazu Games.\n\n` +
    `Head over to My Groups to accept or decline:\n${appUrl}/groups`
  );
}
