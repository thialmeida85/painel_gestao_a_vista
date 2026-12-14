# Technology Context

| Layer | Tool / Version | Notes |
|---|---|---|
| Framework | React 19 | default function component, JSX preserve |
| Build | Vite 7 | plugins: react, tailwindcss, jsxLocPlugin |
| Styling | Tailwind CSS 4 | animate, postcss, autoprefixer |
| Routing | wouter | Switch-based client routing |
| State lib | @tanstack/react-query ^5.90.2 | QueryClientProvider, TRPC integration |
| tRPC | @trpc/client ^11.25.2, @trpc/react-query ^11.25.2, @trpc/server ^11.25.2 |
| Serialization | superjson ^1.13.3 | transformer for tRPC |
| Forms | react-hook-form ^7.64.0, cmdk ^1.1.1 |
| UI Components | Radix UI suite (accordion, alert-dialog, avatar, checkbox, collapsible, context-menu, dialog, dropdown-menu, hover-card, label, menubar, navigation-menu, popover, progress, radio-group, scroll-area, select, separator, slider, slot, switch, tabs, toggle, toggle-group, tooltip) |
| Image | lucide-react icons |
| Date/Fmt | date-fns ^4.1.0, Intl.DateTimeFormat pt-BR |
| Validation | Zod ^4.6.7 |
| Linting/Formatting | Prettier ^3.6.2 (no ESLint installed) |
| Testing | Vitest ^2.1.4, `vitest run` command |
| Packaging | pnpm 10.18.0 |
| Database | Drizzle ORM ^0.45.4, pg ^8.23.1 (PostgreSQL/Neon), drizzle-kit ^0.31.11 |
| Logging/debug | Console do navegador/servidor |
| Misc | axios ^1.21.0, jose ^6.1.0 (JWT), @builder.io/vite-plugin-jsx-loc ^0.1.1 |

---