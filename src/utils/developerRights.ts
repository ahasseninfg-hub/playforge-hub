export type DeveloperRightsAction = 'claim' | 'remove';
export type DeveloperRightsLanguage = 'ar' | 'en';

export const DEVELOPER_RIGHTS_PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const DEVELOPER_RIGHTS_PROOF_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type DeveloperRightsProofFileError = 'required' | 'type' | 'size';

export interface DeveloperRightsPrefill {
  gameNameOrUrl: string;
  gamePageUrl: string;
  submissionId: string;
}

export interface DeveloperRightsFormValues extends DeveloperRightsPrefill {
  action: DeveloperRightsAction;
  username: string;
  contactEmail: string;
  ownershipProof: string;
  additionalNotes: string;
  honeypot: string;
}

export interface DeveloperRightsValidationErrors {
  gameNameOrUrl?: string;
  gamePageUrl?: string;
  submissionId?: string;
  action?: string;
  username?: string;
  contactEmail?: string;
  ownershipProof?: string;
  proofImage?: DeveloperRightsProofFileError;
  additionalNotes?: string;
  honeypot?: string;
}

export interface DeveloperRightsRpcPayload {
  p_game_name_or_url: string;
  p_game_page_url: string;
  p_submission_id: string;
  p_requested_action: DeveloperRightsAction;
  p_playforge_username: string;
  p_contact_email: string;
  p_ownership_proof: string;
  p_proof_image_path: string;
  p_additional_notes: string;
  p_honeypot: string;
  p_language: DeveloperRightsLanguage;
}

export function readDeveloperRightsPrefill(search: string): DeveloperRightsPrefill {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return {
    gameNameOrUrl: (params.get('game') ?? '').trim().slice(0, 500),
    gamePageUrl: (params.get('game_url') ?? '').trim().slice(0, 1000),
    submissionId: (params.get('submission_id') ?? '').trim().slice(0, 100),
  };
}

export function createDeveloperRightsHref(input: {
  title: string;
  gamePageUrl: string;
  submissionId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (input.title.trim()) params.set('game', input.title.trim());
  if (input.gamePageUrl.trim()) params.set('game_url', input.gamePageUrl.trim());
  if (input.submissionId?.trim()) params.set('submission_id', input.submissionId.trim());
  const query = params.toString();
  return `/developer-rights${query ? `?${query}` : ''}`;
}

export function validateDeveloperRightsProofFile(file: File | null): DeveloperRightsProofFileError | null {
  if (!file) return 'required';
  if (!(DEVELOPER_RIGHTS_PROOF_MIME_TYPES as readonly string[]).includes(file.type)) return 'type';
  if (file.size <= 0 || file.size > DEVELOPER_RIGHTS_PROOF_MAX_BYTES) return 'size';
  return null;
}

export function validateDeveloperRightsRequest(
  values: DeveloperRightsFormValues,
  proofImage: File | null = null,
): DeveloperRightsValidationErrors {
  const errors: DeveloperRightsValidationErrors = {};
  const gameNameOrUrl = values.gameNameOrUrl.trim();
  const gamePageUrl = values.gamePageUrl.trim();
  const submissionId = values.submissionId.trim();
  const email = values.contactEmail.trim();
  const proof = values.ownershipProof.trim();

  if (!gameNameOrUrl || gameNameOrUrl.length > 500) errors.gameNameOrUrl = 'required';
  if (gamePageUrl && (gamePageUrl.length > 1000 || !/^https?:\/\/[^\s]+$/i.test(gamePageUrl))) errors.gamePageUrl = 'invalid';
  if (submissionId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId)) errors.submissionId = 'invalid';
  if (values.action !== 'claim' && values.action !== 'remove') errors.action = 'required';
  if (values.action === 'claim' && values.username.trim().length > 80) errors.username = 'length';
  if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.contactEmail = 'invalid';
  if (proof.length > 500) errors.ownershipProof = 'length';
  const proofImageError = validateDeveloperRightsProofFile(proofImage);
  if (proofImageError) errors.proofImage = proofImageError;
  if (values.additionalNotes.trim().length > 500) errors.additionalNotes = 'length';
  if (values.honeypot.trim()) errors.honeypot = 'invalid';

  return errors;
}

export function toDeveloperRightsRpcPayload(
  values: DeveloperRightsFormValues,
  language: DeveloperRightsLanguage,
  proofImagePath: string,
): DeveloperRightsRpcPayload {
  return {
    p_game_name_or_url: values.gameNameOrUrl.trim(),
    p_game_page_url: values.gamePageUrl.trim(),
    p_submission_id: values.submissionId.trim(),
    p_requested_action: values.action,
    p_playforge_username: values.action === 'claim' ? values.username.trim() : '',
    p_contact_email: values.contactEmail.trim().toLowerCase(),
    p_ownership_proof: values.ownershipProof.trim(),
    p_proof_image_path: proofImagePath,
    p_additional_notes: values.additionalNotes.trim(),
    p_honeypot: values.honeypot.trim(),
    p_language: language,
  };
}