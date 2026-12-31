# A made-up review of the first worker's checkout (main): its round, opened by the worker on a new file, with the
# user's findings on its lines, the worker's answer, a nit it resolved and the user's hold; the same file's notes as a
# thread file, which the Changes tab still marks; and a reviewer hired on its work.
set -e
mkdir -p "$TOWER_SANDBOX/lab/src"
cp "$EXT/shots/seed/rates.js" "$TOWER_SANDBOX/lab/src/rates.js"
cd "$TOWER_SANDBOX/lab"
me=$(tower whoami | sed -n 's/^You are \([A-Z0-9-]*\)[ ,].*/\1/p')
user() { env -u TOWER_SESSION_ID tower x reviews "$@" --project lab >/dev/null; }
tower x reviews note --at lab:src/rates.js:1-7 --body 'Converts invoice amounts between currencies, rounding to the cent.' >/dev/null
user note --on main --re m1 --finding risk --at lab:src/rates.js:5-7 --body 'Rounding after every conversion drifts by a cent over a chain. Round once, at the end?'
tower x reviews note --re m2 --body 'Rounding now happens once, after the last conversion. A chain of three gives the expected total.' >/dev/null
user note --on main --re m1 --finding nit --body '`round` could say what it rounds to: `toCents`.'
echo 'Renamed.' | tower x reviews resolve m4 >/dev/null
user note --on main --re m1 --finding bug --at lab:src/rates.js:1-3 --body 'What should a negative rate do? Refuse it, I think.'
user verdict 'fix first' --on main --body 'The negative rate first.'
tower x reviews append --project lab --checkout main --author user --anchors '[{"repo": "lab", "path": "src/rates.js", "from": 5, "to": 7, "quote": {"lang": "js", "lines": ["export function round(value) {", "  return Math.round(value * 100) / 100", "}"]}}]' --body 'Rounding after every conversion drifts by a cent over a chain. Round once, at the end?' >/dev/null
tower x reviews append --project lab --checkout main --author user --anchors '[{"repo": "lab", "path": "src/rates.js", "from": 1, "to": 3, "quote": {"lang": "js", "lines": ["export function convert(amount, rate) {", "  return amount * rate", "}"]}}]' --body 'What should a negative rate do? Refuse it, I think.' >/dev/null
tower x reviews review "$me" >/dev/null
