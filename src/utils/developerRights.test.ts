import { describe, expect, it } from 'vitest';
import {
  createDeveloperRightsHref,
  readDeveloperRightsPrefill,
  toDeveloperRightsRpcPayload,
  validateDeveloperRightsRequest,
  validateDeveloperRightsProofFile,
  DEVELOPER_RIGHTS_PROOF_MAX_BYTES,
  type DeveloperRightsFormValues,
} from './developerRights';

const validProofImage = { type: 'image/png', size: 1024 } as File;

const validValues: DeveloperRightsFormValues = {
  gameNameOrUrl: '  Neon Sprint  ',
  gamePageUrl: ' https://playforgehub.me/game/neon-sprint ',
  submissionId: '4a9ad7e7-9be7-48d0-9080-3d4c37eaed22',
  action: 'claim',
  username: '@hail',
  contactEmail: ' DEV@STUDIO.EXAMPLE ',
  ownershipProof: 'https://studio.example/games/neon-sprint',
  additionalNotes: 'Please update the credit.',
  honeypot: '',
};

describe('Developer Rights request helpers', () => {
  it('creates and reads a detail-page prefill link including title, page URL, and submission ID', () => {
    const href = createDeveloperRightsHref({
      title: 'Neon Sprint',
      gamePageUrl: 'https://playforgehub.me/game/neon-sprint',
      submissionId: validValues.submissionId,
    });

    expect(href.startsWith('/developer-rights?')).toBe(true);
    expect(readDeveloperRightsPrefill(href.slice(href.indexOf('?')))).toEqual({
      gameNameOrUrl: 'Neon Sprint',
      gamePageUrl: 'https://playforgehub.me/game/neon-sprint',
      submissionId: validValues.submissionId,
    });
  });

  it('requires game, valid email, and a screenshot while limiting optional proof and notes', () => {
    expect(validateDeveloperRightsRequest(validValues, validProofImage)).toEqual({});
    expect(validateDeveloperRightsRequest({
      ...validValues,
      gameNameOrUrl: ' ',
      contactEmail: 'invalid-email',
      additionalNotes: 'x'.repeat(501),
    }, validProofImage)).toEqual({
      gameNameOrUrl: 'required',
      contactEmail: 'invalid',
      additionalNotes: 'length',
    });
    expect(validateDeveloperRightsRequest({ ...validValues, honeypot: 'bot content' }, validProofImage)).toHaveProperty('honeypot', 'invalid');
    expect(validateDeveloperRightsRequest(validValues)).toHaveProperty('proofImage', 'required');
    expect(validateDeveloperRightsRequest({ ...validValues, ownershipProof: 'x'.repeat(501) }, validProofImage)).toHaveProperty('ownershipProof', 'length');
  });

  it('accepts only PNG, JPEG, or WebP proof images up to 5 MB', () => {
    expect(validateDeveloperRightsProofFile(validProofImage)).toBeNull();
    expect(validateDeveloperRightsProofFile({ type: 'image/jpeg', size: DEVELOPER_RIGHTS_PROOF_MAX_BYTES } as File)).toBeNull();
    expect(validateDeveloperRightsProofFile({ type: 'image/svg+xml', size: 100 } as File)).toBe('type');
    expect(validateDeveloperRightsProofFile({ type: 'image/webp', size: DEVELOPER_RIGHTS_PROOF_MAX_BYTES + 1 } as File)).toBe('size');
  });

  it('rejects malformed detail-page context and an overlong optional account handle', () => {
    expect(validateDeveloperRightsRequest({
      ...validValues,
      gamePageUrl: 'javascript:alert(1)',
      submissionId: 'not-a-uuid',
      username: 'u'.repeat(81),
    }, validProofImage)).toMatchObject({ gamePageUrl: 'invalid', submissionId: 'invalid', username: 'length' });
  });

  it('normalizes the request for the RPC and omits the optional account name for removals', () => {
    expect(toDeveloperRightsRpcPayload(validValues, 'en', 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png')).toEqual({
      p_game_name_or_url: 'Neon Sprint',
      p_game_page_url: 'https://playforgehub.me/game/neon-sprint',
      p_submission_id: validValues.submissionId,
      p_requested_action: 'claim',
      p_playforge_username: '@hail',
      p_contact_email: 'dev@studio.example',
      p_ownership_proof: 'https://studio.example/games/neon-sprint',
      p_proof_image_path: 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png',
      p_additional_notes: 'Please update the credit.',
      p_honeypot: '',
      p_language: 'en',
    });
    expect(toDeveloperRightsRpcPayload({ ...validValues, action: 'remove' }, 'ar', 'proofs/4a9ad7e7-9be7-48d0-9080-3d4c37eaed22.png').p_playforge_username).toBe('');
  });
});