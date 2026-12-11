import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();
  return (
    <html lang="pt-BR" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>Hinos CCB</title>
        {/* The browser chrome color is derived from --color-accent once the document and its stylesheet are ready. */}
        <meta name="theme-color" />
        <link rel="manifest" href="/manifest.json" />
        {headNodes}
        <script dangerouslySetInnerHTML={{ __html: "(() => { const meta = document.querySelector('meta[name=\"theme-color\"]'); if (!meta) return; const apply = () => { const color = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim(); if (color) meta.setAttribute('content', color); }; if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', apply, { once: true }); else apply(); if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply); })();" }} />
        <ScrollViewStyleReset />
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
        <script dangerouslySetInnerHTML={{ __html: "if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));" }} />
      </body>
    </html>
  );
}
