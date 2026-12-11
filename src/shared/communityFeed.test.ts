import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommunityPostShareUrl,
  canExtractPromptFromGalleryPhoto,
  createEmptyCommunityFeedState,
  filterAndSortCommunityPosts,
  formatRelativeTimePtBr,
  getAuthorInitials,
  getCommunityFeedStorageKey,
  mergeCommunityPosts,
  SEED_COMMUNITY_POSTS,
  type CommunityPost,
} from './communityFeed';

test('canExtractPromptFromGalleryPhoto allows PRO, PREMIUM, and admin without override; blocks free and essencial', () => {
  assert.equal(canExtractPromptFromGalleryPhoto('free_trial', { role: 'user' }), false);
  assert.equal(canExtractPromptFromGalleryPhoto('essencial', { role: 'user' }), false);
  assert.equal(canExtractPromptFromGalleryPhoto('pro', { role: 'user' }), true);
  assert.equal(canExtractPromptFromGalleryPhoto('premium', { role: 'user' }), true);
  assert.equal(canExtractPromptFromGalleryPhoto('pro', null), false);
  assert.equal(
    canExtractPromptFromGalleryPhoto('free_trial', { role: 'admin' }, false),
    true
  );
  assert.equal(
    canExtractPromptFromGalleryPhoto('essencial', { role: 'admin' }, true),
    false
  );
  assert.equal(
    canExtractPromptFromGalleryPhoto('pro', { role: 'admin' }, true),
    true
  );
});

test('mergeCommunityPosts prepends custom user posts, applies likes/comments/saves/deletes cleanly', () => {
  const state = createEmptyCommunityFeedState();
  const customPost: CommunityPost = {
    id: 'local-1',
    authorId: 'u1',
    authorName: 'Marina Silva',
    title: 'Ensaio no café em Lisboa',
    caption: 'Testando luz natural',
    categoryId: 'viagens',
    categoryName: 'Viagens pelo mundo',
    aiTool: 'Gemini',
    imageUrl: '/src/assets/images/hero_paris_editorial_1795644049860.jpg',
    likesCount: 0,
    likedByMe: false,
    sharesCount: 0,
    comments: [],
    createdAt: '2026-12-11T10:00:00.000Z',
    source: 'local',
  };
  state.customPosts = [customPost];
  state.likedOverrides['seed-dubai-sunset'] = true;
  state.likeDeltaByPostId['seed-dubai-sunset'] = 1;
  state.savedPostIds = ['local-1'];
  state.deletedPostIds = ['seed-tropical-beach'];
  state.commentsByPostId['local-1'] = [
    {
      id: 'c-new',
      postId: 'local-1',
      authorId: 'u2',
      authorName: 'João Pedro',
      text: 'Ficou incrível!',
      createdAt: '2026-12-11T10:05:00.000Z',
      likesCount: 0,
    },
  ];

  const merged = mergeCommunityPosts([], state, SEED_COMMUNITY_POSTS);
  assert.equal(merged[0].id, 'local-1');
  assert.equal(merged[0].savedByMe, true);
  assert.equal(merged[0].comments.length, 1);
  assert.equal(merged.some((p) => p.id === 'seed-tropical-beach'), false);

  const dubai = merged.find((p) => p.id === 'seed-dubai-sunset');
  assert.equal(dubai?.likedByMe, true);
  assert.equal(dubai?.likesCount, 43);
});

test('filterAndSortCommunityPosts supports search, category, savedOnly, mineOnly, and trending/likes sorting', () => {
  const state = createEmptyCommunityFeedState();
  state.savedPostIds = ['seed-ceo-office'];
  const posts = mergeCommunityPosts([], state, SEED_COMMUNITY_POSTS);

  const byLikes = filterAndSortCommunityPosts(posts, { sortBy: 'likes' });
  assert.equal(byLikes[0].id, 'seed-paris-editorial');

  const savedOnly = filterAndSortCommunityPosts(posts, { savedOnly: true });
  assert.equal(savedOnly.length, 1);
  assert.equal(savedOnly[0].id, 'seed-ceo-office');

  const query = filterAndSortCommunityPosts(posts, { searchQuery: 'LinkedIn' });
  assert.equal(query.length, 1);
  assert.equal(query[0].id, 'seed-ceo-office');
});

test('formatRelativeTimePtBr, buildCommunityPostShareUrl, storage key, and author initials work deterministically', () => {
  const now = new Date('2026-12-11T12:00:00.000Z').getTime();
  assert.equal(formatRelativeTimePtBr('2026-12-11T11:59:30.000Z', now), 'Agora mesmo');
  assert.equal(formatRelativeTimePtBr('2026-12-11T11:45:00.000Z', now), 'há 15 min');
  assert.equal(formatRelativeTimePtBr('2026-12-11T09:00:00.000Z', now), 'há 3 h');
  assert.equal(formatRelativeTimePtBr('2026-12-10T10:00:00.000Z', now), 'ontem');

  assert.equal(
    buildCommunityPostShareUrl('https://promptface.com.br/', 'post-9', 'ABC123'),
    'https://promptface.com.br/galeria?post=post-9&ref=ABC123'
  );
  assert.equal(getCommunityFeedStorageKey('user-42'), 'pf_community_feed_v1:user-42');
  assert.equal(getCommunityFeedStorageKey(null), 'pf_community_feed_v1:guest');
  assert.equal(getAuthorInitials('Marina Costa'), 'MC');
});
