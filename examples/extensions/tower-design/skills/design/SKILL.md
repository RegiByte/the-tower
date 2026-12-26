---
name: design
description: The tower's design rules for drawing or restyling UI, each with the anti-pattern it stops. Use before you write or change CSS, a page, a view, a renderer or a mock, when you review UI, or when the user asks why something looks "AI-made" or unpolished.
---

# Designing for the tower

Rules for anyone, person or agent, drawing UI on the tower's design system. Each says what to do and the
anti-pattern it stops; 30, how to keep this list, is a habit and has none. Numbers are stable, since reviews and
designs name a rule by its number: a new rule is added at the end, whatever its section. Fix a broken rule in the
tokens (`src/shared/design.ts`) or a shared rule, never on one screen: the same tell is in every place that copied it.

## Structure

1. **No bar down one side of a box,** in any colour or state, for status or for selection: not a `border-left`,
   not an inset shadow, not a pseudo-element. Status is a lamp and a word; selection is a fill; a box that must
   shout takes a full tinted border. A 2px rule in `--line` on a block that is not a box (a quote, a nested thread)
   is allowed.
   *Anti-pattern:* a coloured stripe on every card; on a rounded card it bends into a "shark tail".
2. **One loud thing per list.** Only the state that needs the user ("needs you") tints its row or card. Other status
   colour lives in lamps and one status word, never in fills or outlines.
   *Anti-pattern:* every card outlined in its status colour, so the one red card no longer stands out.
3. **Flat, not boxed.** Cards never nest. Group with space and at most one hairline. A box is for one thing the user
   acts on.
   *Anti-pattern:* a grey box with its own bar inside a card inside a floor; a grid of identical stat tiles.
4. **Declare elevation once:** a border or a shadow, not both.
   *Anti-pattern:* a card with a border, a shadow and a glow at rest.
5. **Visual structure is information.** A border, number, label or divider must say something about the content. If
   removing it loses nothing, remove it. Before you finish, remove one more.
   *Anti-pattern:* dividers between every row of a three-row list.
6. **A floor's colour appears once: its number.** Colour says "which floor" in one small mark.
   *Anti-pattern:* tinted plates, coloured chips, coloured names and a coloured edge around the same number.
7. **Numbers and labels only when they carry meaning.** No small label above content. A number marks a real sequence
   or name (a floor number is a name; a section "01" is not).
   *Anti-pattern:* an eyebrow over every group saying what the group plainly is.
8. **Monospace for code and data only:** branches, commands, paths, ids.
   *Anti-pattern:* a version, a file label or a count in mono to look technical.
9. **Accent means action or selection,** never decoration.
   *Anti-pattern:* accent-coloured section heads.
10. **Numbers are type, not tiles.** A stat is a big number and a muted label on the surface it sits on.
    *Anti-pattern:* a dashed box with a glow and five identical tiles.
11. **Icons, not monograms.** A kind of thing gets its icon from `icons.ts`.
    *Anti-pattern:* grey tiles reading "MD", "LINK", "SVG".
12. **Shape from tokens only.** Corners are `--radius-card` and `--radius-control`; no radius literal above 2px
    outside `design.ts`. A renderer that draws tower chrome declares `themesOf: "page"`.
    *Anti-pattern:* the page in Aqua linking to a surface still in the default look, its cards 12px round on a 4px theme.

## Type

13. **Capitals once: the brand.** Labels, heads, nav and field names are sentence case with no tracking; the default
    comes from the tokens (`--label-case`, `--heading-case`). A theme may set capitals for headings as its voice, a
    screen may not. Callsigns are names and keep theirs.
    *Anti-pattern:* every label 800-weight, uppercase and tracked, so there is no heading.
14. **Tabular figures** for times and counts that change.
    *Anti-pattern:* a timer whose width jumps every second.

## Controls

15. **Controls are quiet by default.** A button is text or an icon until hovered. One emphasized action per surface
    (`.primary`); bordered buttons (`.secondary`) only in a dialog's footer. Toolbars draw icons, the label as tip.
    *Anti-pattern:* a head of four equal bordered slabs, so nothing is emphasized.
16. **Selected is a fill; focus is a ring.** Never one mark for both. Selected uses `--selected-fill`; the ring is
    `:focus-visible`'s.
    *Anti-pattern:* a black ring for the selected card that looks like the keyboard focus.
