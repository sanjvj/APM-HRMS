# Chat DM Layout Fix

## Goal
Make the Direct Message chat view behave like a fixed chat app: only the message list scrolls, the contact header stays pinned at the top, and the composer stays pinned at the bottom. Remove any outer page scrolling for the chat route.

## Current Problem
- `AppLayout` renders `<main className="flex-1 overflow-auto">` with a padded inner wrapper (`px-3 pt-3 pb-6`).
- `ChatPage` uses a fragile `h-[calc(100vh-4rem)]` height and is wrapped in that padded container, so the outer page itself scrolls.
- On mobile the same overflow happens, making the header/composer move with the page scroll.

## Plan

1. **Remove outer scroll for the chat route**
   - In `src/components/layout/AppLayout.tsx`, make the `<main>` and inner wrapper route-aware so the `/chat` route renders without `overflow-auto` and without horizontal/vertical padding.
   - Keep all other routes unchanged (still padded + `overflow-auto`).

2. **Make `ChatPage` fill the available viewport robustly**
   - Replace fixed `h-[calc(100vh-4rem)]` with `h-full` and ensure the page root is a flex column that consumes the full main area.
   - Keep the existing two-column grid (sidebar + chat section) but ensure the chat section itself is a flex column with `min-h-0`.

3. **Pin header and composer, scroll only messages**
   - `ChatWindow` already has the right three-part structure (header, messages scroller, composer).
   - Harden it so the header never shrinks (`shrink-0`), the composer never shrinks (`shrink-0`), and the messages area uses `flex-1 min-h-0 overflow-y-auto`.
   - Ensure the mention dropdown and attachment previews render above the composer without pushing it.

4. **Mobile responsiveness**
   - Preserve the current mobile behavior: sidebar hides when a DM is active, back button returns to sidebar.
   - Verify the pinned composer does not get covered by the mobile keyboard or safe-area insets.
   - Keep the mobile viewport fully contained (no body/page scroll).

5. **Verify**
   - Run typecheck/build.
   - Test in the preview at mobile and desktop viewports: scroll only the message list, header and input stay fixed, and the outer page does not scroll.
