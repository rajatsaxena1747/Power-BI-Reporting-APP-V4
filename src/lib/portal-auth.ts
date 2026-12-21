export interface PortalAuthIdentity {
  id: string;
  email: string;
  emailVerified: boolean;
}

export interface PortalAuthProfile {
  id: string;
  email: string;
  authUserId: string | null;
}

export function findPortalProfileForIdentity<T extends PortalAuthProfile>(
  identity: PortalAuthIdentity,
  profiles: T[],
): T | null {
  if (!identity.emailVerified) return null;

  const email = identity.email.trim().toLowerCase();
  const linkedProfiles = profiles.filter((profile) => profile.authUserId === identity.id);
  if (linkedProfiles.length > 1) return null;

  if (linkedProfiles.length === 1) {
    return linkedProfiles[0]!.email.trim().toLowerCase() === email ? linkedProfiles[0]! : null;
  }

  const emailMatches = profiles.filter((profile) => profile.email.trim().toLowerCase() === email);
  if (emailMatches.length !== 1 || emailMatches[0]!.authUserId !== null) return null;
  return emailMatches[0]!;
}
