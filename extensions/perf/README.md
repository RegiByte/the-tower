# Server timings

Run `tower x perf timings` before the workload, then repeat within a minute to see recent board builds,
extension fold totals, HTTP handler times and peak event-loop lag. The first read starts observation.
Each read keeps it running for another minute. After a minute without a read, the server drops all samples.

The table shows counts, median, 90th percentile and maximum duration in milliseconds for each group.
Board times include live folds. HTTP times include stream setup, which can involve waiting for the machine
scan on `/board`. The groups overlap, so adding them would count some work twice.

`tower x perf opens` says how often pages opened their board streams, kept from the tower's start: one line per
renderer, then one per viewer that reconnected, with the opens and opens per hour (`-` until the window spans an hour), distinct viewers, reconnects,
how many reopens resumed of those that named the board they held (`3/4`: three were sent only the changes since
it, one the whole board), how many are open now, the median and 90th percentile of how long they stayed open, the median time to the first board and
the bytes of every first board, and how they closed (`client`, `tower` or the socket's error, such as `ECONNRESET`). `client` means the other end of
the tower's connection closed it: behind a proxy or a tunnel, as a phone usually reaches the tower, a connection that
died mostly reads as `client`, with a life that ends at the proxy's own timeout.
A page names a new viewer on every load, so many viewers mean reloads and many opens per viewer mean reconnects.
`--hours N` keeps only the last N hours (24 by default). The tower keeps the last 512 opens in memory and forgets
them on restart, `tower update` included: to compare a day before an update with a day after it, save the read
before updating.

The [API reference](../../docs/extending/api.md) describes the raw samples served at `GET /perf` and `GET /perf/streams`.
