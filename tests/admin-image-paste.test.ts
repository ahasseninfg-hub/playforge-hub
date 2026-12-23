import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dashboard = readFileSync('src/pages/AdminDashboard.tsx', 'utf8');
const mobileAdmin = readFileSync('src/components/MobileGamesAdminPanel.tsx', 'utf8');
const submitGame = readFileSync('src/pages/SubmitGamePage.tsx', 'utf8');
const submissionReview = readFileSync('src/components/admin/GameSubmissionsAdminPanel.tsx', 'utf8');

describe('shared image-paste form integration', () => {
  it('routes Web and PC catalog form pastes through one cover/screenshots target and shared upload pipeline', () => {
    expect(dashboard).toContain('onPaste={formImagePaste.handleFormPaste}');
    expect(dashboard).toContain('<ImagePasteTargetSwitcher');
    expect(dashboard).toContain('<PasteImageZone');
    expect(dashboard).toContain("dataProvider.uploadAdminGameAsset(file, 'screenshot'");
    expect(dashboard).toContain('appendScreenshotUrls(current.screenshots ?? []');
    expect(dashboard).toContain('MAX_GAME_SCREENSHOTS');
  });

  it('retains the Mobile screenshot array while adding cover and screenshot paste support', () => {
    expect(mobileAdmin).toContain('onPaste={formImagePaste.handleFormPaste}');
    expect(mobileAdmin).toContain('onFiles={uploadScreenshots}');
    expect(mobileAdmin).toContain('appendScreenshotUrls(current, successful.map((result) => result.url))');
    expect(mobileAdmin).toContain('const managed: ManagedGame = mobileGameToManagedGame({');
    expect(mobileAdmin).toContain('estimated_duration: savedDetails.estimated_duration ?? null,');
    expect(mobileAdmin).toContain('}, existing, screenshots);');
    expect(mobileAdmin).toContain('className="absolute -right-2 -top-2 flex min-h-11 min-w-11');
  });

  it('adds form-wide image paste to developer submission and inline moderator cover editing', () => {
    expect(submitGame).toContain('onPaste={formImagePaste.handleFormPaste}');
    expect(submissionReview).toContain('onPaste={editingCoverPaste.handleFormPaste}');
    expect(submissionReview).toContain('onFocusTarget={() => editingCoverPaste.selectTarget(\'cover\')}');
  });
});