17. **Secondary row controls show on hover and focus;** always on touch (`hover: none`).
    *Anti-pattern:* a column of ✕ down a list, inviting mis-clicks.
18. **A pill is a control.** Pills and chips are for what you press or filter; at most one pill per surface, for what
    waits on the user. Counts are a lamp and a number.
    *Anti-pattern:* a header of five filled pills; a HUD made of pill groups.
19. **Chrome per view, not per item.** What is the same for every item (runtime, kind) is said once, in the head. An
    item's actions appear on hover or focus, or behind ⋯ on touch.
    *Anti-pattern:* Export, copy and a runtime chip on every message.

## State

20. **Status is said once:** one lamp and one word. Never colour alone. On a "needs you" item the lamp shows the ask,
    not the worker's run state.
    *Anti-pattern:* a pill, a banner and a mono line saying the same thing; a green "done" dot on a red "needs you" card.
21. **Interaction raises contrast:** hover, active and focus are each more contrasted than rest. Focus is always
    visible.
    *Anti-pattern:* a hover that fades a button lighter than it rests; `outline: none` with nothing in its place.
22. **Order by what the user must do:** needs you, then working, then done.
    *Anti-pattern:* a "done" card listed above the one that needs you.
23. **Every list has an empty state with a next step.**
    *Anti-pattern:* a floor sign with nothing under it.

## Motion

24. **Nothing seen a hundred times a day animates,** and nothing a key triggers.
    *Anti-pattern:* a card that pulses every time it redraws; a palette that slides in on every keystroke.
25. **UI motion is ease-out, under 300 ms,** never ease-in; transitions name their properties, never `all`.
    *Anti-pattern:* `transition: all .4s ease-in`.
26. **Nested radii are concentric:** a child's corner is at most its parent's.
    *Anti-pattern:* a 12px-round child inside a 4px card.

## Process

27. **Diagnose before fixing.** List which rules a screen breaks, then fix only those: re-layout for structure,
    remove for decoration.
    *Anti-pattern:* restyling a whole screen to fix one stripe, and adding two new tells on the way.
28. **Check before you show.** Take a shot in Default dark and in Aqua light, walk each screen as the user would, and
    cut repeats and needless presses.
    *Anti-pattern:* a mock shown only in dark, whose cards vanish in Aqua light.
29. **Check where regions meet,** not only each region alone. Look at every seam in each theme: a rail beside a
    sidebar, a sidebar beside the main pane, a head over its body. Their grounds, edges and lines must read as one
    surface or as a plain step, and a badge or ring that crosses an edge must stay whole there.
    *Anti-pattern:* a rail with a flat fill beside Aqua's gradient sidebar, passed by reviews that each looked at one
    region.
30. **Every correction becomes a rule here,** with its reason and anti-pattern, so the next worker doesn't repeat it.
31. **Author text never runs under a control.** Text the tower doesn't write (names, descriptions, READMEs, a
    tool call's arguments) wraps (`overflow-wrap: anywhere`, for a name with no spaces), or ends in "…" with its
    whole value in the tip and the accessible name. Reserve the control's room first (`flex: none` on the control,
    `min-width: 0` on the text), then let the text take what is left.
    *Anti-pattern:* a long name with no spaces that pushes an icon off the edge or slides under a button, as it did on
    a crew card, in the Brief's tool calls and on the tab row.
32. **Pair text with its fill.** Use `--panel` on `--accent` for counts and reserve `--on-primary` for `--primary`.
    *Anti-pattern:* a theme's dark button text on a dark accent badge, as in Flamingo light.
33. **Carry what the user reached.** An action invoked on a thing opens with that thing already chosen. Never ask the
    user to name, type or find again what they reached by navigating to it. Where the action can take more, the thing
    is the first of several, not the only one.
    *Anti-pattern:* Export pressed in a thread's head opens a form asking for the thread's number; Ask on a document
    refuses because "no worker showed this document".
34. **An opened fold draws exactly the whole item.** A row that folds (one line, "Show all", a collapsed event line)
    opens into what the same item draws when it was never folded: the same head, marks, spacing and body, once. The
    folded summary's parts are replaced, not kept above the opened body. Check it with a shot of the item folded then
    opened beside the same item drawn whole: the two match pixel for pixel apart from position.
    *Anti-pattern:* an acknowledged message opened in place that sits 20 px low and loses its ✓; a scheduled prompt
    opened with its first line in both the head and the body.
