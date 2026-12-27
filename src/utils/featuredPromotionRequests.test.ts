import { describe, expect, it } from 'vitest';
import {
  buildFeaturedPromotionProfileLink,
  getFeaturedPromotionPrefill,
  getSuggestedPromotionBadge,
  validateFeaturedPromotionRequest,
} from './featuredPromotionRequests';

const validInput = {
  gameTitle: 'Star Trail',
  gameUrl: 'https://studio.example.com/star-trail',
  requestType: 'sponsored' as const,
  durationDays: 14 as const,
  budgetOffer: '$20 or flexible',
  contactChannel: 'email' as const,
  contactValue: 'dev@studio.example',
  notes: 'We would like to coordinate a launch.',
  language: 'en' as const,
  submissionId: null,
};

describe('featured promotion request helpers', () => {
  it('validates required fields, URL scheme, email, enums, and bounded optional text', () => {
    expect(validateFeaturedPromotionRequest(validInput)).toEqual({});
    expect(validateFeaturedPromotionRequest({
      ...validInput,
      gameTitle: 'x',
      gameUrl: 'javascript:alert(1)',
      contactValue: 'not-an-email',
      budgetOffer: 'b'.repeat(121),
      notes: 'n'.repeat(501),
    })).toMatchObject({
      gameTitle: expect.any(String),
      gameUrl: expect.any(String),
      contactValue: expect.any(String),
      budgetOffer: expect.any(String),
      notes: expect.any(String),
    });
  });

  it('parses safe query prefills and builds profile links for published games', () => {
    expect(getFeaturedPromotionPrefill('?submissionId=123e4567-e89b-12d3-a456-426614174000&title=Star%20Trail&url=https%3A%2F%2Fwww.playforgehub.me%2Fgame%2Fstar-trail'))
      .toEqual({
        submissionId: '123e4567-e89b-12d3-a456-426614174000',
        gameTitle: 'Star Trail',
        gameUrl: 'https://www.playforgehub.me/game/star-trail',
      });
    expect(getFeaturedPromotionPrefill('?submissionId=bad&url=javascript%3Aalert%281%29')).toEqual({
      submissionId: null,
      gameTitle: '',
      gameUrl: '',
    });
    expect(buildFeaturedPromotionProfileLink({
      id: '123e4567-e89b-12d3-a456-426614174000',
      title: 'Star Trail',
      published_route: '/game/star-trail',
    })).toBe('/promote?submissionId=123e4567-e89b-12d3-a456-426614174000&title=Star+Trail&url=https%3A%2F%2Fwww.playforgehub.me%2Fgame%2Fstar-trail');
  });

  it('maps request type to a transparent suggested spotlight badge', () => {
    expect(getSuggestedPromotionBadge('sponsored')).toBe('sponsored');
    expect(getSuggestedPromotionBadge('cross_promo')).toBe('featured');
    expect(getSuggestedPromotionBadge('community_feature')).toBe('editorial');
  });
});