export type CollaboratorRole = "viewer" | "editor";
export type CollaboratorVia = "invite" | "link";

/** What a signed-in user may do with a bot project. */
export type AppAccessRole = "owner" | CollaboratorRole;

/** "Restricted" = project link off; otherwise what anyone with the link gets. */
export type GeneralAccess = "restricted" | CollaboratorRole;

export type AppCollaborator = {
  appId: string;
  /** Lowercased email. */
  email: string;
  role: CollaboratorRole;
  via: CollaboratorVia;
  addedAt: string;
  lastOpenedAt: string | null;
};

export type AppSharingFileData = {
  collaborators: AppCollaborator[];
  linkRoles: Record<string, CollaboratorRole>;
};
