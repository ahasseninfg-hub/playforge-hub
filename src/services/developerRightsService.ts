import {
  validateDeveloperRightsProofFile,
  type DeveloperRightsRpcPayload,
} from '../utils/developerRights';
import { supabase } from './supabaseClient';

const PROOF_BUCKET = 'developer-rights-proofs';

export async function uploadDeveloperRightsProof(file: File): Promise<string> {
  const validationError = validateDeveloperRightsProofFile(file);
  if (validationError) throw new Error('Choose a PNG, JPEG, or WebP screenshot no larger than 5 MB.');
  if (!supabase) throw new Error('Developer Rights requests are unavailable until Supabase is configured.');

  const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `proofs/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(PROOF_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function submitDeveloperRightsRequest(payload: DeveloperRightsRpcPayload): Promise<void> {
  if (!supabase) throw new Error('Developer Rights requests are unavailable until Supabase is configured.');
  const { error } = await supabase.rpc('submit_developer_rights_request', payload);
  if (error) throw error;
}