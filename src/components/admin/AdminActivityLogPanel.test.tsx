// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listAdminActivityLogs: vi.fn(),
  listAdminUsers: vi.fn(),
  getCurrentAdminEmail: vi.fn(),
}));

vi.mock('../../services/adminAuditService', () => ({
  listAdminActivityLogs: mocks.listAdminActivityLogs,
  serializeAdminActivityCsv: vi.fn(() => ''),
  serializeAdminActivityJson: vi.fn(() => ''),
}));
vi.mock('../../services/dataProvider', () => ({
  dataProvider: {
    listAdminUsers: mocks.listAdminUsers,
    getCurrentAdminEmail: mocks.getCurrentAdminEmail,
  },
}));

import { AdminActivityLogPanel } from './AdminActivityLogPanel';

describe('admin activity log panel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('refreshes current admin filter options while keeping historical actors', async () => {
    let activeAdmins = ['old-mod@example.test'];
    mocks.listAdminActivityLogs.mockResolvedValue({
      rows: [{
        id: 'log-1', actor_user_id: null, actor_email: 'old-mod@example.test', actor_name: null,
        actor_role: 'moderator', section: 'web_games', action: 'update', target_id: null,
        target_title: 'Arcade game', details: {}, created_at: new Date().toISOString(),
      }],
      migrationMissing: false,
    });
    mocks.listAdminUsers.mockImplementation(async () => activeAdmins.map((email) => ({ email })));
    mocks.getCurrentAdminEmail.mockResolvedValue('owner@example.test');

    render(<AdminActivityLogPanel isArabic />);

    const actorSelect = screen.getAllByRole('combobox')[0];
    await waitFor(() => expect(actorSelect.querySelector('option[value="old-mod@example.test"]')).not.toBeNull());
    expect(actorSelect.querySelector('option[value="owner@example.test"]')).not.toBeNull();

    activeAdmins = ['new-mod@example.test'];
    fireEvent.click(screen.getByRole('button', { name: /تحديث/ }));

    await waitFor(() => expect(actorSelect.querySelector('option[value="new-mod@example.test"]')).not.toBeNull());
    expect(actorSelect.querySelector('option[value="old-mod@example.test"]')).not.toBeNull();
    expect(mocks.listAdminUsers).toHaveBeenCalledTimes(2);
  });
});