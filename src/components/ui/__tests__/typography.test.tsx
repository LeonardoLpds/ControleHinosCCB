// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Text } from '../typography';

// RNTL cannot load the native react-native source under Vitest (Flow syntax
// from externalized modules), so this smoke test renders to static HTML
// instead. jsdom is still the environment, as for any future UI test.
describe('Text', () => {
  it('renders the given content', () => {
    const html = renderToStaticMarkup(<Text>Uma congregação canta</Text>);

    expect(html).toContain('Uma congregação canta');
  });
});
