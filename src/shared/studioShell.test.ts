import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCreditBarPercent,
  formatCompactCredits,
  formatCreditsPtBr,
  getActiveFolderForPath,
  getDesktopNavIconClasses,
  getDesktopNavItemClasses,
  getInitialOpenFolders,
  isProtectedStudioRoute,
  shouldHoldStudioShellChrome,
  shouldUseStudioShell,
} from './studioShell';

test('formatCreditsPtBr formats thousands in pt-BR and clamps negatives', () => {
  assert.equal(formatCreditsPtBr(1600), '1.600');
  assert.equal(formatCreditsPtBr(10), '10');
  assert.equal(formatCreditsPtBr(0), '0');
  assert.equal(formatCreditsPtBr(-25), '0');
  assert.equal(formatCreditsPtBr(undefined), '0');
});

test('formatCompactCredits keeps small numbers full and compacts 10k+', () => {
  assert.equal(formatCompactCredits(240), '240');
  assert.equal(formatCompactCredits(1600), '1.600');
  assert.equal(formatCompactCredits(12500), '12,5k');
  assert.equal(formatCompactCredits(-10), '0');
});

test('computeCreditBarPercent computes bounded bar fill width', () => {
  assert.equal(computeCreditBarPercent(0, 100), 0);
  assert.equal(computeCreditBarPercent(1, 1000), 8);
  assert.equal(computeCreditBarPercent(50, 100), 50);
  assert.equal(computeCreditBarPercent(1600, 1200), 100);
});

test('desktop sidebar styles highlight active route with #7C3AED icon and dark gray rounded bg', () => {
  const activeCollapsed = getDesktopNavItemClasses({ isActive: true, expanded: false });
  assert.ok(activeCollapsed.includes('bg-[#22212E]'));
  assert.ok(activeCollapsed.includes('rounded-xl'));
  assert.ok(activeCollapsed.includes('w-9'));

  const inactiveExpanded = getDesktopNavItemClasses({ isActive: false, expanded: true });
  assert.ok(inactiveExpanded.includes('w-full'));
  assert.ok(inactiveExpanded.includes('justify-start'));

  const nestedSubItem = getDesktopNavItemClasses({
    isActive: false,
    expanded: true,
    nested: true,
  });
  assert.ok(nestedSubItem.includes('py-1.5'));

  assert.ok(getDesktopNavIconClasses(true).includes('text-[#7C3AED]'));
  const inactiveIcon = getDesktopNavIconClasses(false);
  assert.ok(inactiveIcon.includes('text-[#A1A1AA]'));
  assert.ok(inactiveIcon.includes('group-hover:text-[#7C3AED]'));
});

test('shouldUseStudioShell routes all authenticated app pages including /perfil-visual and /convites into sidebar shell', () => {
  assert.equal(shouldUseStudioShell('/', false), false);
  assert.equal(shouldUseStudioShell('/perfil-visual', false), false);
  assert.equal(shouldUseStudioShell('/perfil-visual', true), true);
  assert.equal(shouldUseStudioShell('/convites', true), true);
  assert.equal(shouldUseStudioShell('/admin', true), true);
  assert.equal(shouldUseStudioShell('/criar', true), true);
  assert.equal(shouldUseStudioShell('/lista-de-espera', true), false);
  assert.equal(shouldUseStudioShell('/minha-fila/abc123', true), false);
  assert.equal(shouldUseStudioShell('/login', true), false);
});

test('getActiveFolderForPath maps routes to their sidebar sub-folders', () => {
  assert.equal(getActiveFolderForPath('/'), null);
  assert.equal(getActiveFolderForPath('/criar'), 'criacao');
  assert.equal(getActiveFolderForPath('/prompts'), 'criacao');
  assert.equal(getActiveFolderForPath('/studio'), 'criacao');
  assert.equal(getActiveFolderForPath('/meu-espaco'), 'espaco');
  assert.equal(getActiveFolderForPath('/perfil-visual'), 'espaco');
  assert.equal(getActiveFolderForPath('/galeria'), 'comunidade');
  assert.equal(getActiveFolderForPath('/convites'), 'espaco');
  assert.equal(getActiveFolderForPath('/planos'), 'espaco');
});

test('getInitialOpenFolders opens only the active folder by default to keep sidebar compact', () => {
  assert.deepEqual(getInitialOpenFolders('criacao'), {
    criacao: true,
    espaco: false,
    comunidade: false,
  });
  assert.deepEqual(getInitialOpenFolders('espaco'), {
    criacao: false,
    espaco: true,
    comunidade: false,
  });
  assert.deepEqual(getInitialOpenFolders('comunidade'), {
    criacao: false,
    espaco: false,
    comunidade: true,
  });
  assert.deepEqual(getInitialOpenFolders(null), {
    criacao: true,
    espaco: false,
    comunidade: false,
  });
});

test('shouldHoldStudioShellChrome prevents public navbar flash while logged-in session restores', () => {
  assert.equal(isProtectedStudioRoute('/meu-espaco'), true);
  assert.equal(isProtectedStudioRoute('/criar', '?modo=copiar'), true);
  assert.equal(isProtectedStudioRoute('/prompts'), false);

  assert.equal(
    shouldHoldStudioShellChrome({
      pathname: '/meu-espaco',
      authLoading: true,
      isAuthenticated: false,
      hasSessionHint: false,
    }),
    true
  );
  assert.equal(
    shouldHoldStudioShellChrome({
      pathname: '/prompts',
      authLoading: true,
      isAuthenticated: false,
      hasSessionHint: true,
    }),
    true
  );
  assert.equal(
    shouldHoldStudioShellChrome({
      pathname: '/prompts',
      authLoading: true,
      isAuthenticated: false,
      hasSessionHint: false,
    }),
    false
  );
  assert.equal(
    shouldHoldStudioShellChrome({
      pathname: '/login',
      authLoading: true,
      isAuthenticated: false,
      hasSessionHint: true,
    }),
    false
  );
});


