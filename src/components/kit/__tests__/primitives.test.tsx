// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Button, Card, IconButton, ListRow, Notice, Option, Page, TextField } from '../index';

// RNTL cannot load the native react-native source under Vitest (Flow syntax
// from externalized modules), so this contract test renders each primitive to
// static HTML with the react-native-web alias. Native-only modules are stubbed:
// the icon is not part of the accessible contract, and uniwind only supplies
// the focus color.
vi.mock('expo-symbols', () => ({
  SymbolView: () => <span aria-hidden="true" />,
}));
vi.mock('uniwind', () => ({
  useCSSVariable: () => undefined,
}));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 11, bottom: 22, left: 0, right: 0 }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);

describe('Button', () => {
  it('renders the visible label as the accessible name', () => {
    const html = render(<Button label="Salvar" onPress={() => {}} />);

    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="Salvar"');
    expect(html).toContain('>Salvar<');
  });

  it('exposes the disabled state and testID', () => {
    const html = render(
      <Button label="Salvar" onPress={() => {}} disabled testID="save-button" />,
    );

    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain('data-testid="save-button"');
  });
});

describe('IconButton', () => {
  it('requires an accessible name for the icon-only control', () => {
    const html = render(
      <IconButton icon="plus" accessibilityLabel="Adicionar hino" onPress={() => {}} />,
    );

    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="Adicionar hino"');
    // The icon itself must stay out of the accessibility tree.
    expect(html).toContain('aria-hidden="true"');
  });
});

describe('TextField', () => {
  it('associates the label as the input accessible name, not the placeholder', () => {
    const html = render(<TextField label="Nome" placeholder="Digite o nome" />);

    expect(html).toContain('aria-label="Nome"');
    expect(html).not.toContain('aria-label="Digite o nome"');
  });

  it('announces the error state', () => {
    const html = render(<TextField label="Nome" error="Campo obrigatório" />);

    expect(html).toContain('role="alert"');
    expect(html).toContain('Campo obrigatório');
  });
});

describe('Notice', () => {
  it('renders as a polite alert with visible content', () => {
    const html = render(<Notice>Hino salvo</Notice>);

    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('Hino salvo');
  });
});

describe('ListRow', () => {
  it('renders an actionable row as a button named by title and subtitle', () => {
    const html = render(<ListRow title="Hino 1" subtitle="Coral" onPress={() => {}} />);

    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="Hino 1, Coral"');
  });

  it('keeps a non-actionable row out of the button role', () => {
    const html = render(<ListRow title="Hino 1" subtitle="Coral" />);

    expect(html).not.toContain('role="button"');
    expect(html).toContain('Hino 1');
  });

  it('exposes the disabled state when actionable', () => {
    const html = render(<ListRow title="Hino 1" onPress={() => {}} disabled />);

    expect(html).toContain('aria-disabled="true"');
  });
});

describe('Option', () => {
  it('renders a named button with its visible label', () => {
    const html = render(<Option label="Todos" onPress={() => {}} />);

    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="Todos"');
    expect(html).toContain('>Todos<');
  });

  it('renders the selected variant with the same accessible contract', () => {
    // react-native-web drops accessibilityState.selected for the button role,
    // so the selected state cannot be asserted from static HTML. It stays on
    // the native accessibilityState; the web contract is role plus name.
    const html = render(<Option label="Todos" onPress={() => {}} selected />);

    expect(html).toContain('role="button"');
    expect(html).toContain('aria-label="Todos"');
  });
});

describe('Card', () => {
  it('renders the title as a heading with the children', () => {
    const html = render(
      <Card title="Resumo">
        <span>Conteúdo</span>
      </Card>,
    );

    expect(html).toContain('role="heading"');
    expect(html).toContain('Resumo');
    expect(html).toContain('Conteúdo');
  });
});

describe('Page', () => {
  it('renders the content column with the children', () => {
    const html = render(
      <Page edges={['top']}>
        <span>Conteúdo</span>
      </Page>,
    );

    expect(html).toContain('data-testid="page-content"');
    expect(html).toContain('Conteúdo');
  });
});
