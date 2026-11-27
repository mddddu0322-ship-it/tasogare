# Wabi-Sabi Editorial visual refresh

This refresh gives Tasogare a consistent private-reading-room identity while keeping its existing data model, APIs, upload pipeline, PDF fidelity renderer, OAuth flow, MCP tools, and event subscriptions unchanged.

## Visual system

- Warm paper background: `#F2EEE5`
- Warm gray paper layer: `#E5DFD3`
- Olive gray-green: `#747C60`
- Ink: `#30332D`
- User highlight: soft green
- AI highlight: low-saturation warm yellow
- Chinese reading type: `Noto Serif SC` with Source Han Serif and system Song fallbacks
- English display type: `Cormorant Garamond`
- Functional labels: system sans-serif and `DM Mono`

The main dusk landscape is a compressed WebP asset. The paper texture is a separate small tile. Six SVG cover illustrations are selected deterministically from each book ID so books without original covers do not all look the same.

## Updated surfaces

- Password login and OAuth authorization
- Bookshelf, upload entry, empty state, and physical book covers
- Book detail, reading progress, and annotation index
- Reflow reader, PDF fidelity reader shell, page navigation, and bottom tools
- Highlight/note sheet, annotation overview, vocabulary, search, dialogs, context menu, and loading states
- Light and dark reading themes

## Responsive behavior

- Mobile shelf uses two book columns and a compact upload action.
- Reader controls respect iOS safe-area insets and stay reachable above the browser bottom edge.
- The annotation sheet uses `svh` limits so the on-screen keyboard does not push its input out of view.
- Desktop reflow reading keeps margin notes beside the page; narrow screens place them inline.
- Reduced-motion preferences disable decorative transitions.

## Verification checklist

- JavaScript syntax checks for the client and server
- Event subscription regression test
- API smoke tests for books, pages, annotations, vocabulary, and static assets
- Desktop browser review of shelf, detail, reader, annotation overview, and search
- 390 × 844 browser viewport review of shelf, detail, reader, note sheet, search, and dark mode
- Post-deploy health, login, asset, and runtime-log checks
