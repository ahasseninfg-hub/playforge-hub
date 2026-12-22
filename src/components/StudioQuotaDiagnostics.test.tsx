import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudioQuotaDiagnostics } from './StudioQuotaDiagnostics';

describe('StudioQuotaDiagnostics', () => {
  it('renders only the safe error code and resource path with LTR direction', () => {
    const markup = renderToStaticMarkup(
      <StudioQuotaDiagnostics errorCode="quota_postgrest_http_404" failingPath="rest/v1/user_studio_quotas" />,
    );

    expect(markup).toContain('quota_postgrest_http_404');
    expect(markup).toContain('dir="ltr"');
    expect(markup).toContain('rest/v1/user_studio_quotas');
    expect(markup).not.toContain('supabase.example');
    expect(markup).not.toContain('user_id');
  });
});