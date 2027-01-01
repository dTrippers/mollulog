import type { RelationshipGiftPlanPayload } from "~/domain/relationship-gift-plan";
import type { AllStudentsFavoriteItems } from "~/models/resource";

export type AllFavoriteItemsLoad = { status: "ready"; items: AllStudentsFavoriteItems[] } | { status: "error" };

export type RelationshipGiftCalculationMode = "manual" | "owned";

// What the screen reads of an action response.
export type RelationshipSaveResult = {
  success: boolean;
  code?: string;
  error?: string;
  retryable?: boolean;
  kind?: string;
};

// A student as the route keeps it when a save is built: the last state the server accepted.
export type RelationshipSavedStudent = {
  uid: string;
  currentLevel: number | null;
  currentExp: number | null;
  targetLevel: number | null;
  items: Record<string, number>;
};

// A save of the gift tab, handed to the route so that only one relationship save of the screen is in flight at a time.
export type RelationshipGiftSaveRequest = {
  // Called when the request's turn comes, with the students as saved by then. Null or an empty list means nothing is
  // left to send.
  build: (savedStudents: readonly RelationshipSavedStudent[]) => RelationshipGiftPlanPayload[] | null;
  // The response, or null when the request was dropped without being sent. `sent` is what was sent.
  onResult: (result: RelationshipSaveResult | null, sent: RelationshipGiftPlanPayload[]) => void;
};
