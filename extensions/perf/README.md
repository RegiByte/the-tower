# Server timings

Run `tower x perf timings` before the workload, then repeat within a minute to see recent board builds,
extension fold totals, HTTP handler times and peak event-loop lag. The first read starts observation.
Each read keeps it running for another minute. After a minute without a read, the server drops all samples.

The table shows counts, median, 90th percentile and maximum duration in milliseconds for each group.
Board times include live folds. HTTP times include stream setup, which can involve waiting for the machine
scan on `/board`. The groups overlap, so adding them would count some work twice.

The [API reference](../../docs/extending/api.md) describes the raw samples served at `GET /perf`.
